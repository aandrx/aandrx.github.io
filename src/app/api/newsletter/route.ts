import { NextRequest, NextResponse } from 'next/server'
import { getPrismaClient } from '@/lib/prisma'
import { newsletterSchema } from '@/lib/validations'
import { digest, FormError, formError, ownerToken, readForm } from '@/lib/public-forms'

export async function POST(request: NextRequest) {
  try {
    const { email, name, preferences } = await readForm(request, newsletterSchema, 'newsletter')
    const db = getPrismaClient()
    const findExisting = () => db.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "NewsletterSubscription" WHERE lower(email) = lower(${email}) ORDER BY id LIMIT 2
    `
    let existing = await findExisting()
    let id = existing[0]?.id
    if (request.headers.has('authorization')) {
      const token = ownerToken(request)
      if (!token || existing.length !== 1) throw new FormError(403, 'Invalid confirmation token.')
      const result = await db.newsletterSubscription.updateMany({
        where: { id, confirmationHash: digest(token), confirmationUntil: { gt: new Date() } },
        data: { name, preferences, isActive: true, unsubscribedAt: null, unsubscribeReason: null, confirmationHash: null, confirmationUntil: null },
      })
      if (!result.count) throw new FormError(403, 'Invalid or expired confirmation token.')
    } else if (!id) {
      const created = await db.newsletterSubscription.createManyAndReturn({
        data: { email, name, preferences: preferences ?? ['new_work'] }, skipDuplicates: true, select: { id: true },
      })
      if (!created.length) existing = await findExisting()
      id = created[0]?.id ?? existing[0]?.id
    }
    return NextResponse.json({ success: true, message: 'Newsletter request received.', id }, { status: 201 })
  } catch (error) {
    return formError(error, 'Failed to subscribe. Please try again.')
  }
}
