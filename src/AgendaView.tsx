import { useId, useRef, useState } from 'react'
import { attendanceModeOf, datesOf, floorPlanSource, httpsUrl, organiserEmail, organisersOf, speakerPhotoSource, ui } from './data'
import type { EventData, Lang, Room, Session } from './data'
import PdfFloorPlan from './PdfFloorPlan'
import FloorPlanZoom from './FloorPlanZoom'
import EventFeedback from './EventFeedback'

export type Phase = 'before' | 'live' | 'after'

export function eventInitials(title: string) {
  return title.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0)).join('').toUpperCase() || 'E'
}

function speakerProfile(session: Session) {
  const name = session.speaker.trim()
  if (!name) return undefined
  const bio = typeof session.speakerBio === 'string' ? session.speakerBio.trim() : ''
  const link = typeof session.speakerUrl === 'string' ? httpsUrl(session.speakerUrl) : undefined
  const photo = speakerPhotoSource(session.speakerPhoto)
  return { name, bio, link, photo }
}

function SessionCard({ session, room, mode, lang, expanded, onClick, onSpeaker, compact = false }: {
  session: Session
  room?: Room
  mode: ReturnType<typeof attendanceModeOf>
  lang: Lang
  expanded: boolean
  onClick: () => void
  onSpeaker: (profile: NonNullable<ReturnType<typeof speakerProfile>>) => void
  compact?: boolean
}) {
  const t = ui[lang]
  const titleId = useId()
  const profile = expanded ? speakerProfile(session) : undefined
  const title = session.title[lang] || session.title.en
  const join = mode !== 'onsite' ? httpsUrl(session.joinUrl) : undefined
  const card = <div className={`session-card ${compact ? 'compact' : ''} ${expanded ? 'expanded' : ''}`}>
    <button type="button" className="session-toggle" aria-labelledby={titleId} aria-expanded={expanded} onClick={onClick} />
    <span className={`session-type type-${session.type}`}>{session.type === 'main' ? 'MAIN STAGE' : session.type.toUpperCase()}</span>
    <span className="session-main"><b id={titleId}>{title}</b>{mode !== 'online' && <small><span className="icon" aria-hidden="true">⌖</span>{room?.name || t.room}</small>}
      {expanded && <span className="session-extra">
        {profile && <span><b>{t.speaker}:</b> <button type="button" className="speaker-name" aria-haspopup="dialog" onClick={() => onSpeaker(profile)}>{profile.name}</button></span>}
        <span>{session.description[lang] || session.description.en}</span>
      </span>}
    </span>
    <span className="session-time">{session.start}<small>— {session.end}</small></span><span className="session-chevron" aria-hidden="true">{expanded ? '−' : '+'}</span>
  </div>
  return join ? <div>
    {card}
    <a className="session-join" href={join} target="_blank" rel="noopener noreferrer" aria-label={`${t.joinOnline}: ${title}`}>{t.joinOnline} <span aria-hidden="true">↗</span></a>
  </div> : card
}

function FloorPlanThumbnail({ room, plan, lang, modern }: {
  room: Room
  plan: NonNullable<ReturnType<typeof floorPlanSource>>
  lang: Lang
  modern: boolean
}) {
  const [failedSource, setFailedSource] = useState<string>()
  const t = ui[lang]
  const preview = <div className="location-plan-preview">
      {plan.type === 'pdf'
        ? <PdfFloorPlan source={plan.source} alt={`${room.name} — ${t.floorPlanFirstPage}`} loading={t.floorPlanLoading}
          unavailable={t.floorPlanThumbnailUnavailable} maxDimension={320} />
        : failedSource === plan.source
          ? <p role="status">{t.floorPlanThumbnailUnavailable}</p>
          : <img src={plan.source} alt={`${room.name} — ${t.location}`} loading="lazy" onError={() => setFailedSource(plan.source)} />}
    </div>
  return <figure className="location-plan-thumbnail">
    {modern && failedSource !== plan.source
      ? <FloorPlanZoom plan={plan} roomName={room.name} lang={lang}>{preview}</FloorPlanZoom> : preview}
    <figcaption>{room.name}</figcaption>
  </figure>
}

