import { Fragment, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { attendanceModeOf, datesOf, floorPlanSource, formatEventDate, httpsUrl, languageLabels, seedEvent, STORAGE_KEY, todayKey, ui, validCalendarDate, validRegistrationField, webUrl } from './data'
import type { EventData, Lang } from './data'
import EventConfiguration from './EventConfiguration'
import EventCalendar from './EventCalendar'
import EventShare from './EventShare'
import MaterialDownload from './MaterialDownload'
import { saveLocalMaterialFiles } from './materialFiles'
import EventRegistration, { EventRegistrations } from './EventRegistration'
import { FeedbackInvitation, FeedbackRequests } from './EventFeedback'
import PdfFloorPlan from './PdfFloorPlan'
import FloorPlanZoom from './FloorPlanZoom'
import NoPhoto from './NoPhoto'
import AttendeeAssistant from './AttendeeAssistant'
import AgendaView, { eventInitials } from './AgendaView'
import type { Phase } from './AgendaView'
import { checkLocalBookingDates, listSharedEvents, localDemoCode, sharedEvents, writeSharedEvent } from './eventBackend'
import type { EventRecord } from './eventBackend'
import './organiser.css'

type WorkspaceView = 'list' | 'create' | 'edit'
const EVENTS_KEY = 'eventkadt-events-v1'
const APPEARANCE_KEY = 'eventkadt-appearance'

function readAppearance() {
  try {
    return localStorage.getItem(APPEARANCE_KEY) === 'classic' ? 'classic' : 'modern'
  } catch (error) {
    console.warn('Could not read the appearance preference.', error)
    return 'modern'
  }
}

function readEventId() {
  return new URLSearchParams(window.location.search).get('event')
}

function eventPageUrl(id: string | null) {
  const url = new URL(window.location.pathname, window.location.origin)
  if (id) url.searchParams.set('event', id)
  return url.href
}

function linkedPhase(): Phase {
  return new URLSearchParams(window.location.search).get('view') === 'feedback' ? 'after' : 'before'
}

function readFeedbackToken() {
  return new URLSearchParams(window.location.hash.slice(1)).get('feedback')
}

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
  } catch (error) {
    console.error('Could not load events from browser storage.', error)
    return [{ id: 'event-default', event: copyEvent(seedEvent) }]
  }
}

function eventDateLabel(event: EventData, lang: Lang = 'en') {
  return datesOf(event).filter(item => item.date).map(item => formatEventDate(item.date, lang)).join(' · ') || formatEventDate('', lang)
}

function organiserEventGroups(records: EventRecord[]) {
  const today = todayKey()
  const upcoming: { record: EventRecord; sortDate: string }[] = []
  const past: typeof upcoming = []
  const undated: typeof upcoming = []
  for (const record of records) {
    const dates = datesOf(record.event).map(item => item.date).filter(validCalendarDate).sort()
    const next = dates.find(date => date >= today)
    const last = dates[dates.length - 1]
    if (next) upcoming.push({ record, sortDate: next })
    else if (last) past.push({ record, sortDate: last })
    else undated.push({ record, sortDate: '' })
  }
  const byDate = (a: typeof upcoming[number], b: typeof upcoming[number]) => a.sortDate.localeCompare(b.sortDate)
  return [
    { title: 'Upcoming events', entries: upcoming.sort(byDate).concat(undated), empty: 'No upcoming events.' },
    { title: 'Past events', entries: past.sort(byDate), empty: 'No past events.' },
  ]
}

