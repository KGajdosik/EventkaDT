import { useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import { CHANNEL_NAME, languageLabels, loadEvent, seedEvent, STORAGE_KEY, ui } from './data'
import type { EventData, Lang, Material, Room, Session } from './data'
import { makeQrMatrix } from './qr'

type Page = 'agenda' | 'explore' | 'materials'
type Phase = 'before' | 'live' | 'after'
type AdminTab = 'event' | 'agenda' | 'rooms' | 'content'

const icons: Record<string, string> = {
  agenda: '▦', explore: '⌖', materials: '▤', organiser: '⚙', location: '⌖',
  arrow: '↗', clock: '◷', users: '♧', bell: '◉', language: '文', pin: '⌖',
}

function formatDate(date: string, lang: Lang) {
  const value = new Date(`${date}T12:00:00`)
  return new Intl.DateTimeFormat(lang === 'sk' ? 'sk-SK' : lang === 'de' ? 'de-DE' : 'en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(value)
}

function localText(values: Record<Lang, string>, lang: Lang) {
  return values[lang] || values.en || ''
}

function Icon({ name }: { name: string }) { return <span aria-hidden="true" className="icon">{icons[name] || '•'}</span> }

function QrCode({ value }: { value: string }) {
  const matrix = useMemo(() => makeQrMatrix(value), [value])
  if (!matrix) return <div className="qr-fallback">Link is too long for this demo QR. Copy the link below.</div>
  const path = matrix.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x} ${y}h1v1h-1z`] : [])).join('')
  return <svg className="qr-image" role="img" aria-label="QR code linking to this event" viewBox={`-4 -4 ${matrix.length + 8} ${matrix.length + 8}`} shapeRendering="crispEdges"><rect x="-4" y="-4" width={matrix.length + 8} height={matrix.length + 8} fill="#fff"/><path d={path} fill="#24243b"/></svg>
}

function App() {
  const [event, setEvent] = useState<EventData>(() => loadEvent())
  const [lang, setLang] = useState<Lang>('en')
  const [page, setPage] = useState<Page>('agenda')
  const [phase, setPhase] = useState<Phase>('before')
  const [isAdmin, setIsAdmin] = useState(false)
  const [accessOpen, setAccessOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [accessCode, setAccessCode] = useState('')
  const [adminTab, setAdminTab] = useState<AdminTab>('event')
  const [notice, setNotice] = useState('')
  const [toast, setToast] = useState('')
  const [selectedSession, setSelectedSession] = useState<string | null>(null)
  const [selectedLanguage, setSelectedLanguage] = useState<Lang>('en')
  const [draft, setDraft] = useState<EventData>(() => loadEvent())
  const t = ui[lang]
  const currentAnnouncement = localText(event.announcement, lang)

  useEffect(() => {
    const sync = (next: EventData) => setEvent(next)
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try { sync(JSON.parse(e.newValue)) } catch { /* ignore invalid data */ }
      }
    }
    window.addEventListener('storage', onStorage)
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL_NAME) : null
    if (channel) channel.onmessage = (e) => { if (e.data?.type === 'event-update') sync(e.data.event as EventData) }
    return () => { window.removeEventListener('storage', onStorage); channel?.close() }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const onNavigate = (e: Event) => setPage((e as CustomEvent<Page>).detail)
    window.addEventListener('eventkadt:navigate', onNavigate)
    return () => window.removeEventListener('eventkadt:navigate', onNavigate)
  }, [])

  useEffect(() => {
    if (!event.languages.includes(lang)) setLang(event.languages[0] || 'en')
  }, [event.languages, lang])

  const rooms = useMemo(() => new Map(event.rooms.map((room) => [room.id, room])), [event.rooms])
  const nowMinutes = phase === 'live' ? 11 * 60 + 30 : phase === 'after' ? 13 * 60 + 5 : 8 * 60 + 30
  const happening = phase === 'live' ? event.sessions.filter((s) => timeToMinutes(s.start) <= nowMinutes && timeToMinutes(s.end) > nowMinutes) : []
  const upcoming = phase === 'before' ? event.sessions.slice(0, 2) : event.sessions.filter((s) => timeToMinutes(s.start) > nowMinutes).slice(0, 2)

  function publish(next: EventData, message = t.saved) {
    setEvent(next)
    setDraft(next)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      const channel = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL_NAME) : null
      channel?.postMessage({ type: 'event-update', event: next })
      channel?.close()
    } catch { /* visible state still updates */ }
    setToast(message)
  }

  function enterAdmin(e: ChangeEvent<HTMLFormElement>) {
    e.preventDefault()
    if (accessCode.trim().toUpperCase() === 'TECHFORWARD') {
      setIsAdmin(true)
      setDraft(event)
      setAccessOpen(false)
      setAccessCode('')
      setPage('agenda')
      setToast(t.adminNotice)
    } else setToast(lang === 'sk' ? 'Nesprávny ukážkový kód.' : lang === 'de' ? 'Demo-Code ist nicht korrekt.' : 'That demo code is not correct.')
  }

  function enterOrganiser() {
    if (isAdmin) { setIsAdmin(false); return }
    setAccessOpen(true)
  }

  function updateDraft(patch: Partial<EventData>) { setDraft((old) => ({ ...old, ...patch })) }
  function updateSession(id: string, patch: Partial<Session>) {
    setDraft((old) => ({ ...old, sessions: old.sessions.map((s) => s.id === id ? { ...s, ...patch } : s) }))
  }
  function updateSessionText(id: string, field: 'title' | 'description', language: Lang, value: string) {
    const session = draft.sessions.find((s) => s.id === id)
    if (!session) return
    updateSession(id, { [field]: { ...session[field], [language]: value } })
  }
  function updateRoom(id: string, patch: Partial<Room>) {
    setDraft((old) => ({ ...old, rooms: old.rooms.map((r) => r.id === id ? { ...r, ...patch } : r) }))
  }
  function changeDescription(language: Lang, value: string) {
    updateDraft({ description: { ...draft.description, [language]: value } })
  }
  function addSession() {
    const id = `session-${Date.now()}`
    setDraft((old) => ({ ...old, sessions: [...old.sessions, { id, title: { en: 'New session', sk: 'Nová sekcia', de: 'Neue Session' }, start: '13:00', end: '14:00', roomId: old.rooms[0]?.id || '', speaker: '', description: { en: '', sk: '', de: '' }, type: 'main' }] }))
    setSelectedSession(id)
  }
  function addRoom() {
    const id = `room-${Date.now()}`
    setDraft((old) => ({ ...old, rooms: [...old.rooms, { id, name: 'New room', building: '', floor: '', equipment: '', mapUrl: '', floorPlanImageUrl: '' }] }))
  }
  function addMaterial() {
    const material: Material = { id: `material-${Date.now()}`, title: 'New material', url: '', type: 'other' }
    updateDraft({ materials: [...draft.materials, material] })
  }
  function updateMaterial(id: string, patch: Partial<Material>) {
    updateDraft({ materials: draft.materials.map((m) => m.id === id ? { ...m, ...patch } : m) })
  }
  function removeMaterial(id: string) { updateDraft({ materials: draft.materials.filter((m) => m.id !== id) }) }
  function saveAnnouncement() {
    const announcement = { ...draft.announcement, [selectedLanguage]: notice.trim() }
    const next = { ...draft, announcement, announcementVersion: event.announcementVersion + 1 }
    publish(next)
    setNotice('')
  }
  function resetDemo() {
    if (!window.confirm(t.resetConfirm)) return
    publish(structuredClone(seedEvent), t.saved)
    setAdminTab('event')
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); setIsAdmin(false); setPage('agenda') }} aria-label="EventkaDT home">
          <span className="brand-mark">e</span><span className="brand-name">eventka<span>DT</span></span>
        </a>
        <div className="topbar-center"><span className="live-dot" />{t.demoData}<span className="topbar-divider">·</span>{t.preview}</div>
        <div className="topbar-actions">
          <button className="share-button" onClick={() => setShareOpen(true)} aria-label="Share event with QR code"><span className="qr-glyph">▦</span><span className="share-button-label">QR</span></button>
          <label className="language-select"><Icon name="language" /><span className="sr-only">{t.language}</span>
            <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t.language}>
              {event.languages.map((code) => <option key={code} value={code}>{code.toUpperCase()}</option>)}
            </select>
          </label>
          <button className={`organiser-button ${isAdmin ? 'active' : ''}`} onClick={enterOrganiser}><Icon name="organiser" />{isAdmin ? t.back : t.openOrganiser}</button>
        </div>
      </header>

      <div className="page-wrap">
        <div className="event-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-line" />{t.eventInfo}</div>
            <h1>{event.title}<span className="heading-period">.</span></h1>
            <div className="event-meta"><span><Icon name="clock" />{formatDate(event.date, lang)}</span><i />
              <span><Icon name="users" />{event.attendees} {t.attendees}</span><i />
              <span>{event.internationalGuests} {t.international}</span>
            </div>
          </div>
          <div className="phase-switch" aria-label={t.preview}>
            <span className="phase-caption">{t.preview}</span>
            {(['before', 'live', 'after'] as Phase[]).map((p) => <button key={p} className={phase === p ? 'selected' : ''} onClick={() => setPhase(p)}>{t[p]}</button>)}
          </div>
        </div>

        {!isAdmin ? <>
          {currentAnnouncement && <button className="announcement" onClick={() => setToast(t.latest)}><span className="announcement-icon"><Icon name="bell" /></span><span><b>{t.updated}</b><small>{currentAnnouncement}</small></span><span className="announcement-date">{t.latest}</span></button>}
          <section className={`hero hero-${phase}`}>
            <div className="hero-copy">
              <span className="hero-kicker">{phase === 'live' ? '12 MAY 2027 · EVENT DAY' : phase === 'after' ? 'TECH FORWARD · RECAP' : '12 MAY 2027 · SAVE THE DATE'}</span>
              <h2>{phase === 'before' ? t.beforeTitle : phase === 'live' ? t.liveTitle : t.afterTitle}</h2>
              <p>{phase === 'before' ? t.beforeText : phase === 'live' ? t.liveText : t.afterText}</p>
              <button className="hero-cta" onClick={() => setPage(phase === 'after' ? 'materials' : 'agenda')}>{phase === 'after' ? t.materials : t.agenda}<span>→</span></button>
            </div>
            <div className="hero-art" aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-core"><span>TF</span></div><div className="art-spark spark-one"/><div className="art-spark spark-two"/><div className="art-line line-one"/><div className="art-line line-two"/><span className="art-word">BEYOND<br/>THE AGENDA</span></div>
            <div className="hero-bottom"><span>TECH FORWARD</span><span>KOŠICE · 2027</span></div>
          </section>

          <nav className="section-tabs" aria-label="Event sections">
            {(['agenda', 'explore', 'materials'] as Page[]).map((item) => <button className={page === item ? 'active' : ''} key={item} onClick={() => setPage(item)}><Icon name={item} />{t[item]}{item === 'materials' && event.materials.length > 0 && <span className="tab-count">{event.materials.length}</span>}</button>)}
          </nav>
          {page === 'agenda' && <AgendaView event={event} lang={lang} t={t} rooms={rooms} phase={phase} nowMinutes={nowMinutes} happening={happening} upcoming={upcoming} selectedSession={selectedSession} onSelect={setSelectedSession} />}
          {page === 'explore' && <ExploreView event={event} lang={lang} t={t} />}
          {page === 'materials' && <MaterialsView event={event} t={t} phase={phase} />}
          <footer className="footer"><span>eventka<span>DT</span> · {event.title}</span><span>{t.storageNote}</span></footer>
        </> : <AdminView event={draft} lang={lang} t={t} tab={adminTab} setTab={setAdminTab} selectedLanguage={selectedLanguage} setSelectedLanguage={setSelectedLanguage} updateDraft={updateDraft} updateSession={updateSession} updateSessionText={updateSessionText} updateRoom={updateRoom} changeDescription={changeDescription} addSession={addSession} addRoom={addRoom} addMaterial={addMaterial} updateMaterial={updateMaterial} removeMaterial={removeMaterial} setNotice={setNotice} notice={notice} saveAnnouncement={saveAnnouncement} publish={() => publish(draft)} resetDemo={resetDemo} />}
        </>}
      </div>

      {accessOpen && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setAccessOpen(false) }}><form className="access-modal" onSubmit={enterAdmin}><div className="modal-icon"><Icon name="organiser" /></div><span className="eyebrow">EVENTKADT · DEMO</span><h2>{t.adminGate}</h2><p>{t.adminNotice}</p><label>{t.accessCode}<input autoFocus type="password" value={accessCode} onChange={(e) => setAccessCode(e.target.value)} placeholder="TECHFORWARD" /></label><div className="modal-actions"><button type="button" className="quiet-button" onClick={() => setAccessOpen(false)}>{t.cancel}</button><button className="primary-button">{t.enter}<span>→</span></button></div></form></div>}
      {shareOpen && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setShareOpen(false) }}><div className="share-modal"><button className="modal-close" onClick={() => setShareOpen(false)} aria-label="Close">×</button><span className="eyebrow">TECH FORWARD · 2027</span><h2>{lang === 'sk' ? 'Zdieľajte podujatie' : lang === 'de' ? 'Veranstaltung teilen' : 'Share the event'}</h2><p>{lang === 'sk' ? 'Naskenujte QR kód a otvorte program v mobile.' : lang === 'de' ? 'Scannen Sie den QR-Code, um das Programm auf dem Smartphone zu öffnen.' : 'Scan to open the event companion on a phone.'}</p><QrCode value={window.location.href}/><div className="share-url">{window.location.href}</div><button className="secondary-button copy-button" onClick={() => { void navigator.clipboard?.writeText(window.location.href); setToast(lang === 'sk' ? 'Odkaz skopírovaný.' : lang === 'de' ? 'Link kopiert.' : 'Event link copied.') }}>{lang === 'sk' ? 'Kopírovať odkaz' : lang === 'de' ? 'Link kopieren' : 'Copy event link'}</button></div></div>}
      {toast && <div className="toast" role="status"><span className="toast-check">✓</span>{toast}</div>}
    </div>
  )
}

function timeToMinutes(time: string) { const [h, m] = time.split(':').map(Number); return h * 60 + m }

function AgendaView({ event, lang, t, rooms, phase, nowMinutes, happening, upcoming, selectedSession, onSelect }: {
  event: EventData; lang: Lang; t: Record<string, string>; rooms: Map<string, Room>; phase: Phase; nowMinutes: number; happening: Session[]; upcoming: Session[]; selectedSession: string | null; onSelect: (id: string | null) => void
}) {
  const list = event.sessions
  return <main className="content-grid">
    <section className="main-column">
      <div className="section-title-row"><div><div className="eyebrow"><span className="eyebrow-line" />{phase === 'live' ? t.happening : phase === 'after' ? t.afterEvent : t.upNext}</div><h2>{phase === 'live' ? t.happening : phase === 'after' ? t.afterEvent : t.upNext}</h2></div><span className="date-pill">12 MAY <b>2027</b></span></div>
      {phase === 'live' && happening.length > 0 ? <div className="now-card"><div className="now-header"><span className="now-pulse"/>LIVE NOW <span>11:30</span></div><div className="parallel-grid">{happening.map((s) => <SessionCard key={s.id} session={s} room={rooms.get(s.roomId)} lang={lang} t={t} onClick={() => onSelect(selectedSession === s.id ? null : s.id)} selected={selectedSession === s.id} />)}</div>{happening.length > 1 && <p className="parallel-note">{t.chooseBreakout}</p>}</div> : phase === 'after' ? <div className="empty-state"><div className="empty-icon">✓</div><h3>{t.afterTitle}</h3><p>{t.afterText}</p></div> : <div className="upcoming-list">{upcoming.map((s) => <SessionCard key={s.id} session={s} room={rooms.get(s.roomId)} lang={lang} t={t} onClick={() => onSelect(selectedSession === s.id ? null : s.id)} selected={selectedSession === s.id} />)}</div>}
      <div className="section-title-row agenda-title"><div><div className="eyebrow"><span className="eyebrow-line" />TECH FORWARD</div><h2>{t.allSessions}</h2></div><span className="session-count">{list.length} SESSIONS</span></div>
      <div className="timeline">{list.map((s, i) => <div className="timeline-row" key={s.id}><div className="timeline-time"><b>{s.start}</b><span>{s.end}</span></div><div className={`timeline-marker marker-${s.type}`}>{i + 1 < list.length && <i/>}</div><div className="timeline-content"><SessionCard session={s} room={rooms.get(s.roomId)} lang={lang} t={t} onClick={() => onSelect(selectedSession === s.id ? null : s.id)} selected={selectedSession === s.id} compact /></div></div>)}</div>
    </section>
    <aside className="side-column">
      <div className="side-card event-description"><div className="card-icon violet">✳</div><div className="eyebrow">{t.eventInfo}</div><p>{localText(event.description, lang)}</p><div className="side-stat-row"><span><b>{event.attendees}</b>{t.attendees}</span><span><b>{event.internationalGuests}</b>{t.international}</span></div></div>
      <div className="side-card location-card"><div className="side-card-heading"><div><div className="eyebrow">{t.location}</div><h3>{event.rooms.length} {lang === 'sk' ? 'miestnosti' : lang === 'de' ? 'Räume' : 'locations'}</h3></div><button className="round-arrow" aria-label={t.explore} onClick={() => window.dispatchEvent(new CustomEvent('eventkadt:navigate', { detail: 'explore' }))}>↗</button></div><MiniMap rooms={event.rooms} /><p className="map-caption">{t.mapCaption}</p></div>
      <div className="side-card organiser-card"><div className="organiser-label"><span className="mini-avatar">TF</span><span><b>{event.organizers.split(' · ')[0]}</b><small>TECH FORWARD · ORGANISER</small></span></div><span className="contact-link">{lang === 'sk' ? 'Organizačný tím' : lang === 'de' ? 'Veranstaltungsteam' : 'Event team'} <span>↗</span></span></div>
    </aside>
  </main>
}

function SessionCard({ session, room, lang, t, onClick, selected, compact = false }: { session: Session; room?: Room; lang: Lang; t: Record<string, string>; onClick: () => void; selected: boolean; compact?: boolean }) {
  return <button className={`session-card ${compact ? 'compact' : ''} ${selected ? 'expanded' : ''}`} onClick={onClick}>
    <span className={`session-type type-${session.type}`}>{session.type === 'breakout' ? 'BREAKOUT' : session.type === 'main' ? 'MAIN STAGE' : session.type.toUpperCase()}</span>
    <span className="session-main"><b>{localText(session.title, lang)}</b><small><Icon name="pin" />{room?.name || t.room}</small>
      {selected && <span className="session-extra"><span><b>{t.speaker}:</b> {session.speaker || t.noSpeaker}</span><span>{localText(session.description, lang)}</span></span>}
    </span>
    <span className="session-time">{session.start}<small>— {session.end}</small></span><span className="session-chevron">{selected ? '−' : '+'}</span>
  </button>
}

function MiniMap({ rooms }: { rooms: Room[] }) {
  const buildings = [...new Set(rooms.map((r) => r.building.split(' · ')[0] || 'Other building'))]
  return <div className="mini-map"><div className="map-grid"/><div className="map-building-list">{buildings.slice(0, 2).map((building, i) => <div className={`map-building building-${i + 1}`} key={building}><span className="building-index">0{i + 1}</span><b>{building}</b><small>{rooms.filter((r) => r.building.startsWith(building)).map((r) => r.name).join(' · ')}</small></div>)}</div><span className="map-label">SCHEMATIC · NOT TO SCALE</span></div>
}

function ExploreView({ event, lang, t }: { event: EventData; lang: Lang; t: Record<string, string> }) {
  const buildings = [...new Set(event.rooms.map((r) => r.building.split(' · ')[0] || 'Other building'))]
  return <main className="explore-layout"><div className="explore-intro"><div className="eyebrow"><span className="eyebrow-line" />{t.location}</div><h2>{lang === 'sk' ? 'Nájdite svoju ďalšiu zastávku.' : lang === 'de' ? 'Finden Sie Ihren nächsten Ort.' : 'Find your next stop.'}</h2><p>{lang === 'sk' ? 'Podujatie prebieha vo viacerých budovách. Presné pôdorysy doplní organizačný tím.' : lang === 'de' ? 'Die Veranstaltung findet in mehreren Gebäuden statt. Genaue Grundrisse ergänzt das Organisationsteam.' : 'The event spans more than one building. The event team can add exact floor plans and map links.'}</p></div>
    <div className="location-grid">{buildings.map((building, i) => <article className="building-card" key={building}><div className={`building-art art-${i % 2}`}><span>0{i + 1}</span><div className="building-shape"><i/><i/><i/><i/></div><b>{building}</b></div><div className="building-rooms">{event.rooms.filter((r) => r.building.startsWith(building)).map((room) => <div className="room-line" key={room.id}><span className="room-dot"/><span><b>{room.name}</b><small>{room.floor}</small>{room.floorPlanImageUrl && <img className="floor-plan-preview" src={room.floorPlanImageUrl} alt={`${room.name} floor plan`}/>}</span>{room.mapUrl ? <a href={room.mapUrl} target="_blank" rel="noreferrer" aria-label={t.viewMap}>↗</a> : <span className="room-pending">{t.mapMissing}</span>}</div>)}</div></article>)}</div>
    <div className="map-disclaimer"><span>i</span>{t.mapCaption}</div>
  </main>
}

function MaterialsView({ event, t, phase }: { event: EventData; t: Record<string, string>; phase: Phase }) {
  return <main className="materials-layout"><div className="materials-intro"><div><div className="eyebrow"><span className="eyebrow-line" />{t.materials}</div><h2>{t.afterEvent}</h2><p>{phase === 'after' ? t.afterText : t.noMaterials}</p></div><div className="materials-art" aria-hidden="true"><span>01</span><span>02</span><span>03</span><i/></div></div>
    {event.materials.length ? <div className="materials-grid">{event.materials.map((m) => <a className="material-card" href={m.url || undefined} target={m.url ? '_blank' : undefined} rel="noreferrer" key={m.id}><span className="material-icon">{m.type === 'photo' ? '▧' : m.type === 'slides' ? '▤' : '↗'}</span><span><b>{m.title}</b><small>{m.url || t.noMaterials}</small></span><span className="material-arrow">↗</span></a>)}</div> : <div className="materials-empty"><div className="material-empty-icon">▤</div><h3>{t.noMaterials}</h3><p>{t.latest}</p></div>}
  </main>
}

function AdminView({ event, lang, t, tab, setTab, selectedLanguage, setSelectedLanguage, updateDraft, updateSession, updateSessionText, updateRoom, changeDescription, addSession, addRoom, addMaterial, updateMaterial, removeMaterial, setNotice, notice, saveAnnouncement, publish, resetDemo }: {
  event: EventData; lang: Lang; t: Record<string, string>; tab: AdminTab; setTab: (tab: AdminTab) => void; selectedLanguage: Lang; setSelectedLanguage: (lang: Lang) => void;
  updateDraft: (patch: Partial<EventData>) => void; updateSession: (id: string, patch: Partial<Session>) => void; updateSessionText: (id: string, field: 'title' | 'description', language: Lang, value: string) => void; updateRoom: (id: string, patch: Partial<Room>) => void; changeDescription: (language: Lang, value: string) => void;
  addSession: () => void; addRoom: () => void; addMaterial: () => void; updateMaterial: (id: string, patch: Partial<Material>) => void; removeMaterial: (id: string) => void; setNotice: (value: string) => void; notice: string; saveAnnouncement: () => void; publish: () => void; resetDemo: () => void;
}) {
  const tabs: AdminTab[] = ['event', 'agenda', 'rooms', 'content']
  const label: Record<AdminTab, string> = { event: t.eventSetup, agenda: t.agendaSetup, rooms: t.roomsSetup, content: t.contentSetup }
  return <main className="admin-layout">
    <aside className="admin-sidebar"><div className="admin-badge"><span className="admin-badge-icon">⚙</span><span><b>{lang === 'sk' ? 'Organizácia' : lang === 'de' ? 'Organisation' : 'Organiser'}</b><small>TECH FORWARD · 2027</small></span></div><nav>{tabs.map((item, i) => <button className={tab === item ? 'active' : ''} onClick={() => setTab(item)} key={item}><span className="admin-nav-num">0{i + 1}</span>{label[item]}<span className="nav-arrow">→</span></button>)}</nav><button className="reset-button" onClick={resetDemo}>{t.reset}</button></aside>
    <section className="admin-main"><div className="admin-head"><div><div className="eyebrow"><span className="eyebrow-line" />ORGANISER WORKSPACE</div><h2>{label[tab]}</h2><p>{t.adminNotice}</p></div><span className="draft-badge"><span/>DRAFT · LOCAL DEMO</span></div>
      <div className="admin-notice"><span>i</span><span>{t.storageNote} <b>Demo code: TECHFORWARD.</b> The code is visible in this prototype and is not production security.</span></div>
      {tab === 'event' && <div className="form-card"><div className="form-card-heading"><div><h3>{t.eventInfo}</h3><p>{t.languageHelp}</p></div><LanguageTabs lang={selectedLanguage} setLang={setSelectedLanguage} /></div><div className="form-grid"><Field label={t.eventName}><input value={event.title} onChange={(e) => updateDraft({ title: e.target.value })}/></Field><Field label={t.dateLabel}><input type="date" value={event.date} onChange={(e) => updateDraft({ date: e.target.value })}/></Field><Field label={t.attendees}><input type="number" value={event.attendees} onChange={(e) => updateDraft({ attendees: Number(e.target.value) })}/></Field><Field label={t.international}><input type="number" value={event.internationalGuests} onChange={(e) => updateDraft({ internationalGuests: Number(e.target.value) })}/></Field><Field label={t.eventDescription} wide><textarea rows={4} value={event.description[selectedLanguage]} onChange={(e) => changeDescription(selectedLanguage, e.target.value)}/></Field><Field label={lang === 'sk' ? 'Organizátori' : lang === 'de' ? 'Organisationsteam' : 'Organisers'} wide><input value={event.organizers} onChange={(e) => updateDraft({ organizers: e.target.value })}/></Field></div><div className="enabled-languages"><b>{t.enabledLanguages}</b><div>{(['sk', 'en', 'de'] as Lang[]).map((code) => <label key={code}><input type="checkbox" checked={event.languages.includes(code)} onChange={(e) => updateDraft({ languages: e.target.checked ? [...new Set([...event.languages, code])] : event.languages.filter((x) => x !== code) })}/>{languageLabels[code]}</label>)}</div></div></div>}
      {tab === 'agenda' && <div className="admin-list">{event.sessions.map((s) => <div className="form-card session-editor" key={s.id}><div className="form-card-heading"><div><span className={`session-type type-${s.type}`}>{s.type.toUpperCase()}</span><h3>{s.start} — {s.end}</h3></div><button className="small-remove" aria-label={t.remove} onClick={() => updateDraft({ sessions: event.sessions.filter((x) => x.id !== s.id) })}>×</button></div><LanguageTabs lang={selectedLanguage} setLang={setSelectedLanguage}/><div className="form-grid"><Field label={t.title} wide><input value={s.title[selectedLanguage]} onChange={(e) => updateSessionText(s.id, 'title', selectedLanguage, e.target.value)}/></Field><Field label={t.starts}><input type="time" value={s.start} onChange={(e) => updateSession(s.id, { start: e.target.value })}/></Field><Field label={t.ends}><input type="time" value={s.end} onChange={(e) => updateSession(s.id, { end: e.target.value })}/></Field><Field label={t.selectRoom}><select value={s.roomId} onChange={(e) => updateSession(s.id, { roomId: e.target.value })}>{event.rooms.map((r) => <option value={r.id} key={r.id}>{r.name}</option>)}</select></Field><Field label={t.speakerName}><input value={s.speaker} onChange={(e) => updateSession(s.id, { speaker: e.target.value })}/></Field><Field label={t.details} wide><textarea rows={2} value={s.description[selectedLanguage]} onChange={(e) => updateSessionText(s.id, 'description', selectedLanguage, e.target.value)}/></Field></div></div>)}<button className="add-button" onClick={addSession}>＋ {t.addSession}</button></div>}
      {tab === 'rooms' && <div className="admin-list">{event.rooms.map((r) => <div className="form-card" key={r.id}><div className="form-card-heading"><div><span className="eyebrow">ROOM</span><h3>{r.name}</h3></div><span className="private-badge">ADMIN ONLY</span></div><div className="form-grid"><Field label={t.roomName}><input value={r.name} onChange={(e) => updateRoom(r.id, { name: e.target.value })}/></Field><Field label={t.building}><input value={r.building} onChange={(e) => updateRoom(r.id, { building: e.target.value })}/></Field><Field label={t.floor}><input value={r.floor} onChange={(e) => updateRoom(r.id, { floor: e.target.value })}/></Field><Field label={t.equipment}><input value={r.equipment} onChange={(e) => updateRoom(r.id, { equipment: e.target.value })}/></Field><Field label={t.mapLink}><input value={r.mapUrl} placeholder="https://…" onChange={(e) => updateRoom(r.id, { mapUrl: e.target.value })}/></Field><Field label={t.mapImage}><input value={r.floorPlanImageUrl} placeholder="https://…" onChange={(e) => updateRoom(r.id, { floorPlanImageUrl: e.target.value })}/></Field></div></div>)}<button className="add-button" onClick={addRoom}>＋ {t.addRoom}</button></div>}
      {tab === 'content' && <div className="admin-list"><div className="form-card"><div className="form-card-heading"><div><h3>{t.materials}</h3><p>Links are shared with attendees on the materials page.</p></div></div>{event.materials.map((m) => <div className="material-editor" key={m.id}><input aria-label={t.title} value={m.title} onChange={(e) => updateMaterial(m.id, { title: e.target.value })}/><input aria-label={t.link} value={m.url} placeholder="https://…" onChange={(e) => updateMaterial(m.id, { url: e.target.value })}/><select value={m.type} onChange={(e) => updateMaterial(m.id, { type: e.target.value as Material['type'] })}><option value="guide">Guide</option><option value="slides">Slides</option><option value="photo">Photo</option><option value="other">Other</option></select><button className="small-remove" onClick={() => removeMaterial(m.id)}>×</button></div>)}<button className="add-button" onClick={addMaterial}>＋ {t.addMaterial}</button></div><div className="form-card"><div className="form-card-heading"><div><h3>{t.announcement}</h3><p>Connected attendee pages show this update immediately.</p></div><LanguageTabs lang={selectedLanguage} setLang={setSelectedLanguage}/></div><textarea rows={3} placeholder={t.announcePlaceholder} value={notice} onChange={(e) => setNotice(e.target.value)}/><div className="announcement-actions"><span>Version {event.announcementVersion + 1} · {languageLabels[selectedLanguage]}</span><button className="secondary-button" onClick={saveAnnouncement}>{t.save}</button></div></div></div>}
      <div className="admin-savebar"><span><span className="save-dot"/>{t.storageNote}</span><button className="primary-button" onClick={publish}>{t.save}<span>→</span></button></div>
    </section>
  </main>
}

function LanguageTabs({ lang, setLang }: { lang: Lang; setLang: (lang: Lang) => void }) {
  return <div className="language-tabs">{(['en', 'sk', 'de'] as Lang[]).map((code) => <button type="button" key={code} className={lang === code ? 'active' : ''} onClick={() => setLang(code)}>{code.toUpperCase()}</button>)}</div>
}

function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={`field ${wide ? 'wide' : ''}`}><span>{label}</span>{children}</label>
}

export default App
