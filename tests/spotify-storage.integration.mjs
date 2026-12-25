import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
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
  const rows = await b.spotifyCredential.findMany()
  assert.ok(rows.length)
  for (const row of rows) {
    assert.ok(!row.ciphertext.includes(seed))
    assert.doesNotMatch(row.ciphertext, /replacement-|access-/)
  }
  await a.$disconnect()
  await assert.rejects(load(b, undefined, randomBytes(32).toString('hex')))
  assert.equal((await load(b, 'access-1')).value, 'access-2')
  assert.deepEqual(inputs, [seed, 'replacement-1'])
  assert.equal((await load(b, 'access-1')).value, 'access-2')
})
