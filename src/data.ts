export type Lang = 'sk' | 'en' | 'de'
export type Localized = Record<Lang, string>

export type Room = {
  id: string
  name: string
  building: string
  floor: string
  equipment: string
  mapUrl: string
  floorPlanImageUrl: string
}

export type Session = {
  id: string
  title: Localized
  start: string
  end: string
  roomId: string
  joinUrl?: string
  speaker: string
  speakerBio?: string
  speakerUrl?: string
  speakerPhoto?: string
  description: Localized
  type: 'main' | 'breakout' | 'break' | 'lunch'
}

export type MaterialFile = { id: string; name: string }
export type Material = { id: string; title: string; url: string; type: 'slides' | 'photo' | 'guide' | 'other'; file?: MaterialFile }

export const attendanceModes = ['onsite', 'online', 'hybrid'] as const
export type AttendanceMode = typeof attendanceModes[number]
export type OrganiserContact = { name: string; email: string }

export const registrationFieldTypes = ['text', 'email', 'checkbox', 'choice'] as const
export type RegistrationField = { id: string; label: string; required: boolean; type?: typeof registrationFieldTypes[number]; options?: string[] }
export type EventDate = { date: string; label: string; capacity: number | null }
export type BookingStatus = 'confirmed' | 'waitlisted' | 'cancelled'
export type Registration = {
  id: string
  submittedAt: string
  date: string
  status: BookingStatus
  answers: { label: string; value: string }[]
}
export const registrationLimits = { fields: 20, label: 100, answer: 500, dates: 30, options: 12, capacity: 10000 }

export type EventData = {
  title: string
  attendanceMode?: AttendanceMode
  registrationFields?: RegistrationField[]
  eventiloUrl?: string
  liveQaUrl?: string
  eventDates?: EventDate[]
  date: string
  attendees: number
  internationalGuests: number
  organizers: string
  organiserContacts?: OrganiserContact[]
  description: Localized
  languages: Lang[]
  rooms: Room[]
  sessions: Session[]
  materials: Material[]
  announcement: Localized
  announcementVersion: number
}

export function datesOf(event: EventData): EventDate[] {
  return event.eventDates ?? [{ date: event.date, label: '', capacity: null }]
}

export function organisersOf(event: EventData): OrganiserContact[] {
  if (Array.isArray(event.organiserContacts)) {
    return event.organiserContacts.filter(contact => typeof contact?.name === 'string' && typeof contact.email === 'string')
  }
  return event.organizers.split(' · ').map(name => name.trim()).filter(Boolean).map(name => ({ name, email: '' }))
}

export function organiserEmail(value: string) {
  const email = value.trim()
  return email.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(email) ? email : undefined
}

export function todayKey() {
  const now = new Date()
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10)
}

export function validCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validEventDates(dates: EventDate[]) {
  return dates.length > 0 && dates.length <= registrationLimits.dates &&
    new Set(dates.map(item => item.date)).size === dates.length &&
    dates.every(item => /^\d{4}-\d{2}-\d{2}$/.test(item.date) && (item.capacity === null ||
      (Number.isInteger(item.capacity) && item.capacity >= 1 && item.capacity <= registrationLimits.capacity)))
}

export function registrationChoices(field: RegistrationField) {
  return (field.options ?? []).map(option => option.trim()).filter(Boolean)
}

export function validRegistrationField(field: RegistrationField) {
  const choices = registrationChoices(field)
  return Boolean(field.label.trim()) && (field.type !== 'choice' ||
    (choices.length >= 2 && choices.length <= registrationLimits.options && new Set(choices).size === choices.length &&
      choices.every(choice => choice.length <= registrationLimits.label)))
}

