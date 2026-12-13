import { createHash } from 'node:crypto'
import { isIP } from 'node:net'
import { NextResponse } from 'next/server'
import type { ZodType } from 'zod'
import { getPrismaClient } from '@/lib/prisma'

export class FormError extends Error {
  constructor(readonly status: number, message: string, readonly retryAfter?: number) {
    super(message)
  }
}

export function formError(error: unknown, fallback: string) {
  if (error instanceof FormError) {
    return NextResponse.json({ error: error.message }, {
      status: error.status,
      headers: error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : undefined,
    })
  }
  console.error(fallback, error instanceof Error ? error.name : 'Unknown error')
  return NextResponse.json({ error: fallback }, { status: 500 })
}

export function clientAddress(request: Request) {
  // Trust only the address written by the deployment proxy.
  const header = process.env.VERCEL === '1' ? 'x-vercel-forwarded-for' : process.env.FORM_TRUSTED_IP_HEADER
  const ip = header && request.headers.get(header)?.split(',')[0].trim()
  return ip && isIP(ip) ? ip : 'unknown'
}

export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

export function ownerToken(request: Request) {
  return /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(request.headers.get('authorization') ?? '')?.[1]
}

async function limitWrites(request: Request, form: string) {
  const db = getPrismaClient()
  const now = new Date()
  const expiresAt = new Date((Math.floor(now.getTime() / 60000) + 1) * 60000)
  const key = digest([form, clientAddress(request), expiresAt.toISOString()].join(':'))
  await db.formRateLimit.deleteMany({ where: { expiresAt: { lte: now } } })
  const rows = await db.$executeRaw`
    INSERT INTO "FormRateLimit" ("key", "count", "expiresAt") VALUES (${key}, 1, ${expiresAt}::timestamptz AT TIME ZONE 'UTC')
    ON CONFLICT ("key") DO UPDATE SET "count" = "FormRateLimit"."count" + 1
    WHERE "FormRateLimit"."count" < 10
  `
  if (!rows) throw new FormError(429, 'Too many submissions. Please try again shortly.', Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 1000)))
}

export async function readForm<T>(request: Request, schema: ZodType<T>, form: string): Promise<T> {
  const limit = 32 * 1024
  if (Number(request.headers.get('content-length')) > limit) throw new FormError(413, 'Request too large.')
  const reader = request.body?.getReader()
  if (!reader) throw new FormError(400, 'Expected a JSON body.')
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let text = ''
  let size = 0
  let body: unknown
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        await reader.cancel()
        throw new FormError(413, 'Request too large.')
      }
      text += decoder.decode(value, { stream: true })
    }
    body = JSON.parse(text + decoder.decode())
  } catch (error) {
    if (error instanceof FormError) throw error
    throw new FormError(400, 'Invalid JSON.')
  } finally {
    reader.releaseLock()
  }
  const result = schema.safeParse(body)
  if (!result.success) throw new FormError(400, 'Invalid form data. Please check your inputs.')
  await limitWrites(request, form)
  return result.data
}
