import { ui } from './data'
import type { Lang } from './data'

export const assistantLanguages: Lang[] = ['sk', 'en', 'de']
export const helpTopics = ['agenda', 'rooms', 'register', 'qa'] as const

export const assistantText = {
  en: {
    launcher: 'Ask the assistant', title: 'Attendee assistant', close: 'Close attendee assistant', language: 'Assistant language',
    intro: (name: string) => `Ask about ${name} or how to use EventkaDT.`,
    homeIntro: 'Ask how to use EventkaDT. Open an event for details about its agenda and rooms.',
    suggestions: 'Suggested questions', conversation: 'Conversation', pending: 'Looking up an answer…',
    question: 'Your question', placeholder: 'Ask a question', send: 'Send', ai: 'On-device AI', guide: 'Built-in guide',
    privacy: 'Questions stay on this device. If browser AI is unavailable in your language, the built-in guide answers. Supported browsers may download an AI model. Check AI answers against the event details.',
    topics: { agenda: 'Find the agenda', rooms: 'Find a room', register: 'Register for an event', qa: 'Join Live Q&A' },
    speaker: 'speaker', online: 'Online',
    unknown: 'I don’t have an answer for that. Try asking about a session by name, registration, Live Q&A, or how to find the event team.',
    openEvent: 'Open an event first to ask about its schedule or rooms.',
  },
  sk: {
    launcher: 'Opýtať sa asistenta', title: 'Asistent pre účastníkov', close: 'Zavrieť asistenta', language: 'Jazyk asistenta',
    intro: (name: string) => `Pýtajte sa na podujatie ${name} alebo na používanie EventkaDT.`,
    homeIntro: 'Pýtajte sa na používanie EventkaDT. Otvorte podujatie a zistite viac o jeho programe a miestnostiach.',
    suggestions: 'Navrhované otázky', conversation: 'Konverzácia', pending: 'Hľadám odpoveď…',
    question: 'Vaša otázka', placeholder: 'Položte otázku', send: 'Odoslať', ai: 'AI v zariadení', guide: 'Vstavaný sprievodca',
    privacy: 'Otázky zostávajú v tomto zariadení. Ak AI prehliadača nie je dostupná vo vašom jazyku, odpovie vstavaný sprievodca. Podporované prehliadače môžu stiahnuť model AI. Odpovede AI si overte v detailoch podujatia.',
    topics: { agenda: 'Nájsť program', rooms: 'Nájsť miestnosť', register: 'Registrovať sa na podujatie', qa: 'Pripojiť sa k živým otázkam a odpovediam' },
    speaker: 'rečník', online: 'Online',
    unknown: 'Na túto otázku neviem odpovedať. Skúste sa opýtať na konkrétnu časť programu, registráciu, živé otázky a odpovede alebo kontakt na organizačný tím.',
    openEvent: 'Najprv otvorte podujatie, aby ste sa mohli pýtať na jeho program alebo miestnosti.',
  },
  de: {
    launcher: 'Assistenten fragen', title: 'Assistent für Teilnehmende', close: 'Assistenten schließen', language: 'Sprache des Assistenten',
    intro: (name: string) => `Fragen Sie zu ${name} oder zur Nutzung von EventkaDT.`,
    homeIntro: 'Fragen Sie zur Nutzung von EventkaDT. Öffnen Sie eine Veranstaltung für Details zum Programm und zu den Räumen.',
    suggestions: 'Vorgeschlagene Fragen', conversation: 'Unterhaltung', pending: 'Antwort wird gesucht…',
    question: 'Ihre Frage', placeholder: 'Frage stellen', send: 'Senden', ai: 'KI auf diesem Gerät', guide: 'Integrierter Leitfaden',
    privacy: 'Fragen bleiben auf diesem Gerät. Ist Browser-KI in Ihrer Sprache nicht verfügbar, antwortet der integrierte Leitfaden. Unterstützte Browser können ein KI-Modell herunterladen. Prüfen Sie KI-Antworten anhand der Veranstaltungsdetails.',
    topics: { agenda: 'Programm finden', rooms: 'Raum finden', register: 'Für eine Veranstaltung anmelden', qa: 'An der Live-Fragerunde teilnehmen' },
    speaker: 'Vortragende', online: 'Online',
    unknown: 'Darauf habe ich keine Antwort. Fragen Sie nach einem Programmpunkt, der Anmeldung, der Live-Fragerunde oder dem Veranstaltungsteam.',
    openEvent: 'Öffnen Sie zuerst eine Veranstaltung, um nach ihrem Programm oder ihren Räumen zu fragen.',
  },
}

