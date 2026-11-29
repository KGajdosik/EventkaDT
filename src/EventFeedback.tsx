import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { organiserEmail, ui } from './data'
import type { Lang } from './data'
import { FeedbackInvitationInvalidError, feedbackMaxLength, listFeedback, prepareFeedbackDrafts, sharedEvents, submitInvitedFeedback } from './eventBackend'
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
  const [result, setResult] = useState<Awaited<ReturnType<typeof prepareFeedbackDrafts>> | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function prepare(event: FormEvent<HTMLFormElement>) {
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
      setResult(await prepareFeedbackDrafts(eventId, organiserCode, addresses))
    } catch (error) {
      console.error('Could not prepare feedback drafts.', error)
      setError(error instanceof Error ? error.message : 'Could not prepare drafts. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="form-card">
    <div className="form-card-heading"><h3>Feedback requests</h3></div>
    {!sharedEvents ? <p>Preparing feedback invitations requires the shared event backend.</p> : <>
      <p>Prepare one draft per recipient. Each draft contains a private, single-use feedback link. Open and send each draft from your email app.</p>
      <form onSubmit={prepare}>
        <label className="field"><span>Recipient email addresses</span><textarea required disabled={busy} value={input} maxLength={13000}
          placeholder={'attendee@example.com\nanother@example.com'} onChange={event => { setInput(event.target.value); setResult(null) }} /></label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Preparing drafts…' : 'Prepare email drafts'}</button>
      </form>
      {result && <>
        <p role="status">{result.drafts.length ? `${result.drafts.length} email draft${result.drafts.length === 1 ? '' : 's'} ready. No emails were sent.` : 'No drafts needed.'}
          {result.skipped > 0 && ` ${result.skipped} already submitted feedback.`}</p>
        {result.drafts.length > 0 && <ul>
          {result.drafts.map(({ email, subject, text }) => {
            const at = email.lastIndexOf('@')
            const address = `${encodeURIComponent(email.slice(0, at))}@${email.slice(at + 1)}`
            return <li key={email}><a href={`mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`}>Open email draft for {email}</a></li>
          })}
        </ul>}
      </>}
    </>}
  </section>
}
