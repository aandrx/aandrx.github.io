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
    const ack = (message: string) => NextResponse.json({ success: true, message }, {
      status: 201, headers: { 'Cache-Control': 'no-store' },
    })
    if (request.headers.has('authorization')) {
      if (matches.length !== 1 || !token) throw new FormError(403, 'A valid RSVP edit token is required.')
      const changed = await db.eventRSVP.updateMany({
        where: { id: matches[0].id, editTokenHash: digest(token) },
        data: { ...data, pending: false },
      })
      if (!changed.count) throw new FormError(403, 'A valid RSVP edit token is required.')
      return ack('RSVP updated.')
    }

    const events = (process.env.RSVP_EVENT_IDS ?? '').split(',').map((value) => value.trim())
    if (!events.includes(eventId)) throw new FormError(400, 'This event is not accepting new RSVPs.')
    if (!matches.length) {
      // Only the operator can issue an edit token to the address on record.
      await db.eventRSVP.createMany({ data: { ...data, eventId, email, pending: true }, skipDuplicates: true })
    }
    // One reply for both cases: accurate for a repeat request without revealing who is registered.
    return ack('RSVP request received. New registrations need email confirmation. If you already have an RSVP for this event, it has not been changed. Contact the organizer to change it.')
  } catch (error) {
    return formError(error, 'Failed to submit RSVP. Please try again.')
  }
}

export async function GET(request: NextRequest) {
  try {
    const parsed = eventIdSchema.safeParse(request.nextUrl.searchParams.get('eventId'))
    if (!parsed.success) throw new FormError(400, 'A valid eventId parameter is required.')
    const result = await getPrismaClient().eventRSVP.aggregate({
      where: { eventId: parsed.data, attending: 'YES', pending: false },
      _count: true,
      _sum: { guestCount: true },
    })
    return NextResponse.json({ attendingCount: result._count, totalGuests: result._sum.guestCount ?? 0 })
  } catch (error) {
    return formError(error, 'Failed to fetch RSVP count.')
  }
}
