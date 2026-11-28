import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { datesOf, formatEventDate, registrationChoices, registrationLimits, ui, validRegistrationField } from './data'
import type { EventData, Lang, Registration } from './data'
import { bookingAvailability, BookingNotFoundError, listRegistrations, manageBooking, registerForEvent, RegistrationFormChangedError } from './eventBackend'
import type { Booking, BookingAvailability } from './eventBackend'
import { registrationWorkbook } from './registrationExport'

function focusHeading(heading: HTMLHeadingElement | null) {
  heading?.focus()
}

export default function EventRegistration({ eventId, event, lang, onBack }: {
  eventId: string
  event: EventData
  lang: Lang
  onBack: () => void
}) {
  const [formFields] = useState(() => event.registrationFields ?? [])
  const [dates] = useState(() => datesOf(event).filter(item => item.date))
  const fields = formFields.filter(validRegistrationField)
  const emailField = fields.find(field => field.type === 'email' && field.required)
  const [operation, setOperation] = useState<'register' | 'manage'>('register')
  const [busy, setBusy] = useState(false)
  const [selection, setSelection] = useState(dates.length === 1 ? dates[0].date : '')
  const [availability, setAvailability] = useState<BookingAvailability[] | null>(null)
  const [availabilityError, setAvailabilityError] = useState(false)
  const [receipt, setReceipt] = useState<(Booking & { code: string }) | null>(null)
  const [managed, setManaged] = useState<Booking | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const t = ui[lang]

  useEffect(() => {
    let active = true
    void bookingAvailability(eventId, dates).then(counts => {
      if (active) setAvailability(counts)
    }).catch(error => {
      if (!active) return
      console.error('Could not load booking availability.', error)
      setAvailabilityError(true)
    })
    return () => { active = false }
  }, [eventId, dates])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    const date = datesOf(event).find(item => item.date === selection)
    const answers = Object.fromEntries(fields.map(field => [field.id,
      field.type === 'checkbox' ? (form.has(field.id) ? 'true' : 'false') : String(form.get(field.id) ?? '').trim(),
    ]))
    const email = String(form.get(emailField?.id ?? 'booking-email') ?? '').trim()
    if (JSON.stringify(formFields) !== JSON.stringify(event.registrationFields ?? []) || !date) {
      setError(t.registrationChanged)
      return
    }
    if (fields.some(field => field.required && (field.type === 'checkbox' ? answers[field.id] !== 'true' : !answers[field.id]))) {
      setError(t.registrationRequired)
      return
    }
    setError('')
    setBusy(true)
    try {
      setReceipt(await registerForEvent(eventId, date, fields, answers, email))
    } catch (error) {
      console.error('Could not submit the registration.', error)
      setError(error instanceof RegistrationFormChangedError ? t.registrationChanged : t.registrationFailed)
    } finally {
      setBusy(false)
    }
  }

  async function checkBooking(cancel: boolean) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      setManaged(await manageBooking(eventId, datesOf(event), code.trim().toLowerCase(), cancel))
    } catch (error) {
      console.error('Could not manage the booking.', error)
      setManaged(null)
      setError(error instanceof BookingNotFoundError ? t.bookingNotFound : t.registrationFailed)
    } finally {
      setBusy(false)
    }
  }

  function showOperation(next: 'register' | 'manage') {
    if (next !== operation) {
      setError('')
      setOperation(next)
    }
  }

  function bookingResult(booking: Booking) {
    return <p role="status">{t[booking.status]} · {formatEventDate(booking.date, lang)}</p>
  }

  function dateLabel(date: typeof dates[number]) {
    const confirmed = availability?.find(item => item.date === date.date)?.confirmed ?? 0
    const capacity = availability && date.capacity !== null ? ` (${confirmed}/${date.capacity})` : ''
    const full = availability && date.capacity !== null && confirmed >= date.capacity
    return `${formatEventDate(date.date, lang)}${date.label ? ` — ${date.label}` : ''}${capacity}${full ? ` · ${t.waitlistChoice}` : ''}`
  }

  function goToManage(bookingCode: string) {
    setCode(bookingCode)
    setManaged(null)
    showOperation('manage')
  }

  const open = fields.length > 0 && dates.length > 0
  const showError = error && <p role="alert">{error}</p>
  return <section className="form-card registration-card" aria-labelledby="registration-title">
    <button className="quiet-button attendee-back" disabled={busy} onClick={onBack}>← {t.eventInfo}</button>
    <h1 id="registration-title" tabIndex={-1} ref={focusHeading}>{t.register}: {event.title}</h1>
    <p>{t.registrationNotice}</p>
    <fieldset className="registration-options" disabled={busy}>
      <legend className="sr-only">{t.register}</legend>
      <label><input type="radio" name="booking-operation" checked={operation === 'register'} onChange={() => showOperation('register')} /> {t.register}</label>
      <label><input type="radio" name="booking-operation" checked={operation === 'manage'} onChange={() => showOperation('manage')} /> {t.manageBooking}</label>
    </fieldset>
    {operation === 'manage' ? <form onSubmit={e => { e.preventDefault(); void checkBooking(false) }}>
      <fieldset disabled={busy}>
        <legend className="sr-only">{t.manageBooking}</legend>
        <label className="field"><span>{t.bookingCode}</span><input value={code} required autoComplete="off" maxLength={36} onChange={e => { setCode(e.target.value); setManaged(null); setError('') }} /></label>
        {showError}
        <button type="submit" className="primary-button registration-submit">{t.checkBooking}</button>
        {managed && bookingResult(managed)}
        {managed && managed.status !== 'cancelled' && <button type="button" className="secondary-button" onClick={() => void checkBooking(true)}>{t.cancelBooking}</button>}
      </fieldset>
    </form> : receipt ? <>
      {bookingResult(receipt)}
      <p>{t.keepBookingCode}</p>
      <p><code className="booking-code">{receipt.code}</code></p>
      <button type="button" className="secondary-button" onClick={() => goToManage(receipt.code)}>{t.manageBooking}</button>
    </> : !open ? <p role="status">{t.registrationUnavailable}</p> : <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend className="sr-only">{t.registrationSubmit}</legend>
        <fieldset className="registration-options">
          <legend>{t.chooseDate} *</legend>
          {dates.map(date => <label key={date.date}><input type="radio" name="event-date" value={date.date} required checked={selection === date.date} onChange={() => setSelection(date.date)} /> {dateLabel(date)}</label>)}
          {availabilityError && <p role="status">{t.availabilityUnavailable}</p>}
        </fieldset>
        <p>{t.registrationRequired}</p>
        <div className="form-grid">
          {!emailField && <label className="field"><span>{t.bookingEmail} *</span><input type="email" name="booking-email" required maxLength={254} autoComplete="off" /></label>}
          {fields.map(field => {
            const label = <>{field.label} {field.required ? <span aria-hidden="true">*</span> : `(${t.registrationOptional})`}</>
            if (field.type === 'choice') return <fieldset className="registration-options" key={field.id}>
              <legend>{label}</legend>
              {!field.required && <label><input type="radio" name={field.id} value="" defaultChecked /> {t.noAnswer}</label>}
              {registrationChoices(field).map(choice => <label key={choice}><input type="radio" name={field.id} value={choice} required={field.required} /> {choice}</label>)}
            </fieldset>
            if (field.type === 'checkbox') return <label className="registration-check" key={field.id}><input type="checkbox" name={field.id} required={field.required} /><span>{label}</span></label>
            return <label className="field" key={field.id}><span>{label}</span><input type={field.type === 'email' ? 'email' : 'text'} name={field.id} required={field.required} maxLength={field.type === 'email' ? 254 : registrationLimits.answer} autoComplete="off" /></label>
          })}
        </div>
        {showError}
        <button type="submit" className="primary-button registration-submit">{t.registrationSubmit}</button>
      </fieldset>
    </form>}
  </section>
}

