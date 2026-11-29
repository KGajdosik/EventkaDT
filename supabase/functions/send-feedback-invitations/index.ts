const encoder = new TextEncoder()
const hex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('')
const digest = async (value: string) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i

Deno.serve(async request => {
  const appUrl = Deno.env.get('FEEDBACK_APP_URL')
  const origin = request.headers.get('Origin')
  const app = appUrl && URL.canParse(appUrl) ? new URL(appUrl) : null
  const appOrigin = app?.protocol === 'https:' ? app.origin : null
  const cors = {
    'Access-Control-Allow-Origin': appOrigin ?? '*',
    'Access-Control-Allow-Headers': 'apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
  const reply = (value: object, status = 200) => Response.json(value, { status, headers: { ...cors, 'Cache-Control': 'no-store' } })
  if (appOrigin && origin && origin !== appOrigin) return reply({ error: 'Origin not allowed.' }, 403)
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405)
  if (!app || !appOrigin) {
    console.error('FEEDBACK_APP_URL must be an HTTPS URL.')
    return reply({ error: 'Email invitations are not configured. Set the public app URL in Supabase.' }, 503)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const secret = Deno.env.get('FEEDBACK_TOKEN_SECRET')
  if (!supabaseUrl || !serviceKey || !secret || !/^[a-f0-9]{64}$/i.test(secret)) {
    console.error('Missing or invalid feedback invitation configuration.')
    return reply({ error: 'Email invitations are not configured. Check the invitation secrets in Supabase.' }, 503)
  }

  let input: unknown
  try {
    const body = await request.text()
    if (body.length > 20000) return reply({ error: 'Invitation request is too large.' }, 413)
    input = JSON.parse(body)
  } catch {
    return reply({ error: 'Invalid invitation request.' }, 400)
  }
  if (!input || typeof input !== 'object') return reply({ error: 'Invalid invitation request.' }, 400)
  const { eventId, organiserCode, emails, draftRecipients, mode } = input as Record<string, unknown>
  if (mode !== undefined && mode !== 'drafts') return reply({ error: 'Invalid invitation mode.' }, 400)
  const addresses = mode === 'drafts' ? draftRecipients : emails
  if (typeof eventId !== 'string' || !/^event-(default|[a-f0-9-]{36})$/.test(eventId)
      || typeof organiserCode !== 'string' || !organiserCode || organiserCode.length > 256
      || !Array.isArray(addresses) || !addresses.length || addresses.length > 50
      || !addresses.every(email => typeof email === 'string' && email.length <= 254 && emailPattern.test(email))) {
    return reply({ error: 'Enter 1 to 50 valid recipient addresses.' }, 400)
  }

  const resendKey = mode === 'drafts' ? undefined : Deno.env.get('RESEND_API_KEY')
  const from = mode === 'drafts' ? undefined : Deno.env.get('FEEDBACK_EMAIL_FROM')
  if (mode !== 'drafts' && (!resendKey || !from)) {
    console.error('Missing verified sender configuration.')
    return reply({ error: 'Direct sending is not configured. Set the verified sender in Supabase.' }, 503)
  }

  try {
    const recipients = [...new Set<string>(addresses.map(email => email.toLowerCase()))].sort()
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const invitations = await Promise.all(recipients.map(async email => {
      const token = hex(await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify([eventId, email]))))
      return { email, token, hash: await digest(token) }
    }))
    const issued = await fetch(`${supabaseUrl}/rest/v1/rpc/eventkadt_issue_feedback_invitations`, {
      method: 'POST',
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_id: eventId, demo_code: organiserCode, token_hashes: invitations.map(item => item.hash) }),
      signal: AbortSignal.timeout(10000),
    })
    if (issued.status === 401) return reply({ error: 'Organiser access was rejected. Reopen the workspace and try again.' }, 401)
    if (issued.status === 404) return reply({ error: 'Event not found.' }, 404)
    if (!issued.ok) {
      console.error('Could not issue feedback invitations. HTTP status:', issued.status)
      return reply({ error: 'Could not prepare invitations. Check the Supabase setup.' }, 502)
    }
    const { title, pending } = await issued.json()
    if (typeof title !== 'string' || !Array.isArray(pending)) {
      console.error('Unexpected feedback invitation response from the database.')
      return reply({ error: 'Could not prepare invitations.' }, 502)
    }
    const subjectTitle = title.replace(/[\r\n]+/g, ' ')
    const messages = invitations.filter(item => pending.includes(item.hash)).map(item => {
      const link = new URL(app)
      link.searchParams.set('event', eventId)
      link.searchParams.set('view', 'feedback')
      link.hash = `feedback=${item.token}`
      return {
        email: item.email,
        subject: `Feedback request: ${subjectTitle}`,
        text: `Thank you for joining ${title}.\n\nPlease share your feedback using this private link:\n${link.href}\n\nYou can use the link once. Your feedback will be visible on the public event page.`,
      }
    })
    const skipped = recipients.length - messages.length
    if (mode === 'drafts') return reply({ drafts: messages, skipped })
    if (!messages.length) return reply({ accepted: 0, skipped })
    const payload = JSON.stringify(messages.map(({ email, subject, text }) => ({ from, to: [email], subject, text })))
    const sent = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `feedback/${await digest(payload)}`,
      },
      body: payload,
      signal: AbortSignal.timeout(15000),
    })
    if (!sent.ok) {
      console.error('Feedback email provider rejected the batch. HTTP status:', sent.status)
      return reply({ error: 'The email provider did not accept the invitations. Verify the sender setup or retry the same list.' }, 502)
    }
    const { data } = await sent.json()
    if (!Array.isArray(data) || data.length !== messages.length) {
      console.error('Could not confirm acceptance of the full feedback email batch.')
      return reply({ error: 'Could not confirm email acceptance. Retry the same list.' }, 502)
    }
    return reply({ accepted: data.length, skipped })
  } catch (error) {
    console.error('Feedback invitation request failed:', error instanceof Error ? error.name : 'Unknown error')
    return reply({ error: mode === 'drafts' ? 'Could not prepare invitation drafts. Please try again.' : 'Could not confirm whether invitations were sent. Retry the same list.' }, 502)
  }
})
