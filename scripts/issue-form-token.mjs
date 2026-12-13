// Run locally with database credentials. Give the token only to the address on the record.
import { createHash, randomBytes } from 'node:crypto'
import { PrismaClient } from '@prisma/client'

const [form, id] = process.argv.slice(2)
if (!['newsletter', 'rsvp'].includes(form) || !id || !process.stdout.isTTY) {
  throw new Error('Run in a private terminal: node --env-file=.env.local scripts/issue-form-token.mjs newsletter|rsvp RECORD_ID')
}
const db = new PrismaClient()
try {
  const token = randomBytes(32).toString('base64url')
  const hash = createHash('sha256').update(token).digest('hex')
  const target = form === 'newsletter'
    ? await db.newsletterSubscription.update({ where: { id }, data: { confirmationHash: hash, confirmationUntil: new Date(Date.now() + 30 * 60000) }, select: { email: true } })
    : await db.eventRSVP.update({ where: { id }, data: { editTokenHash: hash }, select: { email: true } })
  console.log(`Deliver only to ${target.email}: ${token}`)
} finally {
  await db.$disconnect()
}
