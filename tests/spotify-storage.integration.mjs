import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PrismaClient } from '@prisma/client'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/spotify-credentials.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
const { sharedSpotifyToken } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)

test('independent instances share encrypted rotated Spotify credentials', async (t) => {
  const url = new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname, '127.0.0.1')
  assert.equal(url.pathname, '/portfolio_form_test')
  const a = new PrismaClient()
  const b = new PrismaClient()
  t.after(async () => { await Promise.all([a.$disconnect(), b.$disconnect()]) })
  const key = randomBytes(32).toString('hex')
  const seed = randomUUID()
  const inputs = []
  const refresh = async token => {
    inputs.push(token)
    return { refreshToken: 'replacement-' + inputs.length, value: 'access-' + inputs.length, expiresAt: Date.now() + 3600000 }
  }
  const load = (db, rejected, storageKey = key) => sharedSpotifyToken(db, storageKey, 'test', seed, rejected, refresh)
  const results = await Promise.all([load(a), load(b)])
  assert.deepEqual(results[0], results[1])
  assert.deepEqual(inputs, [seed])
  // Only this test's record; other rows may be placeholders without a value yet.
  const id = createHash('sha256').update(JSON.stringify(['test', seed])).digest('hex')
  const { ciphertext } = await b.spotifyCredential.findUniqueOrThrow({ where: { id } })
  assert.ok(ciphertext)
  for (const text of [ciphertext, Buffer.from(ciphertext, 'base64').toString('latin1')]) {
    assert.ok(!text.includes(seed))
    assert.doesNotMatch(text, /replacement-|access-/)
  }
  await a.$disconnect()
  await assert.rejects(load(b, undefined, randomBytes(32).toString('hex')))
  assert.equal((await load(b, 'access-1')).value, 'access-2')
  assert.deepEqual(inputs, [seed, 'replacement-1'])
  assert.equal((await load(b, 'access-1')).value, 'access-2')

  // Spotify rotates the token, then the database transaction fails to commit.
  const lostSeed = randomUUID()
  const used = []
  const rotate = async token => {
    used.push(token)
    return { refreshToken: 'rotated-' + used.length, value: 'token-' + used.length, expiresAt: Date.now() + 3600000 }
  }
  const failing = {
    $executeRaw: (...args) => b.$executeRaw(...args),
    spotifyCredential: b.spotifyCredential,
    $transaction: (work, options) => b.$transaction(async tx => {
      await work(tx)
      throw new Error('commit failed')
    }, options),
  }
  assert.equal((await sharedSpotifyToken(failing, key, 'test', lostSeed, undefined, rotate)).value, 'token-1')
  assert.equal((await sharedSpotifyToken(b, key, 'test', lostSeed, undefined, rotate)).value, 'token-1')
  assert.equal((await sharedSpotifyToken(b, key, 'test', lostSeed, 'token-1', rotate)).value, 'token-2')
  assert.deepEqual(used, [lostSeed, 'rotated-1'], 'the replacement survives a failed save')
})
