'use client'

import './contact.css'
import Navigation from '@/components/Navigation'
import { useState, FormEvent, useRef } from 'react'

const emptyDraft = { name: '', email: '', subject: '', message: '' }
type Field = keyof typeof emptyDraft
const limits = { name: 160, email: 254, subject: 300, message: 8000 }
const labels = { name: 'Name', email: 'Email', subject: 'Subject', message: 'Message' }
const fields = Object.keys(emptyDraft) as Field[]

function validate(draft: typeof emptyDraft) {
  const errors: Partial<Record<Field, string>> = {}
  if (draft.name.length < 2) errors.name = 'Enter at least 2 characters for your name.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)) errors.email = 'Enter a valid email address.'
  if (draft.message.length < 10) errors.message = 'Enter at least 10 characters for your message.'
  for (const field of fields) {
    if (draft[field].length > limits[field]) errors[field] = `Use at most ${limits[field]} characters for ${field}.`
  }
  return errors
}

export default function ContactPage() {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const [formData, setFormData] = useState(emptyDraft)
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (status === 'loading' || status === 'success') return
    const draft = {
      name: formData.name.trim(), email: formData.email.trim(),
      subject: formData.subject.trim(), message: formData.message.trim(),
    }
    const invalid = validate(draft)
    setErrors(invalid)
    setErrorMessage('')
    const first = fields.find((field) => invalid[field])
    if (first) {
      const control = event.currentTarget.elements.namedItem(first)
      if (control instanceof HTMLElement) control.focus()
      return
    }
    setStatus('loading')
    try {
      const response = await fetch('/api/contact/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => null)
        setErrorMessage(response.status === 429
          ? 'Too many messages. Please try again later.'
          : data?.error || 'Your message could not be sent. Please try again.')
        setStatus('error')
        return
      }
      setFormData(emptyDraft)
      setStatus('success')
      if (dialogRef.current?.open) closeRef.current?.focus()
    } catch {
      setErrorMessage('Connection interrupted. Your draft is still here. Please try again.')
      setStatus('error')
    }
  }

  return (
    <div className="layout">
      <Navigation />
      <main id="container" className="contact-container ie">
        <div className="post contact-post">
          <div className="info">
            <h1 id="main-content" tabIndex={-1} className="title section">Contact</h1>
            <div className="clear"></div>
          </div>

          <div className="content">
            <p><strong>Tel:</strong> <a href="tel:+15094056458">+15094056458</a></p>
            <p>
              <strong>Email:</strong> <a href="mailto:andrxwliu@gmail.com">andrxwliu@gmail.com</a>
              {' / '}<a href="mailto:aliu458@gatech.edu">aliu458@gatech.edu</a>
            </p>
            <p><strong>GitHub:</strong> <a href="https://github.com/aandrx">aandrx</a></p>

            <div style={{ marginTop: '40px' }}>
              <button
                onClick={() => {
                  if (status === 'success') setStatus('idle')
                  dialogRef.current?.showModal()
                }}
                className="contact-open"
              >
                Send me a message
              </button>
            </div>

            <dialog ref={dialogRef} className="contact-dialog" aria-labelledby="contact-title">
              <h2 id="contact-title">Contact Form</h2>
              <button ref={closeRef} className="contact-close" type="button" aria-label="Close contact form"
                onClick={() => dialogRef.current?.close()}>×</button>
              <form aria-busy={status === 'loading'} onSubmit={handleSubmit} noValidate>
                <fieldset disabled={status === 'loading' || status === 'success'}>
                  {fields.map((field) => {
                    const id = `contact-${field}`
                    const control = {
                      placeholder: field === 'subject' ? 'Subject (optional)' : labels[field],
                      id, name: field, value: formData[field], required: field !== 'subject',
                      'aria-invalid': Boolean(errors[field]),
                      'aria-describedby': errors[field] ? id + '-error' : undefined,
                      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                        setFormData({ ...formData, [field]: e.target.value })
                        if (errors[field]) setErrors({ ...errors, [field]: undefined })
                      },
                    }
                    return (
                      <div className="contact-field" key={field}>
                        <label className="sr-only" htmlFor={id}>
                          {labels[field]}{field === 'subject' ? ' (optional)' : ''}
                          {field === 'message' && ' (10 to 8,000 characters)'}
                        </label>
                        {field === 'message'
                          ? <textarea {...control} rows={6} />
                          : <input {...control} type={field === 'email' ? 'email' : 'text'}
                              autoComplete={field === 'subject' ? undefined : field} />}
                        {errors[field] && <span id={id + '-error'}>{errors[field]}</span>}
                      </div>
                    )
                  })}
                  <button className="contact-send" type="submit">{status === 'loading' ? 'Sending...' : 'Send Message'}</button>
                </fieldset>
              </form>
              <div role="alert">{errorMessage}</div>
              <div role="status">{status === 'success' ? "Message sent successfully! Thank you for getting in touch." : ''}</div>
            </dialog>
          </div>
        </div>

        <div className="tracer"></div>
        <div className="clear"></div>
      </main>
    </div>
  )
}
