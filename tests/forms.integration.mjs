// Requires a production build and a disposable, migrated loopback database.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes, createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import test from 'node:test'
import { PrismaClient } from '@prisma/client'

test('production form routes persist, protect, aggregate and throttle submissions', async (t) => {
  const url = new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname, '127.0.0.1')
  assert.equal(url.pathname, '/portfolio_form_test')
  const db = new PrismaClient()
  t.after(() => db.$disconnect())
  const eventId = randomUUID()
  const ipBytes = randomBytes(3)
  const clientIp = `10.${ipBytes[0]}.${ipBytes[1]}.${ipBytes[2]}`
  const email = `Guest-${eventId}@example.org`
  const port = '34859'
  const base = `http://127.0.0.1:${port}/api`
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port], {
    env: { ...process.env, NODE_ENV: 'production', DATABASE_URL_POOLING: url.href, RSVP_EVENT_IDS: eventId,
      CONTACT_NOTIFICATION_URL: '', SPOTIFY_CLIENT_ID: '', GITHUB_TOKEN: '', VERCEL: '', FORM_TRUSTED_IP_HEADER: 'x-ci-ip' },
    stdio: 'inherit',
  })
  const exited = once(server, 'exit')
  t.after(async () => { server.kill(); await exited })
  const totals = () => fetch(`${base}/rsvp/?eventId=${eventId}`).then((r) => r.json())
  for (let i = 0; i < 100; i++) {
    assert.equal(server.exitCode, null)
    try { await totals(); break } catch { await delay(100) }
  }
  const post = (form, body, token, ip = clientIp) => fetch(`${base}/${form}/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ci-ip': ip,
      ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: typeof body === 'string' ? body : JSON.stringify(body),
  })
  for (const form of ['contact', 'newsletter', 'rsvp']) {
    assert.equal((await post(form, '{')).status, 400)
    assert.equal((await post(form, 'x'.repeat(32769))).status, 413)
  }
  const contact = { name: 'Guest', email, message: 'Hello from the CI test' }
  assert.equal((await post('contact', { ...contact, name: '  ' })).status, 400)
  assert.equal((await post('contact', contact)).status, 201)
  assert.equal((await db.contactSubmission.findFirstOrThrow({ where: { email: email.toLowerCase() } })).ipAddress, null)

  const rsvp = { eventId, email, name: 'Guest', guestCount: 3, attending: 'YES' }
  assert.equal((await post('rsvp', { ...rsvp, eventId: 'unlisted' })).status, 400)
  assert.equal((await post('rsvp', { ...rsvp, guestCount: 1.5 })).status, 400)
  const newRsvp = await post('rsvp', rsvp)
  assert.equal(newRsvp.status, 201)
  const ack = await newRsvp.json()
  assert.equal(ack.editToken, undefined)
  assert.equal(ack.id, undefined)
  assert.match(ack.message, /already have an RSVP for this event, it has not been changed/)
  assert.deepEqual(await (await post('rsvp', { ...rsvp, attending: 'NO' })).json(), ack)
  const pending = await db.eventRSVP.findFirstOrThrow({ where: { eventId } })
  assert.equal(pending.attending, 'YES')
  assert.equal(pending.pending, true)
  assert.equal(pending.editTokenHash, null)
  assert.deepEqual(await totals(), { attendingCount: 0, totalGuests: 0 })
  const editToken = randomBytes(32).toString('base64url')
  await db.eventRSVP.update({ where: { id: pending.id }, data: {
    editTokenHash: createHash('sha256').update(editToken).digest('hex'),
  } })
  assert.equal((await post('rsvp', rsvp, 'x'.repeat(43))).status, 403)
  assert.equal((await post('rsvp', rsvp, editToken)).status, 201)
  assert.deepEqual(await totals(), { attendingCount: 1, totalGuests: 3 })
  // A repeat without the token gets the same reply and cannot alter or uncount a confirmed guest.
  assert.deepEqual(await (await post('rsvp', { ...rsvp, attending: 'NO', guestCount: 1 })).json(), ack)
  assert.deepEqual(await totals(), { attendingCount: 1, totalGuests: 3 })
  assert.equal((await post('rsvp', { ...rsvp, attending: 'NO' }, editToken)).status, 201)
  assert.deepEqual(await totals(), { attendingCount: 0, totalGuests: 0 })

  const signup = await post('newsletter', { email, name: 'Original', preferences: ['blog'] })
  assert.equal(signup.status, 201)
  assert.equal((await signup.json()).id, undefined)
  const { id, isActive } = await db.newsletterSubscription.findUniqueOrThrow({ where: { email: email.toLowerCase() } })
  assert.equal(isActive, false)
  const token = randomBytes(32).toString('base64url')
  await db.newsletterSubscription.update({ where: { id }, data: {
    email, isActive: false, unsubscribedAt: new Date(), confirmationHash: createHash('sha256').update(token).digest('hex'),
    confirmationUntil: new Date(Date.now() + 60000),
  } })
  assert.equal((await post('newsletter', { email: email.toUpperCase() })).status, 201)
  const preserved = await db.newsletterSubscription.findUniqueOrThrow({ where: { id } })
  assert.equal(preserved.isActive, false)
  assert.equal(preserved.name, 'Original')
  assert.deepEqual(preserved.preferences, ['blog'])
  assert.equal((await post('newsletter', { email, preferences: ['new_work'] }, token)).status, 201)
  assert.equal((await post('newsletter', { email }, token)).status, 403)
  const confirmed = await db.newsletterSubscription.findUniqueOrThrow({ where: { id } })
  assert.equal(confirmed.isActive, true)
  assert.equal(confirmed.unsubscribedAt, null)
  assert.deepEqual(confirmed.preferences, ['new_work'])
  // A burst runs concurrently against the same IP and database.
  // The limit is 10 per address per clock minute, so use a new address and keep
  // the burst inside one minute.
  const secondsLeft = 60 - (Date.now() / 1000) % 60
  if (secondsLeft < 15) await delay(secondsLeft * 1000 + 100)
  const burstIp = `10.${[...randomBytes(3)].join('.')}`
  const replies = await Promise.all(Array.from({ length: 22 }, () => post('contact', contact, undefined, burstIp)))
  assert.equal(replies.filter((r) => r.status === 201).length, 10)
  const limited = replies.filter((r) => r.status === 429)
  assert.equal(limited.length, 12)
  assert.ok(limited.every((r) => Number(r.headers.get('retry-after')) > 0))
})
