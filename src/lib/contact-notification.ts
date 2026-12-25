// Optional operator webhook. Keep contact details in the database only.
export async function notifyContact(id: string) {
  const url = process.env.CONTACT_NOTIFICATION_URL
  if (!url) return
  if (!URL.canParse(url) || new URL(url).protocol !== 'https:') {
    console.warn('Contact notification skipped. CONTACT_NOTIFICATION_URL must be an https URL.')
    return
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': id },
        body: JSON.stringify({ text: 'New portfolio contact message. Check the private inbox.', id }),
        redirect: 'error',
        signal: AbortSignal.timeout(2500),
      })
      if (response.ok) return
      if (response.status < 500 && response.status !== 429) break
    } catch {
      // Never log a webhook URL, payload, or underlying fetch error.
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)))
  }
  console.warn('Contact notification failed. Check NEW records in ContactSubmission.')
}
