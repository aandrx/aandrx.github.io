import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'

type Tokens = { refreshToken: string; value: string; expiresAt: number }

// Bind a ciphertext to the original authorization. Reauthorizing with a new
// deployment secret starts a separate record, even during a rolling deploy.
function seal(tokens: Tokens, key: Buffer, id: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(id))
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(tokens)), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64')
}

function open(ciphertext: string, key: Buffer, id: string): Tokens {
  const bytes = Buffer.from(ciphertext, 'base64')
  const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12))
  cipher.setAAD(Buffer.from(id))
  cipher.setAuthTag(bytes.subarray(12, 28))
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString())
}

export async function sharedSpotifyToken(
  db: PrismaClient, encryptionKey: string, clientId: string, initialToken: string,
  rejected: string | undefined, refresh: (token: string) => Promise<Tokens>,
) {
  if (!/^[a-f0-9]{64}$/i.test(encryptionKey)) throw new Error('Invalid Spotify storage key')
  const key = Buffer.from(encryptionKey, 'hex')
  const id = createHash('sha256').update(JSON.stringify([clientId, initialToken])).digest('hex')
  await db.$executeRaw`INSERT INTO "SpotifyCredential" ("id", "updatedAt")
    VALUES (${id}, NOW()) ON CONFLICT ("id") DO NOTHING`
  let previous: string | null = null
  let fresh: Tokens | undefined
  return db.$transaction(async (tx) => {
    // Only one instance can refresh this authorization at a time.
    const [row] = await tx.$queryRaw<{ ciphertext: string | null }[]>`
      SELECT "ciphertext" FROM "SpotifyCredential" WHERE "id" = ${id} FOR UPDATE`
    previous = row.ciphertext
    const cached = row.ciphertext ? open(row.ciphertext, key, id) : null
    if (cached && cached.value !== rejected && cached.expiresAt > Date.now() + 30_000) return cached
    fresh = await refresh(cached?.refreshToken ?? initialToken)
    await tx.spotifyCredential.update({ where: { id }, data: { ciphertext: seal(fresh, key, id) } })
    return fresh
  }, { timeout: 10_000 }).catch(async (error) => {
    if (!fresh) throw error
    // Spotify may have retired the old token, so a failed save must not discard its replacement.
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        // Matching the value read above leaves a newer save by another instance alone.
        await db.spotifyCredential.updateMany({ where: { id, ciphertext: previous }, data: { ciphertext: seal(fresh, key, id) } })
        return fresh
      } catch {
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 200 * attempt))
      }
    }
    console.warn('Spotify replacement token could not be saved. Reauthorize if playback stops.')
    return fresh
  })
}