export function formatEventDate(value: string, lang: Lang = 'en') {
  if (!value) return 'Date to be confirmed'
  return new Intl.DateTimeFormat({ en: 'en-GB', sk: 'sk-SK', de: 'de-DE' }[lang], { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`))
}

export function attendanceModeOf(event: EventData): AttendanceMode {
  return event.attendanceMode === 'online' || event.attendanceMode === 'hybrid' ? event.attendanceMode : 'onsite'
}

export function httpsUrl(value?: string) {
  if (!value || !URL.canParse(value)) return undefined
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined
}

export function webUrl(value: string) {
  if (!URL.canParse(value)) return undefined
  const url = new URL(value)
  return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined
}

export function speakerPhotoSource(value?: string) {
  return typeof value === 'string' && value.length <= 24 * 1024 &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : undefined
}

export function uploadedFloorPlanType(value: string): 'image' | 'pdf' | undefined {
  const match = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/]+={0,2}$/.exec(value)
  if (match) return match[1] === 'application/pdf' ? 'pdf' : 'image'
}

export function floorPlanSource(value: string): { type: 'image' | 'pdf'; source: string } | undefined {
  const type = uploadedFloorPlanType(value)
  if (type) return { type, source: value }
  const source = webUrl(value)
  if (source) return { type: 'image', source }
}

export const STORAGE_KEY = 'eventkadt-demo-event-v1'
export const CHANNEL_NAME = 'eventkadt-live-demo'

export const languageLabels: Record<Lang, string> = { sk: 'Slovenčina', en: 'English', de: 'Deutsch' }

export const ui: Record<Lang, Record<string, string>> = {
  en: {
    calendarPrevious: 'Previous month', calendarNext: 'Next month', calendarToday: 'Today',
    calendarMonth: 'Month', calendarYear: 'Year', calendarGo: 'Go',
    calendarEmpty: 'No events scheduled this month.', calendarUndated: 'Date to be confirmed', calendarUntitled: 'Untitled event',
    manageBooking: 'Check or cancel a booking', bookingCode: 'Private booking code', checkBooking: 'Check status', cancelBooking: 'Cancel booking',
    keepBookingCode: 'Save this private code to check or cancel your booking. Do not share it.',
    confirmed: 'Booking confirmed', waitlisted: 'On the waitlist', cancelled: 'Booking cancelled', bookingNotFound: 'No booking found for that code.',
    chooseDate: 'Choose your preferred date', waitlistChoice: 'Full — join waitlist', availabilityUnavailable: 'Seat counts are unavailable. Your status is confirmed when you submit.',
    bookingEmail: 'Booking email', noAnswer: 'No answer',
    register: 'Register', registerViaEventilo: 'Register via Eventilo', registrationUnavailable: 'Registration is not open yet.', registrationSubmit: 'Submit registration',
    shareEvent: 'Share event', shareClose: 'Close event sharing', shareScan: 'Scan this QR code to open this event.',
    shareLocal: 'This is a local preview. The event link only works where this demo is running and the event is available.',
    shareQr: 'QR code for this event', shareLink: 'Event link', shareCopy: 'Copy link', shareDownload: 'Download QR code',
    shareCopied: 'Link copied.', shareCopyError: 'Could not copy the link. Copy it from the field above.',
    shareQrUnavailable: 'This link is too long for a QR code. You can still copy it.',
    shareEventUnavailable: 'This event is no longer available or is not in this browser.',
    registrationNotice: 'Demo only. Enter test data, not real personal information. Emails are not sent in this demo.',
    registrationOptional: 'Optional', registrationRequired: 'Fill in each required field.',
    registrationChanged: 'The form has changed. Go back and reopen registration.',
    registrationFailed: 'Could not submit the registration. Please try again.',
    onsite: 'On-site only', online: 'Online only', hybrid: 'Online and on-site', joinOnline: 'Join online',
    beforeOnlineText: 'Check the agenda and find the links to join your sessions online.',
    liveOnlineText: 'See what is happening now and join your session online.',
    agenda: 'Agenda', explore: 'Explore', materials: 'Materials', organiser: 'Organiser',
    attendees: 'attendees', international: 'international guests', day: 'Wednesday, 12 May 2027',
    happening: 'Happening now', upNext: 'Coming up', allSessions: 'Full agenda',
    chooseBreakout: 'Choose your breakout', location: 'Location guide', eventInfo: 'Event details',
    viewMap: 'Open map', downloadFloorPlan: 'Download floor plan (PDF)', mapMissing: 'Floor plan will be added by the event team.',
    floorPlanFirstPage: 'Floor plan, first page', floorPlanLoading: 'Loading floor-plan preview…', floorPlanUnavailable: 'Preview unavailable. Download the PDF to view the floor plan.',
    afterEvent: 'Event materials', noMaterials: 'Presentations and photos will be added here after the event.',
    materialDownload: 'Download', materialDownloadError: 'Could not download this file. Refresh the event and try again.',
    before: 'Before event', live: 'Live demo', after: 'After event', preview: 'Preview mode',
    updated: 'Event update', latest: 'Latest information is shown automatically.',
    openOrganiser: 'Organiser workspace', demoData: 'Example event data',
    classicLook: 'Classic look', modernLook: 'Modern look',
    discoverEvents: 'Find your next event', discoverEventsIntro: 'Browse the dates, find your event, and get everything you need for the day.',
    eventFeed: 'Show event list', monthGrid: 'Show month grid',
    browseByDate: 'Browse by date', allDates: 'All dates',
    beforeTitle: 'Everything you need for the day', beforeText: 'Check the agenda, plan your route and save the event details.',
    liveTitle: 'Welcome to {event}', liveText: 'Explore what is happening and find your next room.',
    liveQa: 'Live Q&A', noLiveQa: 'No live Q&A', closeLiveQa: 'Close Live Q&A',
    noUpcoming: 'No more sessions are scheduled.', sessionsLabel: 'sessions', eventTeam: 'Event team',
    eventTeamNoEmail: 'No contact email has been provided yet.', eventTeamClose: 'Close event team',
    afterTitle: 'Thanks for joining us', afterText: 'Event resources stay here so you can revisit them later.',
    feedback: 'Feedback', feedbackMessage: 'Your feedback', feedbackSubmit: 'Post feedback',
    feedbackPublicNotice: 'Your feedback is public. Do not include names, email addresses or other personal information.',
    feedbackInvalidLink: 'This invitation link is invalid or has already been used.',
    feedbackEmptyMessage: 'Enter your feedback before posting.', feedbackPosted: 'Thank you. Your feedback is now public.',
    feedbackSubmitFailed: 'Could not post feedback. Try again.',
    feedbackLoadFailed: 'Could not load all feedback. Reopen this section to try again.',
    feedbackLoading: 'Loading feedback…', feedbackNone: 'No feedback has been posted yet.',
    room: 'Room', speaker: 'Speaker', details: 'Details',
    speakerProfileLink: 'Visit speaker profile', closeSpeakerProfile: 'Close speaker profile',
    speakerProfileEmpty: 'No additional speaker information has been provided yet.',
    save: 'Publish changes', saved: 'Changes published', reset: 'Reset demo data',
    eventSetup: 'Event setup', agendaSetup: 'Agenda & speakers', roomsSetup: 'Rooms & maps', contentSetup: 'Materials & updates',
    eventName: 'Event name', dateLabel: 'Event date', eventDescription: 'Event description',
    language: 'Content language', enabledLanguages: 'Attendee languages',
    addSession: 'Add session', addRoom: 'Add room', addMaterial: 'Add material',
    session: 'Session', starts: 'Starts', ends: 'Ends', selectRoom: 'Select a room',
    roomName: 'Room name', building: 'Building', floor: 'Floor', equipment: 'Technical equipment (organisers only)',
    mapLink: 'Floor-plan / map link', mapImage: 'Floor-plan image URL', speakerName: 'Speaker name',
    title: 'Title', link: 'Material link', announcement: 'Attendee update',
    announcePlaceholder: 'Write a short update for attendees…', adminGate: 'Organiser access',
    accessCode: 'Demo access code', enter: 'Continue', cancel: 'Cancel', back: 'Back to attendee view',
    adminNotice: 'Demo organiser view. For production, protect this area and equipment data with authenticated admin access.',
    floorPlanThumbnailUnavailable: 'Floor-plan preview unavailable.',
    enlargeFloorPlan: 'Enlarge floor plan', closeFloorPlan: 'Close',
    remove: 'Remove', languageHelp: 'Enter the session title and description in each language you enable.',
    noSessions: 'No sessions yet. Add the agenda in the organiser workspace.',
    resetConfirm: 'Reset the local demo data to the original TECH FORWARD example?',
    storageNote: 'Demo changes are saved in this browser and sync across open tabs on this device.',
  },
  sk: {
    calendarPrevious: 'Predchádzajúci mesiac', calendarNext: 'Nasledujúci mesiac', calendarToday: 'Dnes',
    calendarMonth: 'Mesiac', calendarYear: 'Rok', calendarGo: 'Prejsť',
    calendarEmpty: 'Na tento mesiac nie sú naplánované žiadne podujatia.', calendarUndated: 'Termín bude potvrdený', calendarUntitled: 'Podujatie bez názvu',
    manageBooking: 'Skontrolovať alebo zrušiť rezerváciu', bookingCode: 'Súkromný kód rezervácie', checkBooking: 'Skontrolovať stav', cancelBooking: 'Zrušiť rezerváciu',
    keepBookingCode: 'Uložte si tento súkromný kód na kontrolu alebo zrušenie rezervácie. Nezdieľajte ho.',
    confirmed: 'Rezervácia potvrdená', waitlisted: 'Na čakacej listine', cancelled: 'Rezervácia zrušená', bookingNotFound: 'Pre tento kód sa nenašla žiadna rezervácia.',
    chooseDate: 'Vyberte preferovaný termín', waitlistChoice: 'Obsadené — pridať sa na čakaciu listinu', availabilityUnavailable: 'Počty miest nie sú dostupné. Stav zistíte po odoslaní.',
    bookingEmail: 'E-mail rezervácie', noAnswer: 'Bez odpovede',
    register: 'Registrovať sa', registerViaEventilo: 'Registrovať sa cez Eventilo', registrationUnavailable: 'Registrácia ešte nie je otvorená.', registrationSubmit: 'Odoslať registráciu',
    shareEvent: 'Zdieľať podujatie', shareClose: 'Zavrieť zdieľanie podujatia', shareScan: 'Naskenujte tento QR kód a otvorte podujatie.',
    shareLocal: 'Toto je lokálna ukážka. Odkaz funguje len tam, kde beží ukážka a podujatie je dostupné.',
    shareQr: 'QR kód podujatia', shareLink: 'Odkaz na podujatie', shareCopy: 'Kopírovať odkaz', shareDownload: 'Stiahnuť QR kód',
    shareCopied: 'Odkaz bol skopírovaný.', shareCopyError: 'Odkaz sa nepodarilo skopírovať. Skopírujte ho z poľa vyššie.',
    shareQrUnavailable: 'Odkaz je príliš dlhý na vytvorenie QR kódu. Stále ho môžete skopírovať.',
    shareEventUnavailable: 'Toto podujatie už nie je dostupné alebo nie je uložené v tomto prehliadači.',
    registrationNotice: 'Len ukážka. Zadajte testovacie údaje, nie skutočné osobné údaje. E-maily sa v ukážke neodosielajú.',
    registrationOptional: 'Nepovinné', registrationRequired: 'Vyplňte všetky povinné polia.',
    registrationChanged: 'Formulár sa zmenil. Vráťte sa a znova otvorte registráciu.',
    registrationFailed: 'Registráciu sa nepodarilo odoslať. Skúste to znova.',
    onsite: 'Len osobne', online: 'Len online', hybrid: 'Online aj osobne', joinOnline: 'Pripojiť sa online',
    beforeOnlineText: 'Pozrite si program a odkazy na pripojenie k online sekciám.',
    liveOnlineText: 'Pozrite si aktuálny program a pripojte sa k sekcii online.',
    agenda: 'Program', explore: 'Miesta', materials: 'Materiály', organiser: 'Organizátor',
    attendees: 'účastníkov', international: 'zahraničných hostí', day: 'Streda, 12. mája 2027',
    happening: 'Práve prebieha', upNext: 'Nasleduje', allSessions: 'Celý program',
    chooseBreakout: 'Vyberte si paralelnú sekciu', location: 'Navigácia po priestoroch', eventInfo: 'Informácie o podujatí',
    viewMap: 'Otvoriť mapu', downloadFloorPlan: 'Stiahnuť pôdorys (PDF)', mapMissing: 'Organizačný tím doplní pôdorys.',
    floorPlanFirstPage: 'Pôdorys, prvá strana', floorPlanLoading: 'Načítava sa náhľad pôdorysu…', floorPlanUnavailable: 'Náhľad nie je dostupný. Pôdorys si môžete stiahnuť ako PDF.',
    afterEvent: 'Materiály z podujatia', noMaterials: 'Prezentácie a fotografie budú dostupné po podujatí.',
    materialDownload: 'Stiahnuť', materialDownloadError: 'Súbor sa nepodarilo stiahnuť. Obnovte stránku podujatia a skúste to znova.',
    before: 'Pred podujatím', live: 'Živá ukážka', after: 'Po podujatí', preview: 'Režim ukážky',
    updated: 'Aktualizácia podujatia', latest: 'Zobrazujú sa najnovšie informácie.',
    openOrganiser: 'Organizačná zóna', demoData: 'Ukážkové údaje',
    classicLook: 'Klasický vzhľad', modernLook: 'Moderný vzhľad',
    discoverEvents: 'Nájdite svoje ďalšie podujatie', discoverEventsIntro: 'Prezrite si termíny, nájdite svoje podujatie a pripravte sa naň.',
    eventFeed: 'Zobraziť zoznam podujatí', monthGrid: 'Zobraziť mesačný kalendár',
    browseByDate: 'Prehľad podľa dátumu', allDates: 'Všetky dátumy',
    beforeTitle: 'Všetko dôležité na jednom mieste', beforeText: 'Pozrite si program, naplánujte si cestu a uložte si informácie o podujatí.',
    liveTitle: 'Vitajte na {event}', liveText: 'Pozrite si aktuálny program a nájdite ďalšiu miestnosť.',
    liveQa: 'Živé otázky a odpovede', noLiveQa: 'Živé otázky a odpovede nie sú dostupné', closeLiveQa: 'Zavrieť živé otázky a odpovede',
    noUpcoming: 'Ďalšie sekcie nie sú naplánované.', sessionsLabel: 'sekcie', eventTeam: 'Organizačný tím',
    eventTeamNoEmail: 'Kontaktný e-mail zatiaľ nie je k dispozícii.', eventTeamClose: 'Zavrieť organizačný tím',
    afterTitle: 'Ďakujeme za účasť', afterText: 'Materiály z podujatia tu zostanú aj po jeho skončení.',
    feedback: 'Spätná väzba', feedbackMessage: 'Vaša spätná väzba', feedbackSubmit: 'Zverejniť spätnú väzbu',
    feedbackPublicNotice: 'Spätná väzba je verejná. Neuvádzajte mená, e-mailové adresy ani iné osobné údaje.',
    feedbackInvalidLink: 'Tento odkaz je neplatný alebo už bol použitý.',
    feedbackEmptyMessage: 'Pred zverejnením napíšte spätnú väzbu.', feedbackPosted: 'Ďakujeme. Vaša spätná väzba je teraz verejná.',
    feedbackSubmitFailed: 'Spätnú väzbu sa nepodarilo zverejniť. Skúste to znova.',
    feedbackLoadFailed: 'Spätnú väzbu sa nepodarilo načítať. Otvorte túto sekciu znova.',
    feedbackLoading: 'Načítava sa spätná väzba…', feedbackNone: 'Zatiaľ nebola zverejnená žiadna spätná väzba.',
    room: 'Miestnosť', speaker: 'Rečník', details: 'Podrobnosti',
    speakerProfileLink: 'Navštíviť profil rečníka', closeSpeakerProfile: 'Zavrieť profil rečníka',
    speakerProfileEmpty: 'Ďalšie informácie o rečníkovi zatiaľ nie sú k dispozícii.',
    save: 'Publikovať zmeny', saved: 'Zmeny boli publikované', reset: 'Obnoviť ukážkové údaje',
    eventSetup: 'Nastavenie podujatia', agendaSetup: 'Program a rečníci', roomsSetup: 'Miestnosti a mapy', contentSetup: 'Materiály a oznamy',
    eventName: 'Názov podujatia', dateLabel: 'Dátum podujatia', eventDescription: 'Opis podujatia',
    language: 'Jazyk obsahu', enabledLanguages: 'Jazyky pre účastníkov',
    addSession: 'Pridať bod programu', addRoom: 'Pridať miestnosť', addMaterial: 'Pridať materiál',
    session: 'Program', starts: 'Začiatok', ends: 'Koniec', selectRoom: 'Vyberte miestnosť',
    roomName: 'Názov miestnosti', building: 'Budova', floor: 'Poschodie', equipment: 'Technické vybavenie (iba organizátori)',
    mapLink: 'Odkaz na pôdorys / mapu', mapImage: 'URL obrázka pôdorysu', speakerName: 'Meno rečníka',
    title: 'Názov', link: 'Odkaz na materiál', announcement: 'Oznam pre účastníkov',
    announcePlaceholder: 'Napíšte krátky oznam pre účastníkov…', adminGate: 'Prístup organizátora',
    accessCode: 'Ukážkový prístupový kód', enter: 'Pokračovať', cancel: 'Zrušiť', back: 'Späť na pohľad účastníka',
    adminNotice: 'Ukážkový organizačný pohľad. V produkcii chráňte túto zónu a údaje o vybavení prihlásením administrátora.',
    floorPlanThumbnailUnavailable: 'Náhľad pôdorysu nie je dostupný.',
    enlargeFloorPlan: 'Zväčšiť pôdorys', closeFloorPlan: 'Zavrieť',
    remove: 'Odstrániť', languageHelp: 'Vyplňte názov a opis programu v každom zapnutom jazyku.',
    noSessions: 'Program zatiaľ nie je vyplnený. Pridajte ho v organizačnej zóne.',
    resetConfirm: 'Obnoviť miestne ukážkové údaje TECH FORWARD?',
    storageNote: 'Ukážkové zmeny sa ukladajú v tomto prehliadači a synchronizujú sa medzi otvorenými kartami v tomto zariadení.',
  },
  de: {
    calendarPrevious: 'Vorheriger Monat', calendarNext: 'Nächster Monat', calendarToday: 'Heute',
    calendarMonth: 'Monat', calendarYear: 'Jahr', calendarGo: 'Anzeigen',
    calendarEmpty: 'In diesem Monat sind keine Veranstaltungen geplant.', calendarUndated: 'Termin wird noch bestätigt', calendarUntitled: 'Veranstaltung ohne Titel',
    manageBooking: 'Buchung prüfen oder stornieren', bookingCode: 'Privater Buchungscode', checkBooking: 'Status prüfen', cancelBooking: 'Buchung stornieren',
    keepBookingCode: 'Speichern Sie diesen privaten Code, um Ihre Buchung zu prüfen oder zu stornieren. Geben Sie ihn nicht weiter.',
    confirmed: 'Buchung bestätigt', waitlisted: 'Auf der Warteliste', cancelled: 'Buchung storniert', bookingNotFound: 'Für diesen Code wurde keine Buchung gefunden.',
    chooseDate: 'Wählen Sie Ihren Wunschtermin', waitlistChoice: 'Ausgebucht — auf die Warteliste', availabilityUnavailable: 'Die Anzahl freier Plätze ist nicht verfügbar. Den Status sehen Sie nach dem Absenden.',
    bookingEmail: 'E-Mail für die Buchung', noAnswer: 'Keine Antwort',
    register: 'Registrieren', registerViaEventilo: 'Über Eventilo registrieren', registrationUnavailable: 'Die Registrierung ist noch nicht geöffnet.', registrationSubmit: 'Registrierung absenden',
    shareEvent: 'Veranstaltung teilen', shareClose: 'Teilen schließen', shareScan: 'Scanne diesen QR-Code, um die Veranstaltung zu öffnen.',
    shareLocal: 'Dies ist eine lokale Vorschau. Der Link funktioniert nur dort, wo die Demo läuft und die Veranstaltung verfügbar ist.',
    shareQr: 'QR-Code für diese Veranstaltung', shareLink: 'Veranstaltungslink', shareCopy: 'Link kopieren', shareDownload: 'QR-Code herunterladen',
    shareCopied: 'Link kopiert.', shareCopyError: 'Der Link konnte nicht kopiert werden. Kopiere ihn aus dem Feld oben.',
    shareQrUnavailable: 'Der Link ist zu lang für einen QR-Code. Du kannst ihn trotzdem kopieren.',
    shareEventUnavailable: 'Diese Veranstaltung ist nicht mehr verfügbar oder in diesem Browser nicht gespeichert.',
    registrationNotice: 'Nur Demo. Geben Sie Testdaten ein, keine echten personenbezogenen Daten. In dieser Demo werden keine E-Mails versendet.',
    registrationOptional: 'Optional', registrationRequired: 'Füllen Sie alle Pflichtfelder aus.',
    registrationChanged: 'Das Formular wurde geändert. Gehen Sie zurück und öffnen Sie die Registrierung erneut.',
    registrationFailed: 'Die Registrierung konnte nicht gesendet werden. Bitte versuchen Sie es erneut.',
    onsite: 'Nur vor Ort', online: 'Nur online', hybrid: 'Online und vor Ort', joinOnline: 'Online teilnehmen',
    beforeOnlineText: 'Sehen Sie sich das Programm an und finden Sie die Links zur Online-Teilnahme.',
    liveOnlineText: 'Sehen Sie, was gerade läuft, und nehmen Sie online teil.',
    agenda: 'Programm', explore: 'Orte', materials: 'Materialien', organiser: 'Organisation',
    attendees: 'Teilnehmende', international: 'internationale Gäste', day: 'Mittwoch, 12. Mai 2027',
    happening: 'Jetzt im Programm', upNext: 'Als Nächstes', allSessions: 'Gesamtes Programm',
    chooseBreakout: 'Wählen Sie Ihre parallele Session', location: 'Orientierung vor Ort', eventInfo: 'Veranstaltungsdetails',
    viewMap: 'Karte öffnen', downloadFloorPlan: 'Grundriss herunterladen (PDF)', mapMissing: 'Der Veranstalter ergänzt den Grundriss.',
    floorPlanFirstPage: 'Grundriss, erste Seite', floorPlanLoading: 'Grundrissvorschau wird geladen…', floorPlanUnavailable: 'Keine Vorschau verfügbar. Laden Sie den Grundriss als PDF herunter.',
    afterEvent: 'Veranstaltungsmaterialien', noMaterials: 'Präsentationen und Fotos werden nach der Veranstaltung hier bereitgestellt.',
    materialDownload: 'Herunterladen', materialDownloadError: 'Die Datei konnte nicht heruntergeladen werden. Lade die Veranstaltungsseite neu und versuche es erneut.',
    before: 'Vor der Veranstaltung', live: 'Live-Demo', after: 'Nach der Veranstaltung', preview: 'Vorschaumodus',
    updated: 'Aktualisierung', latest: 'Die aktuellen Informationen werden automatisch angezeigt.',
    openOrganiser: 'Organisationsbereich', demoData: 'Beispieldaten',
    classicLook: 'Klassisches Design', modernLook: 'Modernes Design',
    discoverEvents: 'Finden Sie Ihr nächstes Event', discoverEventsIntro: 'Entdecken Sie die Termine und finden Sie alles Wichtige zu Ihrem Event.',
    eventFeed: 'Eventliste anzeigen', monthGrid: 'Monatskalender anzeigen',
    browseByDate: 'Nach Datum suchen', allDates: 'Alle Termine',
    beforeTitle: 'Alles Wichtige für den Veranstaltungstag', beforeText: 'Sehen Sie sich das Programm an und planen Sie Ihren Weg.',
    liveTitle: 'Willkommen bei {event}', liveText: 'Entdecken Sie das aktuelle Programm und finden Sie den nächsten Raum.',
    liveQa: 'Live-Fragerunde', noLiveQa: 'Keine Live-Fragerunde', closeLiveQa: 'Live-Fragerunde schließen',
    noUpcoming: 'Es sind keine weiteren Sessions geplant.', sessionsLabel: 'Sessions', eventTeam: 'Veranstaltungsteam',
    eventTeamNoEmail: 'Es wurde noch keine Kontakt-E-Mail-Adresse angegeben.', eventTeamClose: 'Veranstaltungsteam schließen',
    afterTitle: 'Vielen Dank für Ihre Teilnahme', afterText: 'Die Materialien bleiben hier für den späteren Zugriff verfügbar.',
    feedback: 'Feedback', feedbackMessage: 'Ihr Feedback', feedbackSubmit: 'Feedback veröffentlichen',
    feedbackPublicNotice: 'Ihr Feedback ist öffentlich. Geben Sie keine Namen, E-Mail-Adressen oder anderen persönlichen Daten an.',
    feedbackInvalidLink: 'Dieser Einladungslink ist ungültig oder wurde bereits verwendet.',
    feedbackEmptyMessage: 'Geben Sie vor dem Veröffentlichen Feedback ein.', feedbackPosted: 'Vielen Dank. Ihr Feedback ist jetzt öffentlich.',
    feedbackSubmitFailed: 'Das Feedback konnte nicht veröffentlicht werden. Versuchen Sie es erneut.',
    feedbackLoadFailed: 'Das Feedback konnte nicht vollständig geladen werden. Öffnen Sie diesen Bereich erneut.',
    feedbackLoading: 'Feedback wird geladen…', feedbackNone: 'Es wurde noch kein Feedback veröffentlicht.',
    room: 'Raum', speaker: 'Referent:in', details: 'Details',
    speakerProfileLink: 'Profil besuchen', closeSpeakerProfile: 'Profil schließen',
    speakerProfileEmpty: 'Es sind noch keine weiteren Informationen zur referierenden Person verfügbar.',
    save: 'Änderungen veröffentlichen', saved: 'Änderungen veröffentlicht', reset: 'Beispieldaten zurücksetzen',
    eventSetup: 'Veranstaltung einrichten', agendaSetup: 'Programm & Referierende', roomsSetup: 'Räume & Karten', contentSetup: 'Materialien & Updates',
    eventName: 'Veranstaltungsname', dateLabel: 'Veranstaltungsdatum', eventDescription: 'Beschreibung',
    language: 'Inhaltssprache', enabledLanguages: 'Sprachen für Teilnehmende',
    addSession: 'Programmpunkt hinzufügen', addRoom: 'Raum hinzufügen', addMaterial: 'Material hinzufügen',
    session: 'Session', starts: 'Beginn', ends: 'Ende', selectRoom: 'Raum auswählen',
    roomName: 'Raumname', building: 'Gebäude', floor: 'Stockwerk', equipment: 'Technische Ausstattung (nur Organisation)',
    mapLink: 'Grundriss- / Kartenlink', mapImage: 'URL des Grundrissbildes', speakerName: 'Name der referierenden Person',
    title: 'Titel', link: 'Materiallink', announcement: 'Update für Teilnehmende',
    announcePlaceholder: 'Kurzes Update für Teilnehmende eingeben…', adminGate: 'Zugang für Organisation',
    accessCode: 'Demo-Zugangscode', enter: 'Weiter', cancel: 'Abbrechen', back: 'Zurück zur Teilnehmendenansicht',
    adminNotice: 'Demo-Organisationsansicht. Schützen Sie diesen Bereich und Ausstattungsdaten in der Produktion durch authentifizierten Admin-Zugang.',
    floorPlanThumbnailUnavailable: 'Grundrissvorschau nicht verfügbar.',
    enlargeFloorPlan: 'Grundriss vergrößern', closeFloorPlan: 'Schließen',
    remove: 'Entfernen', languageHelp: 'Titel und Beschreibung in jeder aktivierten Sprache eingeben.',
    noSessions: 'Noch keine Programmpunkte. Fügen Sie das Programm im Organisationsbereich hinzu.',
    resetConfirm: 'Lokale TECH FORWARD-Beispieldaten zurücksetzen?',
    storageNote: 'Demoänderungen werden in diesem Browser gespeichert und zwischen offenen Tabs auf diesem Gerät synchronisiert.',
  },
}

export const seedEvent: EventData = {
  title: 'TECH FORWARD',
  date: '2027-05-12',
  attendees: 200,
  internationalGuests: 30,
  organizers: 'Alexandra Kostelnikova · Robert Ondejka',
  description: {
    en: 'One place for the programme, rooms and resources. Explore ideas, meet colleagues and find your way through TECH FORWARD.',
    sk: 'Program, miestnosti a materiály na jednom mieste. Objavujte nápady, stretnite kolegov a zorientujte sa na TECH FORWARD.',
    de: 'Programm, Räume und Materialien an einem Ort. Entdecken Sie Ideen, treffen Sie Kolleg:innen und finden Sie sich bei TECH FORWARD zurecht.',
  },
  languages: ['en', 'sk', 'de'],
  rooms: [
    { id: 'aurel', name: 'BCT1 Aurel', building: 'Building 1 · BCT1', floor: 'Floor to be confirmed', equipment: 'To be confirmed by the event team', mapUrl: '', floorPlanImageUrl: '' },
    { id: 'congress', name: 'Congress Hall', building: 'Building to be confirmed', floor: 'Floor to be confirmed', equipment: 'To be confirmed by the event team', mapUrl: '', floorPlanImageUrl: '' },
    { id: 'g031', name: 'G.0.31', building: 'Building to be confirmed', floor: 'Ground floor', equipment: 'To be confirmed by the event team', mapUrl: '', floorPlanImageUrl: '' },
    { id: 'canteen', name: 'BCT2 Canteen Platz', building: 'Building 2 · BCT2', floor: 'Floor to be confirmed', equipment: 'To be confirmed by the event team', mapUrl: '', floorPlanImageUrl: '' },
  ],
  sessions: [
    { id: 'main', title: { en: 'Main programme', sk: 'Hlavný program', de: 'Hauptprogramm' }, start: '09:00', end: '11:00', roomId: 'aurel', speaker: '', description: { en: 'The main TECH FORWARD programme.', sk: 'Hlavný program podujatia TECH FORWARD.', de: 'Das Hauptprogramm von TECH FORWARD.' }, type: 'main' },
    { id: 'breakout-one', title: { en: 'Breakout room session 1', sk: 'Paralelná sekcia 1', de: 'Parallele Session 1' }, start: '11:00', end: '12:00', roomId: 'congress', speaker: '', description: { en: 'A breakout session. Session topic and speaker to be confirmed.', sk: 'Paralelná sekcia. Téma a rečník budú potvrdení.', de: 'Parallele Session. Thema und Referent:in werden noch bekannt gegeben.' }, type: 'breakout' },
    { id: 'breakout-two', title: { en: 'Breakout room session 2', sk: 'Paralelná sekcia 2', de: 'Parallele Session 2' }, start: '11:00', end: '12:00', roomId: 'g031', speaker: '', description: { en: 'A breakout session. Session topic and speaker to be confirmed.', sk: 'Paralelná sekcia. Téma a rečník budú potvrdení.', de: 'Parallele Session. Thema und Referent:in werden noch bekannt gegeben.' }, type: 'breakout' },
    { id: 'lunch', title: { en: 'Lunch break', sk: 'Obedová prestávka', de: 'Mittagspause' }, start: '12:00', end: '13:00', roomId: 'canteen', speaker: '', description: { en: 'Lunch and informal conversations.', sk: 'Obed a neformálne rozhovory.', de: 'Mittagessen und informeller Austausch.' }, type: 'lunch' },
  ],
  materials: [],
  announcement: { en: '', sk: '', de: '' },
  announcementVersion: 0,
}

export function loadEvent(): EventData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? { ...seedEvent, ...JSON.parse(saved) } : seedEvent
  } catch {
    return seedEvent
  }
}
