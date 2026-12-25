import { after, NextRequest, NextResponse } from 'next/server'
import { getPrismaClient } from '@/lib/prisma'
import { contactFormSchema } from '@/lib/validations'

import { notifyContact } from '@/lib/contact-notification'
import { formError, readForm } from '@/lib/public-forms'

export async function POST(request: NextRequest) {
  try {
    const validated = await readForm(request, contactFormSchema, 'contact')
    const prisma = getPrismaClient()

    // Create submission in database
    const submission = await prisma.contactSubmission.create({
      data: {
        name: validated.name,
        email: validated.email,
        subject: validated.subject || null,
        message: validated.message,
        status: 'NEW',
      },
    })

    if (process.env.CONTACT_NOTIFICATION_URL) {
      after(() => notifyContact(submission.id))
    }
    return NextResponse.json(
      { success: true, message: 'Thank you for your message.' },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    return formError(error, 'Failed to submit contact form. Please try again.')
  }
}
