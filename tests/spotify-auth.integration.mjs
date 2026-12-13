import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { createInterface } from 'node:readline'
import test from 'node:test'

test('Spotify setup accepts its callback and delivers the credential only on the local page', { timeout: 15000 }, async (t) => {
  const probe = createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const callback = new URL(`http://127.0.0.1:${probe.address().port}/callback`)
  await new Promise((resolve) => probe.close(resolve))
  const mock = `globalThis.fetch = async (url, init) => {
    if (url !== 'https://accounts.spotify.com/api/token' || init.body.get('code') !== 'fixture-code') throw Error('Unexpected token exchange')
    return Response.json({refresh_token: 'fixture-refresh-value'})
  }`
  const child = spawn(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(mock)}`, 'scripts/spotify-auth.mjs'], {
    env: { ...process.env, SPOTIFY_CLIENT_ID: 'fixture', SPOTIFY_CLIENT_SECRET: 'fixture', SPOTIFY_REDIRECT_URI: callback.href },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const exited = once(child, 'exit')
  t.after(() => child.kill())
  let output = ''
  child.stdout.on('data', (chunk) => { output += chunk })
  child.stderr.on('data', (chunk) => { output += chunk })
  let state
  for await (const line of createInterface({ input: child.stdout })) {
    if (line.trim().startsWith('https://accounts.spotify.com/authorize?')) {
      state = new URL(line.trim()).searchParams.get('state')
      break
    }
  }
  assert.match(state, /^[A-Za-z0-9_-]{43}$/)
  callback.searchParams.set('code', 'fixture-code')
  assert.equal((await fetch(callback)).status, 400)
  callback.searchParams.set('state', state)
  const success = await fetch(callback)
  assert.equal(success.status, 200)
  assert.equal(success.headers.get('cache-control'), 'no-store')
  assert.match(await success.text(), /fixture-refresh-value/)
  assert.equal((await exited)[0], 0)
  assert.doesNotMatch(output, /fixture-refresh-value/)
})
