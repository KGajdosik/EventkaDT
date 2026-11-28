import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { languageLabels, seedEvent, STORAGE_KEY, ui } from './data'
import type { EventData, Lang } from './data'
import './organiser.css'

type Phase = 'before' | 'live' | 'after'
type EventRecord = { id: string; event: EventData }
type WorkspaceView = 'list' | 'create' | 'edit'
const EVENTS_KEY = 'eventkadt-events-v1'
const ACTIVE_EVENT_KEY = 'eventkadt-active-event-v1'
const ACCESS_CODE = 'EventkaDT'

function copyEvent<T>(value: T): T {
  return structuredClone(value)
}

function loadRecords(): EventRecord[] {
  try {
    const stored = localStorage.getItem(EVENTS_KEY)
    if (stored) {
      const parsed = JSON.parse(stored) as EventRecord[]
      if (Array.isArray(parsed) && parsed.length) return parsed
    }
    const previous = localStorage.getItem(STORAGE_KEY)
    const event = previous ? { ...copyEvent(seedEvent), ...JSON.parse(previous) } as EventData : copyEvent(seedEvent)
    return [{ id: 'event-default', event }]
  } catch {
    return [{ id: 'event-default', event: copyEvent(seedEvent) }]
  }
}

function formatDate(value: string) {
  if (!value) return 'Date to be confirmed'
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`))
}

function App() {
  const [records, setRecords] = useState<EventRecord[]>(loadRecords)
  const [activeId, setActiveId] = useState(() => {
    try { return localStorage.getItem(ACTIVE_EVENT_KEY) || 'event-default' } catch { return 'event-default' }
  })
  const active = records.find((record) => record.id === activeId) || records[0]
  const event = active.event
  const [lang, setLang] = useState<Lang>('en')
  const [phase, setPhase] = useState<Phase>('before')
  const [isAdmin, setIsAdmin] = useState(false)
  const [accessOpen, setAccessOpen] = useState(false)
  const [accessCode, setAccessCode] = useState('')
  const [view, setView] = useState<WorkspaceView>('list')
  const [toast, setToast] = useState('')
  const t = ui[lang]
  const rooms = useMemo(() => new Map(event.rooms.map((room) => [room.id, room.name])), [event.rooms])

  useEffect(() => {
    try {
      localStorage.setItem(EVENTS_KEY, JSON.stringify(records))
      localStorage.setItem(ACTIVE_EVENT_KEY, active.id)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(event))
    } catch { /* local demo remains usable if storage is unavailable */ }
  }, [records, active.id, event])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  function updateActive(next: EventData) {
    setRecords((current) => current.map((record) => record.id === active.id ? { ...record, event: next } : record))
  }

  function enterAdmin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (accessCode.trim() === ACCESS_CODE) {
      setIsAdmin(true)
      setAccessOpen(false)
      setAccessCode('')
      setView('list')
    } else setToast('That demo code is not correct.')
  }

  function createEvent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const title = String(form.get('title') || '').trim()
    const date = String(form.get('date') || '')
    if (!title || !date) return
    const newEvent = copyEvent(seedEvent)
    newEvent.title = title
    newEvent.date = date
    newEvent.attendees = 0
    newEvent.internationalGuests = 0
    newEvent.organizers = ''
    newEvent.description = { en: '', sk: '', de: '' }
    newEvent.rooms = []
    newEvent.sessions = []
    newEvent.materials = []
    newEvent.announcement = { en: '', sk: '', de: '' }
    newEvent.announcementVersion = 0
    const record = { id: `event-${Date.now()}`, event: newEvent }
    setRecords((current) => [...current, record])
    setActiveId(record.id)
    setView('edit')
    setToast('Event created. Add its details and publish when ready.')
  }

  function removeEvent(id: string) {
    if (records.length < 2) { setToast('Keep at least one event in your workspace.'); return }
    if (!window.confirm('Delete this event from this browser?')) return
    const remaining = records.filter((record) => record.id !== id)
    setRecords(remaining)
    if (activeId === id) setActiveId(remaining[0].id)
    setView('list')
  }

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#" onClick={(e) => { e.preventDefault(); setIsAdmin(false) }} aria-label="EventkaDT home"><span className="brand-mark">e</span><span className="brand-name">eventka<span>DT</span></span></a>
      <div className="topbar-center"><span className="live-dot" />{isAdmin ? 'Organiser workspace' : t.demoData}<span className="topbar-divider">·</span>{isAdmin ? event.title : t.preview}</div>
      <div className="topbar-actions">
        {!isAdmin && <label className="language-select"><span className="sr-only">Language</span><select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label="Language">{event.languages.map((code) => <option key={code} value={code}>{code.toUpperCase()}</option>)}</select></label>}
        <button className="organiser-button" onClick={() => isAdmin ? setIsAdmin(false) : setAccessOpen(true)}>{isAdmin ? 'Back to attendee view' : t.openOrganiser}</button>
      </div>
    </header>

    {!isAdmin ? <main className="page-wrap attendee-home">
      <div className="event-heading"><div><div className="eyebrow"><span className="eyebrow-line" />{t.eventInfo}</div><h1>{event.title}<span className="heading-period">.</span></h1><div className="event-meta"><span>{formatDate(event.date)}</span><i /><span>{event.attendees} {t.attendees}</span><i /><span>{event.internationalGuests} {t.international}</span></div></div>
        <div className="phase-switch" aria-label={t.preview}><span className="phase-caption">{t.preview}</span>{(['before', 'live', 'after'] as Phase[]).map((value) => <button key={value} className={phase === value ? 'selected' : ''} onClick={() => setPhase(value)}>{t[value]}</button>)}</div>
      </div>
      <section className={`hero hero-${phase}`}><div className="hero-copy"><span className="hero-kicker">{formatDate(event.date).toUpperCase()} · EVENT COMPANION</span><h2>{event.title}</h2><p>{event.description[lang] || event.description.en || 'Event information and programme.'}</p></div><div className="hero-art" aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-core"><span>e</span></div></div><div className="hero-bottom"><span>{event.title}</span><span>{formatDate(event.date)}</span></div></section>
      <nav className="section-tabs"><span className="active"><span className="icon">▦</span>{t.agenda}</span><span><span className="icon">⌖</span>{t.explore}</span><span><span className="icon">▤</span>{t.materials}</span></nav>
      <main className="content-grid"><section className="main-column"><div className="section-title-row"><div><div className="eyebrow"><span className="eyebrow-line" />{t.upNext}</div><h2>{t.allSessions}</h2></div><span className="session-count">{event.sessions.length} SESSIONS</span></div>
        {event.sessions.length ? <div className="timeline">{event.sessions.map((session, index) => <article className="timeline-row" key={session.id}><div className="timeline-time"><b>{session.start}</b><span>{session.end}</span></div><div className={`timeline-marker marker-${session.type}`}>{index + 1}</div><div className="timeline-content"><span className={`session-type type-${session.type}`}>{session.type.toUpperCase()}</span><h3>{session.title[lang] || session.title.en}</h3><p>{rooms.get(session.roomId) || t.room}{session.speaker ? ` · ${session.speaker}` : ''}</p></div></article>)}</div> : <div className="empty-state"><h3>{t.noSessions}</h3></div>}
      </section><aside className="side-column"><div className="side-card event-description"><div className="card-icon violet">✳</div><div className="eyebrow">{t.eventInfo}</div><p>{event.description[lang] || event.description.en || 'Event details will be added by the organisers.'}</p><div className="side-stat-row"><span><b>{event.attendees}</b> {t.attendees}</span><span><b>{event.internationalGuests}</b> {t.international}</span></div></div><div className="side-card location-card"><div className="eyebrow">{t.location}</div><h3>{event.rooms.length} {t.room}</h3>{event.rooms.map((room) => <p key={room.id}>{room.name}</p>)}</div></aside></main>
      <footer className="footer"><span>eventka<span>DT</span> · {event.title}</span><span>{t.storageNote}</span></footer>
    </main> : <main className="admin-layout organiser-layout">
      <aside className="admin-sidebar"><div className="admin-badge"><span className="admin-badge-icon">⚙</span><span><b>Organiser</b><small>EVENTKADT · LOCAL WORKSPACE</small></span></div><nav>
        <button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}><span className="admin-nav-num">01</span>List of Events<span className="nav-arrow">→</span></button>
        <button className={view === 'create' ? 'active' : ''} onClick={() => setView('create')}><span className="admin-nav-num">02</span>Add new Event<span className="nav-arrow">→</span></button>
        <button className={view === 'edit' ? 'active' : ''} onClick={() => setView('edit')}><span className="admin-nav-num">03</span>Event setup<span className="nav-arrow">→</span></button>
      </nav><button className="reset-button" onClick={() => { setIsAdmin(false); setView('list') }}>Back to attendee view</button></aside>
      <section className="admin-main"><div className="admin-head"><div><div className="eyebrow"><span className="eyebrow-line" />ORGANISER WORKSPACE</div><h2>{view === 'list' ? 'List of Events' : view === 'create' ? 'Add new Event' : 'Event setup'}</h2><p>Manage your event information in this browser.</p></div><span className="draft-badge"><span/>LOCAL DEMO</span></div>
        <div className="admin-notice"><span>i</span><span>Events are stored in this browser only. Demo access code: <b>EventkaDT</b>. This code is visible in the prototype and is not production security.</span></div>
        {view === 'list' && <section className="event-list-view"><div className="event-list-heading"><div><h3>Your events</h3><p>{records.length} {records.length === 1 ? 'event' : 'events'} in this workspace</p></div><button className="primary-button" onClick={() => setView('create')}>＋ Add new Event</button></div>
          {records.length ? <div className="event-record-list">{records.map((record) => <article className={`event-record ${record.id === activeId ? 'current' : ''}`} key={record.id}><button className="event-record-main" onClick={() => { setActiveId(record.id); setView('edit') }}><span className="event-record-icon">✳</span><span className="event-record-copy"><b>{record.event.title || 'Untitled event'}</b><small>{formatDate(record.event.date)} · {record.event.sessions.length} sessions · {record.event.rooms.length} rooms</small></span><span className="event-record-open">Open →</span></button><button className="small-remove" aria-label={`Delete ${record.event.title}`} onClick={() => removeEvent(record.id)}>×</button></article>)}</div> : <div className="empty-state"><h3>No events yet</h3><button className="primary-button" onClick={() => setView('create')}>Add your first event →</button></div>}
        </section>}
        {view === 'create' && <form className="form-card create-event-form" onSubmit={createEvent}><div className="form-card-heading"><div><h3>Event details</h3><p>Start with a name and date. You can add the programme, rooms and attendee information after creating the event.</p></div></div><div className="form-grid"><label className="field wide"><span>Event name</span><input name="title" required autoFocus placeholder="e.g. TECH FORWARD" /></label><label className="field"><span>Event date</span><input name="date" type="date" required /></label></div><div className="create-actions"><button type="button" className="quiet-button" onClick={() => setView('list')}>Cancel</button><button className="primary-button">Create event <span>→</span></button></div></form>}
        {view === 'edit' && <div className="admin-edit-view"><div className="form-card"><div className="form-card-heading"><div><h3>{event.title}</h3><p>Update event details. Changes are saved in this browser.</p></div><button className="secondary-button" onClick={() => setView('list')}>← All events</button></div><div className="form-grid"><label className="field"><span>Event name</span><input value={event.title} onChange={(e) => updateActive({ ...event, title: e.target.value })} /></label><label className="field"><span>Event date</span><input type="date" value={event.date} onChange={(e) => updateActive({ ...event, date: e.target.value })} /></label><label className="field"><span>Attendees</span><input type="number" min="0" value={event.attendees} onChange={(e) => updateActive({ ...event, attendees: Number(e.target.value) })} /></label><label className="field"><span>International guests</span><input type="number" min="0" value={event.internationalGuests} onChange={(e) => updateActive({ ...event, internationalGuests: Number(e.target.value) })} /></label><label className="field wide"><span>Description (English)</span><textarea rows={4} value={event.description.en} onChange={(e) => updateActive({ ...event, description: { ...event.description, en: e.target.value } })} /></label><label className="field wide"><span>Organisers</span><input value={event.organizers} onChange={(e) => updateActive({ ...event, organizers: e.target.value })} /></label></div></div>
          <div className="form-card"><div className="form-card-heading"><div><h3>Programme</h3><p>Add sessions to make them visible in the attendee agenda.</p></div><button className="secondary-button" onClick={() => updateActive({ ...event, sessions: [...event.sessions, { id: `session-${Date.now()}`, title: { en: 'New session', sk: 'Nová sekcia', de: 'Neue Session' }, start: '09:00', end: '10:00', roomId: event.rooms[0]?.id || '', speaker: '', description: { en: '', sk: '', de: '' }, type: 'main' }] })}>＋ Add session</button></div>{event.sessions.map((session) => <div className="event-session-row" key={session.id}><b>{session.start}–{session.end}</b><input aria-label="Session title" value={session.title.en} onChange={(e) => updateActive({ ...event, sessions: event.sessions.map((item) => item.id === session.id ? { ...item, title: { ...item.title, en: e.target.value } } : item) })} /><button className="small-remove" aria-label="Remove session" onClick={() => updateActive({ ...event, sessions: event.sessions.filter((item) => item.id !== session.id) })}>×</button></div>)}</div></div>}
      </section>
    </main>}

    {accessOpen && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setAccessOpen(false) }}><form className="access-modal" onSubmit={enterAdmin}><div className="modal-icon">⚙</div><span className="eyebrow">EVENTKADT · DEMO</span><h2>Organiser access</h2><p>Enter the demo code to open the organiser workspace.</p><label>Demo access code<input autoFocus type="password" value={accessCode} onChange={(e) => setAccessCode(e.target.value)} placeholder="EventkaDT" /></label><div className="modal-actions"><button type="button" className="quiet-button" onClick={() => setAccessOpen(false)}>Cancel</button><button className="primary-button">Continue <span>→</span></button></div></form></div>}
    {toast && <div className="toast" role="status"><span className="toast-check">✓</span>{toast}</div>}
  </div>
}

export default App
