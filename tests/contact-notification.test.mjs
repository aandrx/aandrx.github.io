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
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls.push(options)
    return new Response(null, { status: calls.length === 1 ? 503 : 204 })
  })
  delete process.env.CONTACT_NOTIFICATION_URL
  await notifyContact('message-id')
  assert.equal(calls.length, 0)
  process.env.CONTACT_NOTIFICATION_URL = 'https://example.invalid/test'
  await notifyContact('message-id')
  assert.equal(calls.length, 2)
  for (const call of calls) {
    assert.equal(call.headers['Idempotency-Key'], 'message-id')
    assert.deepEqual(Object.keys(JSON.parse(call.body)).sort(), ['id', 'text'])
    assert.equal(call.redirect, 'error')
  }
})
