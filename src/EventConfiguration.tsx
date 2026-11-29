import { useState } from 'react'
import type { ReactNode } from 'react'
import { attendanceModeOf, attendanceModes, datesOf, httpsUrl, languageLabels, organiserEmail, organisersOf, registrationChoices, registrationFieldTypes, registrationLimits, seedEvent, speakerPhotoSource, ui, uploadedFloorPlanType, validEventDates, validRegistrationField } from './data'
import type { EventData, EventDate, Lang, Localized, OrganiserContact, Room } from './data'
import { acceptsMaterialFile, materialFormats, maxMaterialBatchBytes, maxMaterialBytes } from './materialFiles'

const blankText: Localized = { en: '', sk: '', de: '' }
const sessionTypes = ['main', 'breakout', 'break', 'lunch'] as const
const materialTypes = ['slides', 'photo', 'guide', 'other'] as const
const roomFields = ['roomName', 'building', 'floor', 'equipment', 'mapLink'] as const
const roomKeys = ['name', 'building', 'floor', 'equipment', 'mapUrl'] as const
const imageTypes = ['image/jpeg', 'image/png', 'image/webp']
const floorPlanTypes = [...imageTypes, 'application/pdf']
const maxFloorPlanBytes = 1024 * 1024

function nextEventDate(dates: EventDate[]) {
  const last = dates[dates.length - 1]?.date
  if (!last) return undefined
  const next = new Date(`${last}T12:00:00Z`)
  do {
    next.setUTCDate(next.getUTCDate() + 1)
    if (!Number.isFinite(next.getTime()) || next.getUTCFullYear() > 9999) return undefined
  } while (dates.some(item => item.date === next.toISOString().slice(0, 10)))
  return next.toISOString().slice(0, 10)
}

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

async function prepareSpeakerPhoto(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('Photo resizing is not available.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.8, 0.6, 0.4]) {
      const photo = speakerPhotoSource(canvas.toDataURL('image/jpeg', quality))
      if (photo) return photo
    }
    throw new Error('The resized photo does not fit the event size limit.')
  } finally { URL.revokeObjectURL(url) }
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

function Card({ id, title, action, children }: { id: string; title: string; action?: ReactNode; children: ReactNode }) {
  return <section id={id} tabIndex={-1} aria-labelledby={`${id}-title`} className="form-card"><div className="form-card-heading"><h3 id={`${id}-title`}>{title}</h3>{action}</div>{children}</section>
}