export default function AgendaView({ eventId, event, lang, phase, onExplore, modern }: {
  eventId: string
  event: EventData
  lang: Lang
  phase: Phase
  onExplore: () => void
  modern: boolean
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const [speaker, setSpeaker] = useState<ReturnType<typeof speakerProfile>>()
  const speakerDialog = useRef<HTMLDialogElement>(null)
  const teamDialog = useRef<HTMLDialogElement>(null)
  const t = ui[lang]
  const mode = attendanceModeOf(event)
  const rooms = new Map(event.rooms.map((room) => [room.id, room]))
  const sessions = [...event.sessions].sort((a, b) => a.start.localeCompare(b.start))
  const liveTime = '11:30'
  const happening = phase === 'live' ? sessions.filter((session) => session.start <= liveTime && session.end > liveTime) : []
  const upcoming = (phase === 'live' ? sessions.filter((session) => session.start > liveTime) : sessions).slice(0, 2)
  const heading = happening.length ? t.happening : phase === 'after' ? t.afterEvent : t.upNext
  const date = event.date && datesOf(event).length === 1 ? new Date(`${event.date}T12:00:00Z`) : null
  const dateLabel = date && new Intl.DateTimeFormat(lang === 'sk' ? 'sk-SK' : lang === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(date).toLocaleUpperCase(lang)
  const card = (session: Session, compact = false) => <SessionCard key={session.id} session={session} room={rooms.get(session.roomId)} mode={mode} lang={lang}
    compact={compact} expanded={selected === session.id} onClick={() => setSelected(selected === session.id ? null : session.id)}
    onSpeaker={profile => { setSpeaker(profile); speakerDialog.current?.showModal() }} />
  const locationLabel = { en: 'locations', sk: 'miestnosti', de: 'Räume' }[lang]
  const locationPlans = mode === 'online' ? [] : event.rooms.flatMap(room => {
    const plan = floorPlanSource(room.floorPlanImageUrl)
    return plan ? [{ room, plan }] : []
  })
  const organisers = organisersOf(event).filter(contact => contact.name.trim())
  const contacts = organisers.flatMap(({ name, email }) => {
    const address = organiserEmail(email)
    if (!address) return []
    const [local, domain] = address.split('@')
    return [{ name: name.trim(), address, href: `mailto:${encodeURIComponent(local)}@${domain}` }]
  })

  return <div className="content-grid">
    <section className="main-column">
      <div className="section-title-row">
        <div><div className="eyebrow"><span className="eyebrow-line" />{heading}</div><h2>{heading}</h2></div>
        {date && <time className="date-pill" dateTime={event.date}>{dateLabel} <b>{date.getUTCFullYear()}</b></time>}
      </div>
      {happening.length > 0 ? <div className="now-card">
        <div className="now-header"><span className="now-pulse"/>{t.happening} <span>{liveTime}</span></div>
        <div className="parallel-grid">{happening.map((session) => card(session))}</div>
        {happening.length > 1 && <p className="parallel-note">{t.chooseBreakout}</p>}
      </div> : phase === 'after' ? <div className="empty-state"><div className="empty-icon">✓</div><h3>{t.afterTitle}</h3><p>{t.afterText}</p></div>
        : upcoming.length ? <div className="upcoming-list">{upcoming.map((session) => card(session))}</div>
          : <p>{sessions.length ? t.noUpcoming : t.noSessions}</p>}
      {phase === 'after' ? <EventFeedback eventId={eventId} lang={lang} /> : <>
        <div className="section-title-row agenda-title"><div><div className="eyebrow"><span className="eyebrow-line" />{event.title}</div><h2>{t.allSessions}</h2></div><span className="session-count">{sessions.length} {t.sessionsLabel.toLocaleUpperCase(lang)}</span></div>
        <div className="timeline">{sessions.map((session, index) => <div className="timeline-row" key={session.id}>
          <div className="timeline-time"><b>{session.start}</b><span>{session.end}</span></div>
          <div className={`timeline-marker marker-${session.type}`}>{index + 1 < sessions.length && <i/>}</div>
          <div className="timeline-content">{card(session, true)}</div>
        </div>)}</div>
      </>}
    </section>
    <aside className="side-column">
      <div className="side-card event-description"><div className="card-icon violet">✳</div><div className="eyebrow">{t.eventInfo}</div><p>{event.description[lang] || event.description.en}</p><div className="side-stat-row"><span><b>{event.attendees}</b>{t.attendees}</span><span><b>{event.internationalGuests}</b>{t.international}</span></div></div>
      {mode !== 'online' && <div className="side-card location-card">
        <div className="side-card-heading"><div><div className="eyebrow">{t.location}</div><h3>{event.rooms.length} {locationLabel}</h3></div><button className="round-arrow" aria-label={t.explore} onClick={onExplore}>↗</button></div>
        {locationPlans.length ? <div className="location-plan-grid">{locationPlans.map(({ room, plan }) =>
          <FloorPlanThumbnail key={room.id} room={room} plan={plan} lang={lang} modern={modern} />
        )}</div> : <p className="map-caption">{t.mapMissing}</p>}
      </div>}
      {organisers.length > 0 && <div className="side-card organiser-card">
        <div className="organiser-label"><span className="mini-avatar">{eventInitials(event.title)}</span><span><b>{organisers.map(contact => contact.name.trim()).join(' · ')}</b><small>{event.title} · {t.organiser}</small></span></div>
        <button type="button" className="contact-link" aria-haspopup="dialog" onClick={() => teamDialog.current?.showModal()}>{t.eventTeam} <span aria-hidden="true">↗</span></button>
      </div>}
    </aside>
    <dialog ref={teamDialog} className="share-modal event-share-modal event-team-dialog" aria-labelledby="event-team-title">
      <button type="button" className="modal-close" aria-label={t.eventTeamClose} onClick={() => teamDialog.current?.close()}>×</button>
      <h2 id="event-team-title">{t.eventTeam}</h2>
      {contacts.length ? <ul>{contacts.map((contact, index) => <li key={index}>
        <b>{contact.name}</b>
        <a href={contact.href}>{contact.address}</a>
      </li>)}</ul> : <p>{t.eventTeamNoEmail}</p>}
    </dialog>
    <dialog ref={speakerDialog} className="share-modal event-share-modal speaker-profile" aria-labelledby="speaker-profile-title">
      <button type="button" className="modal-close" aria-label={t.closeSpeakerProfile} onClick={() => speakerDialog.current?.close()}>×</button>
      <h2 id="speaker-profile-title">{speaker?.name}</h2>
      {speaker?.photo && <img src={speaker.photo} alt="" />}
      {speaker?.bio && <p>{speaker.bio}</p>}
      {speaker?.link && <a className="secondary-button" href={speaker.link} target="_blank" rel="noopener noreferrer">{t.speakerProfileLink}</a>}
      {speaker && !speaker.photo && !speaker.bio && !speaker.link && <p>{t.speakerProfileEmpty}</p>}
    </dialog>
  </div>
}
