import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

// Exercise the route with standard web Responses and deterministic upstream responses.
const source = await readFile(new URL('../src/app/api/spotify/route.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source.replace("import { NextResponse } from 'next/server'", 'const NextResponse = Response'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText

test('a first request that fails is reported as unavailable, not as an empty history', async (t) => {
  const { GET } = await import(`data:text/javascript;base64,${Buffer.from(js + '\n// cold start').toString('base64')}`)
  for (const [key, value] of Object.entries({ SPOTIFY_CLIENT_ID: 'fixture', SPOTIFY_CLIENT_SECRET: 'fixture', SPOTIFY_REFRESH_TOKEN: 'fixture', SPOTIFY_STORAGE_KEY: undefined })) {
    const old = process.env[key]
    if (value === undefined) delete process.env[key]; else process.env[key] = value
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old })
  }
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const replies = [
    new Response(null, { status: 503 }),
    Response.json({ access_token: 'token', expires_in: 3600 }),
    new Response(null, { status: 204 }),
    Response.json({ items: [] }),
  ]
  t.mock.method(globalThis, 'fetch', async () => replies.shift())
  assert.deepEqual(await (await GET()).json(), { configured: true, track: null, unavailable: true })
  now += 31000
  assert.deepEqual(await (await GET()).json(), { configured: true, track: null })
})

test('Spotify shares requests, honors backoff, serves recent tracks and stops on expired authorization', async (t) => {
  const { GET } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
  for (const key of ['SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET', 'SPOTIFY_REFRESH_TOKEN']) {
    const old = process.env[key]
    process.env[key] = 'fixture'
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old })
  }
  const storageKey = process.env.SPOTIFY_STORAGE_KEY
  delete process.env.SPOTIFY_STORAGE_KEY
  t.after(() => { if (storageKey !== undefined) process.env.SPOTIFY_STORAGE_KEY = storageKey })
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const replies = [
    Response.json({ access_token: 'token', expires_in: 3600 }),
    Response.json({ item: { name: 'Track' }, is_playing: true }),
    new Response(null, { status: 429, headers: { 'Retry-After': '90' } }),
    new Response(null, { status: 204 }),
    Response.json({ items: [{ track: { name: 'Previous' }, played_at: '2026-11-04' }] }),
    Response.json({ error: 'invalid_grant' }, { status: 400 }),
  ]
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.ok(init.signal)
    calls.push(url)
    assert.ok(replies.length)
    return replies.shift()
  })
  const load = async () => (await GET()).json()
  const [a, b] = await Promise.all([load(), load()])
  assert.deepEqual(a, b)
  assert.equal(a.track.isPlaying, true)
  assert.equal(calls.length, 2)
  now += 31000
  assert.equal((await load()).track.isPlaying, false)
  now += 60000
  await load()
  assert.equal(calls.length, 3)
  now += 31000
  assert.equal((await load()).track.title, 'Previous')
  assert.match(calls[4], /recently-played/)
  now += 3600000
  assert.equal((await load()).configured, false)
  now += 3600000
  await load()
  assert.equal(calls.length, 6)
})
