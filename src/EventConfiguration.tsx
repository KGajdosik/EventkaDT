import { useState } from 'react'
import type { ReactNode } from 'react'
import { attendanceModeOf, attendanceModes, languageLabels, meetingUrl, seedEvent, ui, uploadedFloorPlanType } from './data'
import type { EventData, Lang, Localized, Room } from './data'

const blankText: Localized = { en: '', sk: '', de: '' }
const sessionTypes = ['main', 'breakout', 'break', 'lunch'] as const
const materialTypes = ['slides', 'photo', 'guide', 'other'] as const
const roomFields = ['roomName', 'building', 'floor', 'equipment', 'mapLink'] as const
const roomKeys = ['name', 'building', 'floor', 'equipment', 'mapUrl'] as const
const floorPlanTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const maxFloorPlanBytes = 1024 * 1024

function readFloorPlan(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string' && uploadedFloorPlanType(reader.result)) resolve(reader.result)
      else reject(new Error('Invalid floor-plan file data.'))
    }
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the floor-plan file.'))
    reader.readAsDataURL(file)
  })
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="form-card"><div className="form-card-heading"><h3>{title}</h3>{action}</div>{children}</section>
}

function Action({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button type="button" className="secondary-button" onClick={onClick}>{children}</button>
}

export default function EventConfiguration({ event: storedEvent, onChange, onBack, shared, pending }: {
  event: EventData
  onChange: (event: EventData) => Promise<boolean>
  onBack: () => void
  shared: boolean
  pending: boolean
}) {
  const [language, setLanguage] = useState<Lang>('en')
  const [draft, setDraft] = useState<EventData | null>(null)
  const [readingFloorPlan, setReadingFloorPlan] = useState(false)
  const [floorPlanError, setFloorPlanError] = useState<{ roomId: string; message: string } | null>(null)
  const event = draft ?? storedEvent
  const mode = attendanceModeOf(event)
  const invalidJoinUrl = (value?: string) => Boolean(value?.trim() && !meetingUrl(value))
  const hasInvalidJoinUrl = mode !== 'onsite' && event.sessions.some(session => invalidJoinUrl(session.joinUrl))
  const t = ui.en
  const update = (patch: Partial<EventData>) => {
    const next = { ...event, ...patch }
    if (shared) setDraft(next)
    else void onChange(next)
  }

  function changeRoom(roomId: string, patch: Partial<Room>) {
    update({ rooms: event.rooms.map((room) => room.id === roomId ? { ...room, ...patch } : room) })
  }

  async function uploadFloorPlan(roomId: string, file: File) {
    setFloorPlanError(null)
    const type = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : '')
    if (!floorPlanTypes.includes(type) || file.size === 0 || file.size > maxFloorPlanBytes) {
      setFloorPlanError({ roomId, message: 'Choose a JPEG, PNG, WebP or PDF file up to 1 MB.' })
      return
    }
    setReadingFloorPlan(true)
    try {
      if (type === 'application/pdf' && await file.slice(0, 5).text() !== '%PDF-') {
        throw new Error('Invalid PDF header.')
      }
      const source = await readFloorPlan(file.type ? file : file.slice(0, file.size, type))
      if (type !== 'application/pdf') {
        const image = new Image()
        image.src = source
        await image.decode()
      }
      changeRoom(roomId, { floorPlanImageUrl: source })
    } catch (error) {
      console.error('Could not open the floor-plan file.', error)
      setFloorPlanError({ roomId, message: 'Could not open this file. Choose a valid JPEG, PNG, WebP or PDF file.' })
    } finally {
      setReadingFloorPlan(false)
    }
  }

  return <fieldset className="admin-edit-view event-editor" disabled={pending || readingFloorPlan}>
    <legend className="sr-only">Event settings</legend>
    <Card title={event.title || 'Untitled event'} action={<Action onClick={onBack}>← All events</Action>}>
      <p>{shared ? 'Select Save event below to share your edits with attendees. Leaving setup discards unsaved changes.' : 'Changes are saved in this browser.'}</p>
      <div className="form-grid">
        <Field label={t.eventName}><input value={event.title} onChange={(e) => update({ title: e.target.value })} /></Field>
        <Field label={t.dateLabel}><input type="date" value={event.date} onChange={(e) => update({ date: e.target.value })} /></Field>
        <Field label="Attendance format"><select value={mode} onChange={(e) => {
          const next = attendanceModes.find(item => item === e.target.value)
          if (next) update({ attendanceMode: next })
        }}>{attendanceModes.map(item => <option key={item} value={item}>{t[item]}</option>)}</select></Field>
        <Field label="Attendees"><input type="number" min="0" value={event.attendees} onChange={(e) => update({ attendees: Math.max(0, Number(e.target.value)) })} /></Field>
        <Field label="International guests"><input type="number" min="0" value={event.internationalGuests} onChange={(e) => update({ internationalGuests: Math.max(0, Number(e.target.value)) })} /></Field>
        <Field label="Organisers"><input value={event.organizers} onChange={(e) => update({ organizers: e.target.value })} /></Field>
        <fieldset><legend>{t.enabledLanguages}</legend>{seedEvent.languages.map((code) => <label className="event-language-option" key={code}><input type="checkbox" checked={event.languages.includes(code)} disabled={event.languages.length === 1 && event.languages.includes(code)} onChange={(e) => update({ languages: e.target.checked ? [...event.languages, code] : event.languages.filter((item) => item !== code) })} />{languageLabels[code]}</label>)}</fieldset>
        <Field label="Editing language"><select value={language} onChange={(e) => setLanguage(e.target.value as Lang)}>{seedEvent.languages.map((code) => <option key={code} value={code}>{languageLabels[code]}</option>)}</select></Field>
        <Field label={`${t.eventDescription} (${languageLabels[language]})`}><textarea value={event.description[language]} onChange={(e) => update({ description: { ...event.description, [language]: e.target.value } })} /></Field>
      </div>
    </Card>
    <Card title={t.agendaSetup} action={<Action onClick={() => update({ sessions: [...event.sessions, { id: crypto.randomUUID(), title: { ...blankText, en: 'New session' }, description: blankText, start: '09:00', end: '10:00', roomId: '', speaker: '', type: 'main' }] })}>{t.addSession}</Action>}>
      {mode !== 'onsite' && <p>Meeting links are visible to anyone who can view the event. Use links intended for attendees.</p>}
      {event.sessions.map((session) => {
        const change = (patch: Partial<typeof session>) => update({ sessions: event.sessions.map((item) => item.id === session.id ? { ...item, ...patch } : item) })
        return <div className="form-grid event-config-row" key={session.id}>
          <Field label={`${t.session} ${t.title.toLowerCase()} (${languageLabels[language]})`}><input value={session.title[language]} onChange={(e) => change({ title: { ...session.title, [language]: e.target.value } })} /></Field>
          <Field label={`Session description (${languageLabels[language]})`}><textarea value={session.description[language]} onChange={(e) => change({ description: { ...session.description, [language]: e.target.value } })} /></Field>
          <Field label={t.starts}><input type="time" value={session.start} onChange={(e) => change({ start: e.target.value })} /></Field>
          <Field label={t.ends}><input type="time" value={session.end} onChange={(e) => change({ end: e.target.value })} /></Field>
          {mode !== 'online' && <Field label={t.room}><select value={session.roomId} onChange={(e) => change({ roomId: e.target.value })}><option value="">{t.selectRoom}</option>{event.rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></Field>}
          {mode !== 'onsite' && <div>
            <Field label="Online meeting link (Teams or Zoom)"><input type="url" value={session.joinUrl ?? ''} aria-invalid={invalidJoinUrl(session.joinUrl)} aria-describedby={invalidJoinUrl(session.joinUrl) ? `join-error-${session.id}` : undefined} onChange={(e) => change({ joinUrl: e.target.value })} /></Field>
            {invalidJoinUrl(session.joinUrl) && <p role="alert" id={`join-error-${session.id}`}>Enter a valid HTTPS meeting link without embedded credentials.</p>}
          </div>}
          <Field label={t.speakerName}><input value={session.speaker} onChange={(e) => change({ speaker: e.target.value })} /></Field>
          <Field label="Session type"><select value={session.type} onChange={(e) => { const type = sessionTypes.find((item) => item === e.target.value); if (type) change({ type }) }}>{sessionTypes.map((type) => <option key={type}>{type}</option>)}</select></Field>
          <div><Action onClick={() => update({ sessions: event.sessions.filter((item) => item.id !== session.id) })}>Remove session</Action></div>
        </div>
      })}
    </Card>
    {mode !== 'online' && <Card title={t.roomsSetup} action={<Action onClick={() => update({ rooms: [...event.rooms, { id: crypto.randomUUID(), name: 'New room', building: '', floor: '', equipment: '', mapUrl: '', floorPlanImageUrl: '' }] })}>{t.addRoom}</Action>}>
      {event.rooms.map((room) => {
        const uploaded = uploadedFloorPlanType(room.floorPlanImageUrl)
        return <div className="form-grid event-config-row" key={room.id}>
          {roomKeys.map((key, index) => <Field label={t[roomFields[index]]} key={key}><input value={room[key]} onChange={(e) => changeRoom(room.id, { [key]: e.target.value })} /></Field>)}
          {!uploaded && <Field label={t.mapImage}><input value={room.floorPlanImageUrl} onChange={(e) => changeRoom(room.id, { floorPlanImageUrl: e.target.value })} /></Field>}
          <div>
            <Field label="Upload floor plan (JPEG, PNG, WebP or PDF, up to 1 MB)">
              <input type="file" accept={[...floorPlanTypes, '.pdf'].join(',')} onChange={(e) => {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (file) void uploadFloorPlan(room.id, file)
              }} />
            </Field>
            {floorPlanError?.roomId === room.id && <p role="alert">{floorPlanError.message}</p>}
            {uploaded && <>
              {uploaded === 'pdf'
                ? <p><a href={room.floorPlanImageUrl} download="floor-plan.pdf">{t.downloadFloorPlan}</a></p>
                : <img className="event-floor-plan" src={room.floorPlanImageUrl} alt={`${room.name} floor-plan preview`} />}
              <Action onClick={() => { setFloorPlanError(null); changeRoom(room.id, { floorPlanImageUrl: '' }) }}>Remove uploaded floor plan</Action>
            </>}
          </div>
          <div><Action onClick={() => update({ rooms: event.rooms.filter((item) => item.id !== room.id), sessions: event.sessions.map((session) => session.roomId === room.id ? { ...session, roomId: '' } : session) })}>Remove room</Action></div>
        </div>
      })}
    </Card>}
    <Card title={t.contentSetup} action={<Action onClick={() => update({ materials: [...event.materials, { id: crypto.randomUUID(), title: 'New material', url: '', type: 'other' }] })}>{t.addMaterial}</Action>}>
      <div className="form-grid"><Field label={`${t.announcement} (${languageLabels[language]})`}><textarea value={event.announcement[language]} onChange={(e) => update({ announcement: { ...event.announcement, [language]: e.target.value }, announcementVersion: event.announcementVersion + 1 })} /></Field></div>
      {event.materials.map((material) => {
        const change = (patch: Partial<typeof material>) => update({ materials: event.materials.map((item) => item.id === material.id ? { ...item, ...patch } : item) })
        return <div className="form-grid event-config-row" key={material.id}>
          <Field label="Material title"><input value={material.title} onChange={(e) => change({ title: e.target.value })} /></Field>
          <Field label={t.link}><input type="url" value={material.url} onChange={(e) => change({ url: e.target.value })} /></Field>
          <Field label="Material type"><select value={material.type} onChange={(e) => { const type = materialTypes.find((item) => item === e.target.value); if (type) change({ type }) }}>{materialTypes.map((type) => <option key={type}>{type}</option>)}</select></Field>
          <div><Action onClick={() => update({ materials: event.materials.filter((item) => item.id !== material.id) })}>Remove material</Action></div>
        </div>
      })}
    </Card>
    {shared && <button className="primary-button event-save" disabled={!draft || hasInvalidJoinUrl} onClick={async () => {
      if (draft && await onChange(draft)) setDraft(null)
    }}>{pending ? 'Saving…' : 'Save event'}</button>}
  </fieldset>
}
