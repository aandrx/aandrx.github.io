import { NextRequest, NextResponse } from 'next/server'
import { getPrismaClient } from '@/lib/prisma'
import { contactFormSchema } from '@/lib/validations'

import { clientAddress, formError, readForm } from '@/lib/public-forms'

export async function POST(request: NextRequest) {
  try {
    const validated = await readForm(request, contactFormSchema, 'contact')
    const prisma = getPrismaClient()
    const ipAddress = clientAddress(request)

    // Create submission in database
    const submission = await prisma.contactSubmission.create({
      data: {
        name: validated.name,
        email: validated.email,
        subject: validated.subject || null,
        message: validated.message,
        ipAddress: ipAddress,
        status: 'NEW',
      },
    })

    return NextResponse.json(
      { 
        success: true, 
        message: 'Thank you for your message! I will get back to you soon.',
        id: submission.id 
      },
      { status: 201 }
    )
  } catch (error) {
    return formError(error, 'Failed to submit contact form. Please try again.')
  }
}