type GuideTopic = typeof helpTopics[number] | 'events' | 'materials' | 'feedback' | 'team' | 'share' | 'photo'
export type Topic = typeof helpTopics[number]
type Guide = Record<GuideTopic, string> & { online: string; noRegistration: string; noQa: string }

export const guideText: Record<Lang, (labels: typeof ui[Lang]) => Guide> = {
  en: t => ({
    events: 'Go to the Events page, choose a date in the calendar, then select an event to open its details.',
    agenda: `Open the event and choose “${t.agenda}”. Select a session to see its time, location and speaker, when provided.`,
    rooms: `Open “${t.explore}” to see rooms, buildings and any available floor plans. You can also find “${t.location}” in the agenda.`,
    online: 'This event is online. Open a session in the agenda and use its online join link if one is listed.',
    register: `Choose “${t.before}”, then “${t.register}” or “${t.registerViaEventilo}” if shown. Keep your booking code if you receive one.`,
    noRegistration: 'This event does not currently list a registration option. Check with the event team for details.',
    qa: `Choose “${t.live}”, then “${t.liveQa}”. If no link is configured, a message will appear.`,
    noQa: 'No live Q&A link has been configured for this event.',
    materials: `Choose “${t.materials}” to find any slides, photos or other resources shared by the organiser.`,
    feedback: `Choose “${t.after}”, then “${t.feedback}” to read comments. To post a comment, open the private invitation link sent by the organiser.`,
    team: `Open the agenda and select “${t.eventTeam}” to see organiser contact details, if provided.`,
    share: `Choose “${t.shareEvent}” on the event page to copy its link or show its QR code.`,
    photo: 'Select No Photo QR to display a badge indicating that you do not want to be photographed.',
  }),
  sk: t => ({
    events: 'Na stránke podujatí vyberte dátum v kalendári a potom otvorte požadované podujatie.',
    agenda: `Otvorte podujatie a vyberte „${t.agenda}“. Po výbere bodu programu uvidíte jeho čas, miesto a meno rečníka, ak sú uvedené.`,
    rooms: `V časti „${t.explore}“ nájdete miestnosti, budovy a dostupné pôdorysy. V programe nájdete aj „${t.location}“.`,
    online: 'Toto podujatie prebieha online. Otvorte bod programu a použite odkaz na pripojenie, ak je uvedený.',
    register: `Vyberte „${t.before}“ a potom „${t.register}“ alebo „${t.registerViaEventilo}“, ak sú dostupné. Ak dostanete rezervačný kód, uschovajte si ho.`,
    noRegistration: 'Pre toto podujatie momentálne nie je uvedená možnosť registrácie. Obráťte sa na organizačný tím.',
    qa: `Vyberte „${t.live}“ a potom „${t.liveQa}“. Ak odkaz nie je nastavený, zobrazí sa upozornenie.`,
    noQa: 'Pre toto podujatie nie je nastavený odkaz na živé otázky a odpovede.',
    materials: `V časti „${t.materials}“ nájdete prezentácie, fotografie a ďalšie materiály zdieľané organizátorom.`,
    feedback: `Príspevky si môžete prečítať v časti „${t.after}“ → „${t.feedback}“. Na pridanie príspevku použite súkromný odkaz z pozvánky od organizátora.`,
    team: `V programe vyberte „${t.eventTeam}“. Zobrazia sa kontaktné údaje organizátorov, ak sú uvedené.`,
    share: `Na stránke podujatia vyberte „${t.shareEvent}“ a skopírujte odkaz alebo zobrazte QR kód.`,
    photo: 'Stlačením tlačidla No Photo QR zobrazíte označenie, že si neželáte byť fotografovaní.',
  }),
  de: t => ({
    events: 'Wählen Sie auf der Veranstaltungsübersicht ein Datum im Kalender und öffnen Sie dann die gewünschte Veranstaltung.',
    agenda: `Öffnen Sie die Veranstaltung und wählen Sie „${t.agenda}“. Ein Programmpunkt zeigt Uhrzeit, Ort und Vortragende an, soweit angegeben.`,
    rooms: `Unter „${t.explore}“ finden Sie Räume, Gebäude und verfügbare Grundrisse. Im Programm finden Sie auch „${t.location}“.`,
    online: 'Diese Veranstaltung findet online statt. Öffnen Sie einen Programmpunkt und nutzen Sie den Teilnahmelink, falls vorhanden.',
    register: `Wählen Sie „${t.before}“ und anschließend „${t.register}“ oder „${t.registerViaEventilo}“, falls verfügbar. Bewahren Sie Ihren Buchungscode auf, wenn Sie einen erhalten.`,
    noRegistration: 'Für diese Veranstaltung ist derzeit keine Anmeldemöglichkeit angegeben. Fragen Sie beim Veranstaltungsteam nach.',
    qa: `Wählen Sie „${t.live}“ und anschließend „${t.liveQa}“. Wenn kein Link hinterlegt ist, erscheint ein Hinweis.`,
    noQa: 'Für diese Veranstaltung ist kein Link zur Live-Fragerunde hinterlegt.',
    materials: `Unter „${t.materials}“ finden Sie bereitgestellte Folien, Fotos und weitere Unterlagen.`,
    feedback: `Wählen Sie „${t.after}“ und „${t.feedback}“, um Kommentare zu lesen. Verwenden Sie zum Schreiben den privaten Einladungslink des Veranstaltungsteams.`,
    team: `Wählen Sie im Programm „${t.eventTeam}“, um die hinterlegten Kontaktdaten zu sehen.`,
    share: `Wählen Sie auf der Veranstaltungsseite „${t.shareEvent}“, um den Link zu kopieren oder den QR-Code anzuzeigen.`,
    photo: 'Wählen Sie No Photo QR, um anzuzeigen, dass Sie nicht fotografiert werden möchten.',
  }),
}

export const topicPatterns: Record<GuideTopic, RegExp> = {
  qa: /q\s*&\s*a|slido|telekom vote|fragerunde|otazk\w* a odpoved/,
  photo: /no photo|photograph|fotograf|fotky zakaz/,
  feedback: /feedback|review|comment|spatn\w* vazb|hodnoten|komentar|ruckmeldung|bewertung/,
  register: /registr|booking|waitlist|cancel|prihlas|rezerv|cakat|zrus|anmeld|buchung|warteliste|stornier/,
  share: /share|qr[ -]?(code|kod)|zdiel|teil(?:en|e ich)/,
  team: /contact|organis[ez]er|event team|kontakt|organizator|organizacn|veranstaltungsteam/,
  materials: /material|slides|download|resources|prezentaci|stiahn|podklad|folien|unterlagen|herunterlad/,
  rooms: /room|map|floor plan|venue|location|join online|miestnost|podorys|budov|raum|raume|saal|grundriss|gebaude|etage/,
  agenda: /agenda|session|speaker|schedule|program|recnik|vortrag|zeitplan|ablauf/,
  events: /calendar|find.*event|browse.*event|kalendar|najst.*podujat|veranstaltung.*find/,
}
