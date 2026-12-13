import { z } from 'zod'

const email = z.string().trim().max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/).toLowerCase()
const name = z.string().trim().min(2).max(160)
export const eventIdSchema = z.string().trim().min(1).max(160)

export const contactFormSchema = z.object({
  name,
  email,
  subject: z.string().trim().max(300).optional(),
  message: z.string().trim().min(10).max(8000),
})
export type ContactFormData = z.infer<typeof contactFormSchema>

export const rsvpFormSchema = z.object({
  eventId: eventIdSchema,
  name,
  email,
  phone: z.string().trim().max(64).optional(),
  guestCount: z.number().int().min(1).max(10),
  attending: z.enum(['YES', 'NO', 'MAYBE']),
  dietaryRestrictions: z.string().trim().max(1000).optional(),
  message: z.string().trim().max(4000).optional(),
})
export type RSVPFormData = z.infer<typeof rsvpFormSchema>

export const newsletterSchema = z.object({
  email,
  name: z.string().trim().max(160).optional(),
  preferences: z.array(z.string().trim().min(1).max(64)).max(16).optional(),
})
export type NewsletterData = z.infer<typeof newsletterSchema>
