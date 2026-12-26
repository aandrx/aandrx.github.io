import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/contact-notification.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
const { notifyContact } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)

test('contact alerts require configuration, retry with the same ID and send no form fields', async (t) => {
  const original = process.env.CONTACT_NOTIFICATION_URL
  t.after(() => {
    if (original === undefined) delete process.env.CONTACT_NOTIFICATION_URL
    else process.env.CONTACT_NOTIFICATION_URL = original
  })
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, ...options })
    return new Response(null, { status: calls.length === 1 ? 503 : 204 })
  })
  const timers = t.mock.method(globalThis, 'setTimeout', (callback) => queueMicrotask(callback))
  delete process.env.CONTACT_NOTIFICATION_URL
  await notifyContact('message-id')
  assert.equal(calls.length, 0)
  process.env.CONTACT_NOTIFICATION_URL = 'https://example.invalid/test'
  await notifyContact('message-id')
  assert.equal(calls.length, 2)
  assert.deepEqual(timers.mock.calls.map(({ arguments: [, delay] }) => delay), [500])
  for (const call of calls) {
    assert.equal(call.headers['Idempotency-Key'], 'message-id')
    assert.equal(call.url, 'https://example.invalid/test')
    assert.equal(call.method, 'POST')
    assert.equal(call.headers['Content-Type'], 'application/json')
    assert.deepEqual(JSON.parse(call.body), { id: 'message-id', text: 'New portfolio contact message. Check the private inbox.' })
    assert.equal(call.redirect, 'error')
  }

  // A broken address is a configuration mistake: warn once, do not retry or print it.
  const warnings = t.mock.method(console, 'warn', () => {})
  for (const address of ['not a url', 'http://example.invalid/test']) {
    process.env.CONTACT_NOTIFICATION_URL = address
    await notifyContact('message-id')
  }
  assert.equal(calls.length, 2)
  assert.equal(timers.mock.callCount(), 1)
  assert.equal(warnings.mock.callCount(), 2)
  for (const { arguments: [message] } of warnings.mock.calls) assert.doesNotMatch(message, /not a url|example\.invalid/)
})