function Action({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button type="button" className="secondary-button" onClick={onClick}>{children}</button>
}

export default function EventConfiguration({ event: storedEvent, onChange, onBack, shared, pending }: {
  event: EventData
  onChange: (event: EventData, files?: ReadonlyMap<string, File>) => Promise<boolean>
  onBack: () => void
  shared: boolean
  pending: boolean
}) {
  const [language, setLanguage] = useState<Lang>('en')
  const [draft, setDraft] = useState<EventData | null>(null)
  const [localEventiloInput, setLocalEventiloInput] = useState<string | null>(null)
  const [localLiveQaInput, setLocalLiveQaInput] = useState<string | null>(null)
  const [readingFloorPlan, setReadingFloorPlan] = useState(false)
  const [floorPlanError, setFloorPlanError] = useState<{ roomId: string; message: string } | null>(null)
  const [readingSpeakerPhoto, setReadingSpeakerPhoto] = useState(false)
  const [speakerPhotoError, setSpeakerPhotoError] = useState<{ sessionId: string; message: string } | null>(null)
  const [materialFiles, setMaterialFiles] = useState(new Map<string, File>())
  const [materialError, setMaterialError] = useState<{ id: string; message: string } | null>(null)
  const event = draft ?? storedEvent
  const organisers = organisersOf(event)
  const invalidContact = (contact: OrganiserContact) => Boolean(contact.email.trim() && (!contact.name.trim() || !organiserEmail(contact.email)))
  const eventiloInput = localEventiloInput ?? event.eventiloUrl ?? ''
  const eventiloUrl = httpsUrl(eventiloInput.trim())
  const invalidEventiloUrl = Boolean(eventiloInput.trim() && (!eventiloUrl || eventiloUrl.length > 2048 || eventiloUrl.includes('\\')))
  const liveQaInput = localLiveQaInput ?? event.liveQaUrl ?? ''
  const liveQaUrl = httpsUrl(liveQaInput.trim())
  const invalidLiveQaUrl = Boolean(liveQaInput.trim() && (!liveQaUrl || liveQaUrl.length > 2048 || liveQaInput.includes('\\')))
  const registrationFields = event.registrationFields ?? []
  const invalidFields = registrationFields.some(field => !validRegistrationField(field))
  const dates = datesOf(event)
  const invalidDates = !validEventDates(dates)
  const nextDate = invalidDates ? undefined : nextEventDate(dates)
  const mode = attendanceModeOf(event)
  const invalidHttpsUrl = (value?: string) => Boolean(value?.trim() && !httpsUrl(value))
  const hasInvalidJoinUrl = mode !== 'onsite' && event.sessions.some(session => invalidHttpsUrl(session.joinUrl))
  const hasInvalidSpeakerUrl = event.sessions.some(session => invalidHttpsUrl(session.speakerUrl))
  const t = ui.en
  const update = (patch: Partial<EventData>) => {
    const next = { ...event, ...patch }
    if (shared) setDraft(next)
    else void onChange(next)
  }

  function changeOrganisers(next: OrganiserContact[]) {
    update({ organiserContacts: next, organizers: next.map(contact => contact.name.trim()).filter(Boolean).join(' · ') })
  }

  function removeDraftFile(id?: string) {
    if (!id) return
    setMaterialFiles(current => {
      const next = new Map(current)
      next.delete(id)
      return next
    })
  }

  function changeRoom(roomId: string, patch: Partial<Room>) {
    update({ rooms: event.rooms.map((room) => room.id === roomId ? { ...room, ...patch } : room) })
  }

  function changeDates(next: EventDate[]) {
    update({ date: next[0].date, eventDates: next })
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

  return <fieldset className="admin-edit-view event-editor" disabled={pending || readingFloorPlan || readingSpeakerPhoto}>
    <legend className="sr-only">Event settings</legend>
    <Card id="setup-details" title={event.title || 'Untitled event'} action={<Action onClick={onBack}>← All events</Action>}>
      <p>{shared ? 'Select Save event below to share your edits with attendees. Leaving setup discards unsaved changes.' : 'Changes are saved in this browser.'}</p>
      <div className="form-grid">
        <Field label={t.eventName}><input value={event.title} onChange={(e) => update({ title: e.target.value })} /></Field>
        <Field label="Attendance format"><select value={mode} onChange={(e) => {
          const next = attendanceModes.find(item => item === e.target.value)
          if (next) update({ attendanceMode: next })
        }}>{attendanceModes.map(item => <option key={item} value={item}>{t[item]}</option>)}</select></Field>
        <div>
          <Field label="Eventilo registration URL (optional)"><input type="url" maxLength={2048} value={eventiloInput}
            placeholder="https://"
            aria-invalid={invalidEventiloUrl || undefined} aria-describedby="eventilo-url-help"
            onChange={e => {
              if (shared) update({ eventiloUrl: e.target.value })
              else setLocalEventiloInput(e.target.value)
            }}
            onBlur={async () => {
              if (!shared && localEventiloInput !== null && !invalidEventiloUrl &&
                await onChange({ ...event, eventiloUrl })) setLocalEventiloInput(null)
            }} /></Field>
          <small id="eventilo-url-help">{invalidEventiloUrl
            ? 'Enter a valid HTTPS URL of up to 2,048 characters.'
            : 'Leave blank to hide Register via Eventilo.'}</small>
        </div>
        <div>
          <Field label="Live Q&A URL (optional)"><input type="url" maxLength={2048} value={liveQaInput}
            placeholder="https://"
            aria-invalid={invalidLiveQaUrl || undefined} aria-describedby="live-qa-url-help"
            onChange={e => {
              if (shared) update({ liveQaUrl: e.target.value })
              else setLocalLiveQaInput(e.target.value)
            }}
            onBlur={async () => {
              if (!shared && localLiveQaInput !== null && !invalidLiveQaUrl &&
                await onChange({ ...event, liveQaUrl })) setLocalLiveQaInput(null)
            }} /></Field>
          <small id="live-qa-url-help">{invalidLiveQaUrl
            ? 'Enter a valid HTTPS URL of up to 2,048 characters.'
            : 'Use a public Slido or Telekom Vote attendee link. Leave blank to show “No live Q&A” when clicked.'}</small>
        </div>
        <Field label="Attendees"><input type="number" min="0" value={event.attendees} onChange={(e) => update({ attendees: Math.max(0, Number(e.target.value)) })} /></Field>
        <Field label="International guests"><input type="number" min="0" value={event.internationalGuests} onChange={(e) => update({ internationalGuests: Math.max(0, Number(e.target.value)) })} /></Field>
        <fieldset className="organiser-contact-fields">
          <legend>Organisers</legend>
          <p>Only add email addresses intended to be visible to attendees.</p>
          {organisers.map((contact, index) => {
            const change = (patch: Partial<OrganiserContact>) => changeOrganisers(organisers.map((item, i) => i === index ? { ...item, ...patch } : item))
            const invalid = invalidContact(contact)
            return <div className="form-grid organiser-contact-row" key={index}>
              <Field label={`Organiser ${index + 1} name`}><input value={contact.name} maxLength={200} onChange={e => change({ name: e.target.value })} /></Field>
              <Field label={`Organiser ${index + 1} email (optional)`}><input type="email" value={contact.email} maxLength={254}
                aria-invalid={invalid || undefined} aria-describedby={invalid ? `organiser-email-error-${index}` : undefined}
                onChange={e => change({ email: e.target.value })} /></Field>
              {invalid && <p role="alert" id={`organiser-email-error-${index}`}>Enter an organiser name and a valid email address.</p>}
              <div><Action onClick={() => changeOrganisers(organisers.filter((_, i) => i !== index))}>Remove organiser {index + 1}</Action></div>
            </div>
          })}
          <Action onClick={() => changeOrganisers([...organisers, { name: '', email: '' }])}>Add organiser</Action>
        </fieldset>
        <fieldset><legend>{t.enabledLanguages}</legend>{seedEvent.languages.map((code) => <label className="event-language-option" key={code}><input type="checkbox" checked={event.languages.includes(code)} disabled={event.languages.length === 1 && event.languages.includes(code)} onChange={(e) => update({ languages: e.target.checked ? [...event.languages, code] : event.languages.filter((item) => item !== code) })} />{languageLabels[code]}</label>)}</fieldset>
        <Field label="Editing language"><select value={language} onChange={(e) => setLanguage(e.target.value as Lang)}>{seedEvent.languages.map((code) => <option key={code} value={code}>{languageLabels[code]}</option>)}</select></Field>
        <Field label={`${t.eventDescription} (${languageLabels[language]})`}><textarea value={event.description[language]} onChange={(e) => update({ description: { ...event.description, [language]: e.target.value } })} /></Field>
      </div>
    </Card>
    <Card id="setup-dates" title="Event dates" action={<button type="button" className="secondary-button" disabled={dates.length >= registrationLimits.dates || !nextDate} onClick={() => {
      if (nextDate) changeDates([...dates, { date: nextDate, label: '', capacity: null }])
    }}>Add event date</button>}>
      <p>Leave capacity blank for unlimited seats. When a date is full, attendees can join its waitlist.</p>
      {dates.map((item, index) => {
        const change = (patch: Partial<EventDate>) => changeDates(dates.map((date, i) => i === index ? { ...date, ...patch } : date))
        return <div className="form-grid event-config-row" key={index}>
          <Field label={index === 0 ? t.dateLabel : `Event date ${index + 1}`}><input type="date" required value={item.date} onChange={e => change({ date: e.target.value })} /></Field>
          <Field label="Date label (optional)"><input maxLength={registrationLimits.label} value={item.label} onChange={e => change({ label: e.target.value })} /></Field>
          <Field label="Capacity (optional)"><input type="number" min="1" max={registrationLimits.capacity} value={item.capacity ?? ''} onChange={e => change({ capacity: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
          {index > 0 && <div><Action onClick={() => changeDates(dates.filter((_, i) => i !== index))}>Remove date</Action></div>}
        </div>
      })}
      {invalidDates && <p role="status">Enter distinct dates and capacities between 1 and {registrationLimits.capacity}, or leave capacity blank.</p>}
    </Card>
    <Card id="setup-registration" title="Registration form" action={<button type="button" className="secondary-button" disabled={registrationFields.length >= registrationLimits.fields} onClick={() =>
      update({ registrationFields: [...registrationFields, { id: crypto.randomUUID(), label: '', required: true }] })
    }>Add form field</button>}>
      <p>Add up to {registrationLimits.fields} questions. A booking email is collected for test waitlist notifications. Use test data only.</p>
      {registrationFields.map(field => {
        const change = (patch: Partial<typeof field>) => update({
          registrationFields: registrationFields.map(item => item.id === field.id ? { ...item, ...patch } : item),
        })
        return <div className="form-grid event-config-row" key={field.id}>
          <Field label="Field name"><input value={field.label} maxLength={registrationLimits.label} required onChange={e => change({ label: e.target.value })} /></Field>
          <Field label="Field type"><select value={field.type ?? 'text'} onChange={e => {
            const type = registrationFieldTypes.find(item => item === e.target.value)
            if (type) change({ type })
          }}>{registrationFieldTypes.map((type, i) => <option key={type} value={type}>{['Short text', 'Email address', 'Checkbox', 'Single choice'][i]}</option>)}</select></Field>
          {field.type === 'choice' && <Field label="Choices (one per line)"><textarea value={(field.options ?? []).join('\n')} onChange={e => change({ options: e.target.value.split('\n') })} /></Field>}
          <label className="event-language-option"><input type="checkbox" checked={field.required} onChange={e => change({ required: e.target.checked })} />Required</label>
          <div><Action onClick={() => update({ registrationFields: registrationFields.filter(item => item.id !== field.id) })}>Remove form field</Action></div>
        </div>
      })}
      {invalidFields && <p role="status">Name each field and enter 2–{registrationLimits.options} distinct choices for single-choice fields (up to {registrationLimits.label} characters each).</p>}
    </Card>
    <Card id="setup-agenda" title={t.agendaSetup} action={<Action onClick={() => update({ sessions: [...event.sessions, { id: crypto.randomUUID(), title: { ...blankText, en: 'New session' }, description: blankText, start: '09:00', end: '10:00', roomId: '', speaker: '', type: 'main' }] })}>{t.addSession}</Action>}>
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
            <Field label="Online meeting link (Teams or Zoom)"><input type="url" value={session.joinUrl ?? ''} aria-invalid={invalidHttpsUrl(session.joinUrl)} aria-describedby={invalidHttpsUrl(session.joinUrl) ? `join-error-${session.id}` : undefined} onChange={(e) => change({ joinUrl: e.target.value })} /></Field>
            {invalidHttpsUrl(session.joinUrl) && <p role="alert" id={`join-error-${session.id}`}>Enter a valid HTTPS meeting link without embedded credentials.</p>}
          </div>}
          <Field label={t.speakerName}><input value={session.speaker} onChange={(e) => change({ speaker: e.target.value })} /></Field>
          <div className="speaker-profile-fields form-grid">
            <Field label="Speaker bio (optional)"><textarea value={session.speakerBio ?? ''} maxLength={3000} onChange={e => change({ speakerBio: e.target.value })} /></Field>
            <div>
              <Field label="Speaker profile link (optional)"><input type="url" value={session.speakerUrl ?? ''}
                placeholder="https://" maxLength={2048} aria-invalid={invalidHttpsUrl(session.speakerUrl)}
                aria-describedby={invalidHttpsUrl(session.speakerUrl) ? `speaker-url-error-${session.id}` : undefined}
                onChange={e => change({ speakerUrl: e.target.value })} /></Field>
              {invalidHttpsUrl(session.speakerUrl) && <p role="alert" id={`speaker-url-error-${session.id}`}>Enter a valid HTTPS profile link without embedded credentials.</p>}
            </div>
            <div>
              <Field label="Speaker photo (JPEG, PNG or WebP, up to 10 MB)"><input type="file" accept={imageTypes.join(',')} onChange={async e => {
                const input = e.currentTarget
                const file = input.files?.[0]
                input.value = ''
                if (!file) return
                setSpeakerPhotoError(null)
                if (!imageTypes.includes(file.type) || !file.size || file.size > maxMaterialBytes) {
                  setSpeakerPhotoError({ sessionId: session.id, message: 'Choose a JPEG, PNG or WebP photo up to 10 MB.' })
                  return
                }
                setReadingSpeakerPhoto(true)
                try {
                  const speakerPhoto = await prepareSpeakerPhoto(file)
                  if (input.isConnected) change({ speakerPhoto })
                } catch (error) {
                  console.error('Could not prepare speaker photo.', error)
                  setSpeakerPhotoError({ sessionId: session.id, message: 'Could not prepare that photo. Try a different image.' })
                } finally { setReadingSpeakerPhoto(false) }
              }} /></Field>
              {speakerPhotoError?.sessionId === session.id && <p role="alert">{speakerPhotoError.message}</p>}
              {speakerPhotoSource(session.speakerPhoto) && <div className="speaker-photo-preview">
                <img src={session.speakerPhoto} alt="Speaker photo preview" />
                <Action onClick={() => { setSpeakerPhotoError(null); change({ speakerPhoto: undefined }) }}>Remove speaker photo</Action>
              </div>}
            </div>
          </div>
          <Field label="Session type"><select value={session.type} onChange={(e) => { const type = sessionTypes.find((item) => item === e.target.value); if (type) change({ type }) }}>{sessionTypes.map((type) => <option key={type}>{type}</option>)}</select></Field>
          <div><Action onClick={() => update({ sessions: event.sessions.filter((item) => item.id !== session.id) })}>Remove session</Action></div>
        </div>
      })}
    </Card>
    {mode !== 'online' && <Card id="setup-rooms" title={t.roomsSetup} action={<Action onClick={() => update({ rooms: [...event.rooms, { id: crypto.randomUUID(), name: 'New room', building: '', floor: '', equipment: '', mapUrl: '', floorPlanImageUrl: '' }] })}>{t.addRoom}</Action>}>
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
    <Card id="setup-materials" title={t.contentSetup} action={<Action onClick={() => update({ materials: [...event.materials, { id: crypto.randomUUID(), title: 'New material', url: '', type: 'other' }] })}>{t.addMaterial}</Action>}>
      <div className="form-grid"><Field label={`${t.announcement} (${languageLabels[language]})`}><textarea value={event.announcement[language]} onChange={(e) => update({ announcement: { ...event.announcement, [language]: e.target.value }, announcementVersion: event.announcementVersion + 1 })} /></Field></div>
      {event.materials.map((material) => {
        const change = (patch: Partial<typeof material>) => update({ materials: event.materials.map((item) => item.id === material.id ? { ...item, ...patch } : item) })
        const formats = materialFormats[material.type]
        const fail = (message: string) => setMaterialError({ id: material.id, message })
        return <div className="form-grid event-config-row" key={material.id}>
          <Field label="Material title"><input value={material.title} onChange={(e) => change({ title: e.target.value })} /></Field>
          <Field label={t.link}><input type="url" value={material.url} onChange={(e) => change({ url: e.target.value })} /></Field>
          <Field label="Material type"><select value={material.type} onChange={(e) => {
            const type = materialTypes.find(item => item === e.target.value)
            if (!type) return
            if (material.file && !acceptsMaterialFile(type, material.file.name)) {
              fail('Remove the uploaded file before changing to a type that does not support it.')
              return
            }
            setMaterialError(null)
            change({ type })
          }}>{materialTypes.map((type) => <option key={type}>{type}</option>)}</select></Field>
          <div>
            <Field label="Upload material (up to 10 MB per file)"><input type="file" accept={formats.map(extension => `.${extension}`).join(',')} onChange={async e => {
              const file = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (!file) return
              setMaterialError(null)
              if (file.name.length > 255 || !acceptsMaterialFile(material.type, file.name) || !file.size || file.size > maxMaterialBytes) {
                fail('Choose a non-empty file of an accepted format, up to 10 MB, with a filename no longer than 255 characters.')
                return
              }
              const staged = new Map(materialFiles)
              if (material.file) staged.delete(material.file.id)
              const id = crypto.randomUUID()
              staged.set(id, file)
              if ([...staged.values()].reduce((total, item) => total + item.size, 0) > maxMaterialBatchBytes) {
                fail('Save the event before uploading more than 20 MB of files at once.')
                return
              }
              const next = { ...event, materials: event.materials.map(item => item.id === material.id ? { ...item, file: { id, name: file.name } } : item) }
              if (shared) {
                setMaterialFiles(staged)
                setDraft(next)
              } else await onChange(next, staged)
            }} /></Field>
            <small>{formats.map(extension => extension.toUpperCase()).join(', ')}</small>
            {materialError?.id === material.id && <p role="alert">{materialError.message}</p>}
            {material.file && <p className="material-file-name">{material.file.name} <Action onClick={() => {
              setMaterialError(null)
              removeDraftFile(material.file?.id)
              change({ file: undefined })
            }}>Remove uploaded file</Action></p>}
          </div>
          <div><Action onClick={() => {
            setMaterialError(null)
            removeDraftFile(material.file?.id)
            update({ materials: event.materials.filter(item => item.id !== material.id) })
          }}>Remove material</Action></div>
        </div>
      })}
    </Card>
    {shared && <button className="primary-button event-save" disabled={!draft || hasInvalidJoinUrl || hasInvalidSpeakerUrl || invalidFields || invalidDates || invalidEventiloUrl || invalidLiveQaUrl || organisers.some(invalidContact)} onClick={async () => {
      if (draft && await onChange({ ...draft, eventiloUrl, liveQaUrl, registrationFields: registrationFields.map(field => ({
        id: field.id, label: field.label.trim(), required: field.required, type: field.type ?? 'text',
        ...(field.type === 'choice' ? { options: registrationChoices(field) } : {}),
      })) }, materialFiles)) {
        setDraft(null)
        setMaterialFiles(new Map())
      }
    }}>{pending ? 'Saving…' : 'Save event'}</button>}
  </fieldset>
}
