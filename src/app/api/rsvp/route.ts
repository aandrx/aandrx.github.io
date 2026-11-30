import { randomBytes } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getPrismaClient } from '@/lib/prisma'
import { eventIdSchema, rsvpFormSchema } from '@/lib/validations'
import { digest, FormError, formError, ownerToken, readForm } from '@/lib/public-forms'

export async function POST(request: NextRequest) {
  try {
    const { eventId, email, ...fields } = await readForm(request, rsvpFormSchema, 'rsvp')
    const db = getPrismaClient()
    const data = {
      ...fields,
      phone: fields.phone || null,
      dietaryRestrictions: fields.dietaryRestrictions || null,
      message: fields.message || null,
    }
    // Exact case-insensitive equality also finds pre-normalization rows.
    const matches = await db.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "EventRSVP" WHERE "eventId" = ${eventId} AND lower(email) = lower(${email}) LIMIT 2
    `
    const token = ownerToken(request)
    let id: string
    let editToken: string | undefined
    if (matches.length || request.headers.has('authorization')) {
      if (matches.length !== 1 || !token) throw new FormError(403, 'A valid RSVP edit token is required.')
      id = matches[0].id
      const changed = await db.eventRSVP.updateMany({ where: { id, editTokenHash: digest(token) }, data })
      if (!changed.count) throw new FormError(403, 'A valid RSVP edit token is required.')
    } else {
      const events = (process.env.RSVP_EVENT_IDS ?? '').split(',').map((value) => value.trim())
      if (!events.includes(eventId)) throw new FormError(400, 'This event is not accepting new RSVPs.')
      editToken = randomBytes(32).toString('base64url')
      const created = await db.eventRSVP.createManyAndReturn({
        data: { ...data, eventId, email, editTokenHash: digest(editToken) }, skipDuplicates: true, select: { id: true },
      })
      if (!created.length) throw new FormError(409, 'An RSVP already exists. Use its edit token.')
      id = created[0].id
    }
    return NextResponse.json({ success: true, message: 'RSVP submitted successfully!', id, editToken }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return formError(error, 'Failed to submit RSVP. Please try again.')
  }
}

export async function GET(request: NextRequest) {
  try {
    const parsed = eventIdSchema.safeParse(request.nextUrl.searchParams.get('eventId'))
    if (!parsed.success) throw new FormError(400, 'A valid eventId parameter is required.')
    const result = await getPrismaClient().eventRSVP.aggregate({
      where: { eventId: parsed.data, attending: 'YES' },
      _count: true,
      _sum: { guestCount: true },
    })
    return NextResponse.json({ attendingCount: result._count, totalGuests: result._sum.guestCount ?? 0 })
  } catch (error) {
    return formError(error, 'Failed to fetch RSVP count.')
  }
}