function App() {
  const [appearance, setAppearance] = useState(readAppearance)
  const modern = appearance === 'modern'
  const [publicRecords, setPublicRecords] = useState<EventRecord[]>(() => sharedEvents ? [] : loadRecords())
  const [organiserRecords, setOrganiserRecords] = useState<EventRecord[]>([])
  const [acceptedCode, setAcceptedCode] = useState<string | null>(null)
  const isAdmin = acceptedCode !== null
  const records = sharedEvents && isAdmin ? organiserRecords : publicRecords
  const [pending, setPending] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(sharedEvents)
  const refreshId = useRef(0)
  const liveQaDialog = useRef<HTMLDialogElement>(null)
  const [attendeeId, setAttendeeId] = useState(readEventId)
  const [feedbackToken, setFeedbackToken] = useState(readFeedbackToken)
  const [calendarMonth, setCalendarMonth] = useState<string | null>(null)
  const [registrationOpen, setRegistrationOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [section, setSection] = useState<'agenda' | 'explore' | 'materials'>('agenda')
  const attendeeEvent = publicRecords.find((record) => record.id === attendeeId)
  const editingEvent = records.find((record) => record.id === editingId)
  const active = (isAdmin ? editingEvent : attendeeEvent) ?? records[0]
  const event = active?.event ?? seedEvent
  const eventiloUrl = httpsUrl(event.eventiloUrl)
  const liveQaUrl = httpsUrl(event.liveQaUrl)
  const hasRegistrationForm = event.registrationFields?.some(validRegistrationField)
  const mode = attendanceModeOf(event)
  const activeSection = mode === 'online' && section === 'explore' ? 'agenda' : section
  const [preferredLanguage, setLang] = useState<Lang>('en')
  const [assistantLanguage, setAssistantLanguage] = useState<Lang | null>(null)
  const languages = attendeeEvent?.event.languages ?? seedEvent.languages
  const lang = languages.includes(preferredLanguage) ? preferredLanguage : languages[0] ?? 'en'
  const [phase, setPhase] = useState<Phase>(linkedPhase)
  const [accessOpen, setAccessOpen] = useState(false)
  const [accessCode, setAccessCode] = useState('')
  const [view, setView] = useState<WorkspaceView>('list')
  const [toast, setToast] = useState('')
  const t = ui[lang]
  const listLabel = { en: 'Events', sk: 'Podujatia', de: 'Veranstaltungen' }[lang]

  async function refreshEvents() {
    const requestId = ++refreshId.current
    try {
      const next = await listSharedEvents()
      if (requestId !== refreshId.current) return
      setPublicRecords(next)
      setLoadError('')
    } catch (error) {
      if (requestId !== refreshId.current) return
      console.error('Could not load shared events.', error)
      setLoadError(error instanceof Error ? error.message : 'Could not load shared events.')
    } finally {
      if (requestId === refreshId.current) setLoading(false)
    }
  }

  useEffect(() => {
    if (sharedEvents) {
      void refreshEvents()
      const interval = window.setInterval(() => { void refreshEvents() }, 30000)
      return () => { ++refreshId.current; window.clearInterval(interval) }
    }
    const sync = (e: StorageEvent) => {
      if (e.key === EVENTS_KEY || e.key === null) setPublicRecords(loadRecords())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  function saveRecords(next: EventRecord[]) {
    try {
      localStorage.setItem(EVENTS_KEY, JSON.stringify(next))
    } catch (error) {
      console.error('Could not save events to browser storage.', error)
      setToast('Could not save changes in this browser.')
      return false
    }
    setPublicRecords(next)
    return true
  }

  async function changeRecord(record: EventRecord, operation: 'create' | 'update' | 'delete', files?: ReadonlyMap<string, File>) {
    function applyChange(current: EventRecord[], saved: EventRecord) {
      if (operation === 'create') return [...current, saved]
      if (operation === 'delete') return current.filter((item) => item.id !== saved.id)
      return current.map((item) => item.id === saved.id ? saved : item)
    }
    if (!acceptedCode || pending) return false
    if (!sharedEvents) {
      const previousFiles = records.find(item => item.id === record.id)?.event.materials ?? []
      const removedIds = previousFiles.flatMap(material => material.file &&
        (operation === 'delete' || !record.event.materials.some(item => item.file?.id === material.file?.id)) ? [material.file.id] : [])
      if (files?.size) {
        setPending(true)
        try {
          await saveLocalMaterialFiles(files)
        } catch (error) {
          console.error('Could not save material files in this browser.', error)
          setToast('Could not save material files in this browser.')
          return false
        } finally { setPending(false) }
      }
      const saved = saveRecords(applyChange(records, record))
      const cleanup = saved ? removedIds : [...(files?.keys() ?? [])]
      if (cleanup.length) void saveLocalMaterialFiles(new Map(), cleanup).catch(error => {
        console.error('Could not remove material files from browser storage.', error)
        setToast('Could not remove unused material files from browser storage.')
      })
      return saved
    }
    setPending(true)
    try {
      const saved = await writeSharedEvent(acceptedCode, record, operation, files)
      setOrganiserRecords((current) => applyChange(current, saved ?? record))
      await refreshEvents()
      return true
    } catch (error) {
      console.error('Could not save shared event.', error)
      setToast(error instanceof Error ? error.message : 'Could not save the event.')
      return false
    } finally {
      setPending(false)
    }
  }

  async function updateActive(next: EventData, files?: ReadonlyMap<string, File>) {
    if (!editingEvent) return false
    if (!sharedEvents) {
      try {
        checkLocalBookingDates(editingEvent.id, editingEvent.event, next)
      } catch (error) {
        console.error('Could not update local event dates.', error)
        setToast(error instanceof Error ? error.message : 'Could not save event dates.')
        return false
      }
    }
    const saved = await changeRecord({ ...editingEvent, event: next }, 'update', files)
    if (saved && sharedEvents) setToast('Event saved.')
    return saved
  }

  function showEvent(id: string | null, nextPhase: Phase = 'before') {
    setAttendeeId(id)
    setRegistrationOpen(false)
    setPhase(nextPhase)
    setSection('agenda')
  }

  function openEvent(id: string | null) {
    if (readEventId() !== id || feedbackToken !== null) window.history.pushState(null, '', eventPageUrl(id))
    setFeedbackToken(null)
    showEvent(id)
  }

  function closeFeedbackInvitation() {
    const url = new URL(window.location.href)
    url.searchParams.set('view', 'feedback')
    url.hash = ''
    window.history.replaceState(null, '', url.href)
    setFeedbackToken(null)
    setPhase('after')
    setSection('agenda')
  }

  useEffect(() => {
    const sync = () => {
      setFeedbackToken(readFeedbackToken())
      showEvent(readEventId(), linkedPhase())
    }
    window.addEventListener('popstate', sync)
    window.addEventListener('hashchange', sync)
    return () => {
      window.removeEventListener('popstate', sync)
      window.removeEventListener('hashchange', sync)
    }
  }, [])

  async function enterAdmin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending) return
    const code = accessCode.trim()
    setPending(true)
    try {
      if (sharedEvents) setOrganiserRecords(await listSharedEvents(code))
      else if (code !== localDemoCode) throw new Error('That demo code is not correct.')
      setAcceptedCode(code)
      setAccessOpen(false)
      setAccessCode('')
      setView('list')
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Could not open the organiser workspace.')
    } finally {
      setPending(false)
    }
  }

  function leaveAdmin() {
    setAcceptedCode(null)
    setOrganiserRecords([])
    setEditingId(null)
  }

  async function createEvent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const title = String(form.get('title') || '').trim()
    const date = String(form.get('date') || '')
    if (!title || !date) { setToast('Enter an event name and date.'); return }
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
    const record = { id: `event-${crypto.randomUUID()}`, event: newEvent }
    if (!await changeRecord(record, 'create')) return
    setEditingId(record.id)
    setView('edit')
    setToast('Event created. Add its details in Event setup.')
  }

  async function removeEvent(id: string) {
    if (!sharedEvents && records.length < 2) { setToast('Keep at least one event in your workspace.'); return }
    const record = records.find((item) => item.id === id)
    if (!record || pending || !window.confirm(sharedEvents ? 'Delete this event for everyone?' : 'Delete this event from this browser?')) return
    if (!await changeRecord(record, 'delete')) return
    if (editingId === id) setEditingId(null)
    if (attendeeId === id) openEvent(null)
    setView('list')
  }

  function toggleAppearance() {
    const next = appearance === 'modern' ? 'classic' : 'modern'
    setAppearance(next)
    try {
      localStorage.setItem(APPEARANCE_KEY, next)
    } catch (error) {
      console.warn('Could not save the appearance preference.', error)
    }
  }

  return <div className="app-shell" data-appearance={appearance}>
    <header className="topbar">
      <a className="brand" href={eventPageUrl(null)} onClick={(e) => { e.preventDefault(); if (!pending) { leaveAdmin(); openEvent(null) } }} aria-label="EventkaDT home"><span className="brand-mark">e</span><span className="brand-name">eventka<span>DT</span></span></a>
      <div className="topbar-center"><span className="live-dot" />{isAdmin ? 'Organiser workspace' : t.demoData}<span className="topbar-divider">·</span>{isAdmin ? event.title : t.preview}</div>
      <div className="topbar-actions">
        <button type="button" className="appearance-toggle" onClick={toggleAppearance}>{appearance === 'modern' ? t.classicLook : t.modernLook}</button>
        {!isAdmin && <label className="language-select"><span className="sr-only">{t.language}</span><select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t.language}>{languages.map((code) => <option key={code} value={code}>{languageLabels[code]}</option>)}</select></label>}
        <button className="organiser-button" disabled={pending} onClick={() => isAdmin ? leaveAdmin() : setAccessOpen(true)}>{isAdmin ? 'Back to attendee view' : t.openOrganiser}</button>
      </div>
    </header>

    {!isAdmin && !attendeeEvent ? <main className="page-wrap attendee-home">
      {modern ? <div className="discovery-banner">
        <div><p className="discovery-label">{listLabel}</p><h1>{t.discoverEvents}</h1><p>{t.discoverEventsIntro}</p></div>
        <span className="discovery-art" aria-hidden="true">e<span>DT</span></span>
      </div> : <div className="event-heading"><h1>{listLabel}<span className="heading-period">.</span></h1></div>}
      {loading && <p role="status">Loading events…</p>}
      {loadError && <p role="alert">{loadError} <button className="quiet-button" onClick={() => void refreshEvents()}>Retry</button></p>}
      {attendeeId !== null && !loading && !loadError && <p role="status">{t.shareEventUnavailable}</p>}
      {(records.length > 0 || (!loading && !loadError)) && <EventCalendar records={records} lang={lang} month={calendarMonth} onMonth={setCalendarMonth} onOpen={openEvent} modern={modern} />}
    </main> : !isAdmin ? <main className="page-wrap attendee-home">
      {feedbackToken !== null && attendeeEvent ? <FeedbackInvitation key={`${attendeeEvent.id}:${feedbackToken}`} eventId={attendeeEvent.id}
        title={event.title} token={feedbackToken} lang={lang} onBack={closeFeedbackInvitation}
        onPosted={() => { closeFeedbackInvitation(); setToast(t.feedbackPosted) }} />
        : registrationOpen && attendeeEvent ? <EventRegistration key={attendeeEvent.id} eventId={attendeeEvent.id} event={event} lang={lang} onBack={() => setRegistrationOpen(false)} /> : <>
      <div className="event-overview">
      <button className="quiet-button attendee-back" onClick={() => openEvent(null)}>← {listLabel}</button>
      {modern && <div className="event-poster" aria-hidden="true"><span>EVENTKADT / {event.date.slice(0, 4)}</span><strong>{eventInitials(event.title)}</strong><span>{event.title}</span></div>}
      <div className="event-heading"><div><div className="eyebrow"><span className="eyebrow-line" />{t.eventInfo}</div><h1>{event.title}<span className="heading-period">.</span></h1><div className="event-meta"><span>{eventDateLabel(event, lang)}</span><i /><span>{event.attendees} {t.attendees}</span><i /><span>{event.internationalGuests} {t.international}</span>{mode !== 'onsite' && <><i /><span>{t[mode]}</span></>}</div></div>
        <div className="event-heading-actions">
          {attendeeEvent && <EventShare key={attendeeEvent.id} eventId={attendeeEvent.id} title={event.title} url={eventPageUrl(attendeeEvent.id)} lang={lang} shared={sharedEvents} />}
          <div className="phase-switch" aria-label={t.preview}><span className="phase-caption">{t.preview}</span>{(['before', 'live', 'after'] as Phase[]).map((value) => <button key={value} className={phase === value ? 'selected' : ''} onClick={() => {
            setPhase(value)
            if (value === 'after') setSection('agenda')
          }}>{t[value]}</button>)}</div>
        </div>
      </div>
      <section className={`hero hero-${phase}`}>
        <div className="hero-copy">
          <span className="hero-kicker">{eventDateLabel(event, lang).toUpperCase()} · {t[phase]}</span>
          <h2>{phase === 'live' ? t.liveTitle.replace('{event}', () => event.title) : phase === 'after' ? t.afterTitle : t.beforeTitle}</h2>
          <p>{phase === 'live' ? (mode === 'online' ? t.liveOnlineText : t.liveText) : phase === 'after' ? t.afterText : (mode === 'online' ? t.beforeOnlineText : t.beforeText)}</p>
          {phase === 'before' ? (hasRegistrationForm || eventiloUrl) && <div className="hero-registration-actions">
            {hasRegistrationForm && <button className="hero-cta" onClick={() => setRegistrationOpen(true)}>{t.register}<span aria-hidden="true">→</span></button>}
            {eventiloUrl && <a className="hero-cta" href={eventiloUrl}>{t.registerViaEventilo}<span aria-hidden="true">→</span></a>}
          </div> : phase === 'live' ? (liveQaUrl
            ? <a className="hero-cta" href={liveQaUrl}>{t.liveQa}<span aria-hidden="true">→</span></a>
            : <button type="button" className="hero-cta" aria-haspopup="dialog" onClick={() => liveQaDialog.current?.showModal()}>{t.liveQa}<span aria-hidden="true">→</span></button>
          ) : <button className="hero-cta" onClick={() => setSection('materials')}>
            {t.materials}<span aria-hidden="true">→</span>
          </button>}
        </div>
        <div className="hero-art" aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-core"><span>{eventInitials(event.title)}</span></div><div className="art-spark spark-one"/><div className="art-spark spark-two"/><div className="art-line line-one"/><div className="art-line line-two"/><span className="art-word">BEYOND<br/>THE AGENDA</span></div>
        <div className="hero-bottom"><span>{event.title}</span><span>{event.date.slice(0, 4)}</span></div>
      </section>
      {phase === 'live' && !liveQaUrl && <dialog key={attendeeId} ref={liveQaDialog} className="share-modal event-share-modal live-qa-dialog" aria-labelledby="live-qa-dialog-title">
        <button type="button" className="modal-close" aria-label={t.closeLiveQa} onClick={() => liveQaDialog.current?.close()}>×</button>
        <h2 id="live-qa-dialog-title">{t.noLiveQa}</h2>
      </dialog>}
      </div>
      {(event.announcement[lang] || event.announcement.en) && <div className="admin-notice"><b>{t.updated}</b><span>{event.announcement[lang] || event.announcement.en}</span></div>}
      <nav className="section-tabs" aria-label={t.eventInfo}>{(['agenda', 'explore', 'materials'] as const).map((item, index) => item === 'explore' && mode === 'online' ? null : <button key={item} className={activeSection === item ? 'active' : ''} aria-pressed={activeSection === item} onClick={() => setSection(item)}><span className="icon" aria-hidden="true">{['▦', '⌖', '▤'][index]}</span>{item === 'agenda' && phase === 'after' ? t.feedback : t[item]}</button>)}</nav>
      {activeSection === 'agenda' && attendeeEvent && <AgendaView key={attendeeEvent.id} eventId={attendeeEvent.id} event={attendeeEvent.event} lang={lang} phase={phase} onExplore={() => setSection('explore')} modern={modern} />}
      {activeSection === 'explore' && <section className="event-record-list event-resources"><h2>{t.location}</h2>{event.rooms.length ? event.rooms.map((room) => {
        const plan = floorPlanSource(room.floorPlanImageUrl)
        const preview = plan?.type === 'pdf'
          ? <PdfFloorPlan source={plan.source} alt={`${room.name} — ${t.floorPlanFirstPage}`} loading={t.floorPlanLoading} unavailable={t.floorPlanUnavailable} />
          : plan && <img className="event-floor-plan" src={plan.source} alt={`${room.name} — ${t.location}`} />
        return <article className="side-card" key={room.id}>
          <h3>{room.name}</h3><p>{[room.building, room.floor].filter(Boolean).join(' · ')}</p>
          {webUrl(room.mapUrl) && <a href={webUrl(room.mapUrl)}>{t.viewMap}</a>}
          {modern && plan ? <FloorPlanZoom plan={plan} roomName={room.name} lang={lang}>{preview}</FloorPlanZoom> : preview}
          {plan?.type === 'pdf' && <p><a href={plan.source} download="floor-plan.pdf">{t.downloadFloorPlan}</a></p>}
        </article>
      }) : <p>{t.mapMissing}</p>}</section>}
      {activeSection === 'materials' && attendeeEvent && <section className="event-record-list event-resources"><h2>{t.materials}</h2>{event.materials.length ? event.materials.map(material => {
        const link = webUrl(material.url)
        return <article className="side-card" key={material.id}>
          {link ? <a href={link}>{material.title}</a> : <span>{material.title}</span>}
          {material.file && <MaterialDownload key={material.file.id} eventId={attendeeEvent.id} file={material.file} label={t.materialDownload} failure={t.materialDownloadError} />}
        </article>
      }) : <p>{t.noMaterials}</p>}</section>}
      </>}
      <footer className="footer"><span>eventka<span>DT</span> · {event.title}</span><span>{sharedEvents ? 'Events are shared across devices.' : t.storageNote}</span></footer>
    </main> : <main className={`organiser-layout ${modern ? 'page-wrap' : 'admin-layout'}`}>
      <aside className="admin-sidebar"><div className="admin-badge"><span className="admin-badge-icon">⚙</span><span><b>Organiser</b><small>EVENTKADT · {sharedEvents ? 'SHARED WORKSPACE' : 'LOCAL WORKSPACE'}</small></span></div><nav>
        <button className={view === 'list' ? 'active' : ''} disabled={pending} onClick={() => setView('list')}><span className="admin-nav-num">01</span>List of Events<span className="nav-arrow">→</span></button>
        <button className={view === 'create' ? 'active' : ''} disabled={pending} onClick={() => setView('create')}><span className="admin-nav-num">02</span>Add new Event<span className="nav-arrow">→</span></button>
        <button className={view === 'edit' ? 'active' : ''} disabled={pending || !editingEvent} onClick={() => setView('edit')}><span className="admin-nav-num">03</span>Event setup<span className="nav-arrow">→</span></button>
      </nav><button className="reset-button" disabled={pending} onClick={leaveAdmin}>Back to attendee view</button></aside>
      <section className="admin-main"><div className="admin-head"><div><div className="eyebrow"><span className="eyebrow-line" />ORGANISER WORKSPACE</div><h2>{view === 'list' ? 'List of Events' : view === 'create' ? 'Add new Event' : 'Event setup'}</h2><p>{sharedEvents ? 'Manage events shared with attendees.' : 'Manage your event information in this browser.'}</p></div><span className="draft-badge"><span/>{sharedEvents ? 'SHARED DEMO' : 'LOCAL DEMO'}</span></div>
        <div className="admin-notice"><span>i</span><span>{sharedEvents ? 'Events are stored in the shared backend. Anyone with the demo code can manage all events. Do not enter sensitive information.' : `Events are stored in this browser only. Demo access code: ${localDemoCode}. This code is not production security.`}</span></div>
        {modern && view === 'list' && <dl className="workspace-stats">
          <div><dt>Events</dt><dd>{records.length}</dd></div>
          <div><dt>Scheduled dates</dt><dd>{records.reduce((total, record) => total + datesOf(record.event).filter(item => validCalendarDate(item.date)).length, 0)}</dd></div>
          <div><dt>Sessions</dt><dd>{records.reduce((total, record) => total + record.event.sessions.length, 0)}</dd></div>
        </dl>}
        {modern && view === 'edit' && editingEvent && <nav className="workspace-sections" aria-label="Event setup sections">
          {[
            ['setup-details', 'Details'], ['setup-dates', 'Dates'], ['setup-registration', 'Registration form'],
            ['setup-agenda', 'Agenda'], ...(mode === 'online' ? [] : [['setup-rooms', 'Rooms']]),
            ['setup-materials', 'Materials'], ['setup-bookings', 'Registrations'], ['setup-feedback', 'Feedback requests'],
          ].map(([id, label]) => <a key={id} href={`#${id}`} onClick={event => {
            event.preventDefault()
            const section = document.getElementById(id)
            section?.focus({ preventScroll: true })
            section?.scrollIntoView({ block: 'start' })
          }}>{label}</a>)}
        </nav>}
        {view === 'list' && <section className="event-list-view"><div className="event-list-heading"><div><h3>Your events</h3><p>{records.length} {records.length === 1 ? 'event' : 'events'} in this workspace</p></div><button className="primary-button" disabled={pending} onClick={() => setView('create')}>＋ Add new Event</button></div>
          {organiserEventGroups(records).map(({ title, entries, empty }) => <section className="organiser-event-group" key={title}>
            <h4>{title}</h4>
            {entries.length ? <div className="event-record-list">{entries.map(({ record, sortDate }) => <article className={`event-record ${record.id === editingId ? 'current' : ''}`} key={record.id}><button className="event-record-main" disabled={pending} onClick={() => { setEditingId(record.id); setView('edit') }}><span className="event-record-icon">✳</span><span className="event-record-copy"><b>{record.event.title || 'Untitled event'}</b><small>{formatEventDate(sortDate)} · {record.event.sessions.length} sessions · {record.event.rooms.length} rooms</small></span><span className="event-record-open">Open →</span></button><button className="small-remove" disabled={pending} aria-label={`Delete ${record.event.title}`} onClick={() => removeEvent(record.id)}>×</button></article>)}</div> : <p>{empty}</p>}
          </section>)}
        </section>}
        {view === 'create' && <form className="form-card create-event-form" onSubmit={createEvent}><div className="form-card-heading"><div><h3>Event details</h3><p>Start with a name and date. You can add the programme, rooms and attendee information after creating the event.</p></div></div><div className="form-grid"><label className="field wide"><span>Event name</span><input name="title" required maxLength={200} disabled={pending} autoFocus placeholder="e.g. TECH FORWARD" /></label><label className="field"><span>Event date</span><input name="date" type="date" required disabled={pending} /></label></div><div className="create-actions"><button type="button" className="quiet-button" disabled={pending} onClick={() => setView('list')}>Cancel</button><button className="primary-button" disabled={pending}>Create event <span>→</span></button></div></form>}
        {view === 'edit' && (editingEvent
          ? <Fragment key={editingEvent.id}>
            <EventConfiguration event={editingEvent.event} onChange={updateActive} onBack={() => setView('list')} shared={sharedEvents} pending={pending} />
            {acceptedCode !== null && <div id="setup-bookings" className="workspace-section" tabIndex={modern ? -1 : undefined}><EventRegistrations eventId={editingEvent.id} organiserCode={acceptedCode} shared={sharedEvents} /></div>}
            {acceptedCode !== null && <div id="setup-feedback" className="workspace-section" tabIndex={modern ? -1 : undefined}><FeedbackRequests key={editingEvent.id} eventId={editingEvent.id} organiserCode={acceptedCode} /></div>}
          </Fragment>
          : <p role="status">This event is no longer available. Open another event from the list.</p>)}
      </section>
    </main>}

    <div className="attendee-tools">
      <NoPhoto />
      {!isAdmin && <AttendeeAssistant key={attendeeId} event={attendeeEvent?.event} lang={assistantLanguage ?? lang} contentLang={lang} onLanguageChange={setAssistantLanguage} />}
    </div>
    {accessOpen && <div className="modal-backdrop" onMouseDown={(e) => { if (!pending && e.target === e.currentTarget) { setAccessCode(''); setAccessOpen(false) } }}><form className="access-modal" onSubmit={enterAdmin}><div className="modal-icon">⚙</div><span className="eyebrow">EVENTKADT · DEMO</span><h2>Organiser access</h2><p>Enter the demo code to open the organiser workspace.</p><label>Demo access code<input autoFocus required maxLength={256} disabled={pending} type="password" value={accessCode} onChange={(e) => setAccessCode(e.target.value)} placeholder={localDemoCode} /></label><div className="modal-actions"><button type="button" className="quiet-button" disabled={pending} onClick={() => { setAccessCode(''); setAccessOpen(false) }}>Cancel</button><button className="primary-button" disabled={pending}>Continue <span>→</span></button></div></form></div>}
    {toast && <div className="toast" role="status"><span className="toast-check">✓</span>{toast}</div>}
  </div>
}

export default App