export function EventRegistrations({ eventId, organiserCode, shared }: {
  eventId: string
  organiserCode: string
  shared: boolean
}) {
  const [entries, setEntries] = useState<Registration[] | null>(null)
  const [action, setAction] = useState<'view' | 'download' | null>(null)
  const [error, setError] = useState('')

  async function load(nextAction: 'view' | 'download') {
    setAction(nextAction)
    setError('')
    try {
      const latest = await listRegistrations(eventId, organiserCode)
      setEntries(latest)
      if (nextAction === 'download' && latest.length > 0) {
        const workbook = await registrationWorkbook(latest)
        await workbook.toFile(`${eventId}-registrations.xlsx`)
      }
    } catch (error) {
      const message = nextAction === 'download' ? 'Could not download registrations.' : 'Could not load registrations.'
      console.error(message, error)
      setError(`${message} Please try again.`)
    } finally {
      setAction(null)
    }
  }

  return <section className="form-card">
    <div className="form-card-heading"><h3>Registrations</h3><div className="registration-actions">
      <button type="button" className="secondary-button" disabled={action !== null} onClick={() => void load('view')}>{entries ? 'Refresh registrations' : 'View registrations'}</button>
      <button type="button" className="secondary-button" disabled={action !== null} onClick={() => void load('download')}>Download Excel</button>
    </div></div>
    <p>{shared ? 'Anyone with the organiser demo code can read submitted answers. Use test data only.' : 'Only registrations saved in this browser appear here. Use test data only.'}</p>
    {action && <p role="status">{action === 'download' ? 'Preparing Excel download…' : 'Loading registrations…'}</p>}
    {error && <p role="alert">{error}</p>}
    {entries && !action && !error && (entries.length ? <ol className="registration-entries">{entries.map(entry =>
      <li key={entry.id}><time dateTime={entry.submittedAt}>{new Date(entry.submittedAt).toLocaleString()}</time>
        {entry.date && <p>{formatEventDate(entry.date)} · {ui.en[entry.status]}</p>}<dl>{entry.answers.map(({ label, value }, index) =>
        <div key={index}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl></li>
    )}</ol> : <p role="status">No registrations yet.</p>)}
  </section>
}
