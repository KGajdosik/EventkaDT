import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { organiserEmail, ui } from './data'
import type { Lang } from './data'
import { FeedbackInvitationInvalidError, feedbackMaxLength, listFeedback, sendFeedbackInvitations, sharedEvents, submitInvitedFeedback } from './eventBackend'
import type { Feedback } from './eventBackend'

export default function EventFeedback({ eventId, lang }: { eventId: string; lang: Lang }) {
  const [entries, setEntries] = useState<Feedback[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const t = ui[lang]

  useEffect(() => {
    let active = true
    void listFeedback(eventId).then(latest => {
      if (active) setEntries(latest)
    }).catch(error => {
      if (!active) return
      console.error('Could not load event feedback.', error)
      setLoadError(true)
    })
    return () => { active = false }
  }, [eventId])

  return <section className="form-card event-feedback" aria-labelledby="event-feedback-title">
    <h2 id="event-feedback-title">{t.feedback}</h2>
    {loadError ? <p role="alert">{t.feedbackLoadFailed}</p> : entries === null ? <p role="status">{t.feedbackLoading}</p>
      : entries.length ? <ul className="feedback-entries">{entries.map(entry => <li key={entry.id}>{entry.body}</li>)}</ul>
        : <p>{t.feedbackNone}</p>}
  </section>
}

export function FeedbackInvitation({ eventId, title, token, lang, onBack, onPosted }: {
  eventId: string
  title: string
  token: string
  lang: Lang
  onBack: () => void
  onPosted: () => void
}) {
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const t = ui[lang]

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!body.trim()) { setError(t.feedbackEmptyMessage); return }
    setError('')
    setBusy(true)
    try {
      await submitInvitedFeedback(eventId, token, body)
      onPosted()
    } catch (error) {
      if (error instanceof FeedbackInvitationInvalidError) setError(t.feedbackInvalidLink)
      else {
        console.error('Could not post invited feedback.', error)
        setError(t.feedbackSubmitFailed)
      }
    } finally {
      setBusy(false)
    }
  }

  return <section className="form-card registration-card event-feedback" aria-labelledby="feedback-invitation-title">
    <button type="button" className="quiet-button attendee-back" disabled={busy} onClick={onBack}>← {t.eventInfo}</button>
    <h1 id="feedback-invitation-title">{t.feedback}: {title}</h1>
    {!sharedEvents || !/^[a-f0-9]{64}$/.test(token) ? <p role="alert">{t.feedbackInvalidLink}</p> : <form onSubmit={submit}>
      <label className="field"><span>{t.feedbackMessage}</span><textarea required disabled={busy} maxLength={feedbackMaxLength}
        value={body} onChange={event => setBody(event.target.value)} /></label>
      <p>{t.feedbackPublicNotice}</p>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="primary-button" disabled={busy}>{t.feedbackSubmit}</button>
    </form>}
  </section>
}

export function FeedbackRequests({ eventId, organiserCode }: { eventId: string; organiserCode: string }) {
  const [input, setInput] = useState('')
  const [result, setResult] = useState<Awaited<ReturnType<typeof sendFeedbackInvitations>> | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setResult(null)
    setError('')
    const addresses = [...new Set(input.split(/[\s,;]+/).filter(Boolean).map(email => email.toLowerCase()))]
    if (!addresses.length || addresses.length > 50 || addresses.some(email => !organiserEmail(email))) {
      setError('Enter 1 to 50 valid email addresses, separated by commas or new lines.')
      return
    }
    setBusy(true)
    try {
      setResult(await sendFeedbackInvitations(eventId, organiserCode, addresses))
      setInput('')
    } catch (error) {
      console.error('Could not send feedback invitations.', error)
      setError(error instanceof Error ? error.message : 'Could not send invitations. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="form-card">
    <div className="form-card-heading"><h3>Feedback requests</h3></div>
    {!sharedEvents ? <p>Sending feedback invitations requires the shared event backend and a configured email sender.</p> : <>
      <p>Enter the email addresses for this event. Each recipient gets the same message and their own single-use feedback link. Recipients won’t see each other’s addresses.</p>
      <form onSubmit={send}>
        <label className="field"><span>Recipient email addresses</span><textarea required disabled={busy} value={input} maxLength={13000}
          placeholder={'attendee@example.com\nanother@example.com'} onChange={event => setInput(event.target.value)} /></label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Sending invitations…' : 'Send feedback requests'}</button>
      </form>
      {result && <p role="status">{result.accepted ? `Email provider accepted ${result.accepted} invitation${result.accepted === 1 ? '' : 's'} for delivery.` : 'No new invitations accepted for delivery.'}
        {result.skipped > 0 && ` ${result.skipped} already submitted feedback.`}</p>}
    </>}
  </section>
}
