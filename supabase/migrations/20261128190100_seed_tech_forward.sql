insert into public.eventkadt_events (id, event) values ('event-default', $event$
{
  "title": "TECH FORWARD",
  "date": "2027-05-12",
  "attendees": 200,
  "internationalGuests": 30,
  "organizers": "Alexandra Kostelnikova · Robert Ondejka",
  "description": {
    "en": "One place for the programme, rooms and resources. Explore ideas, meet colleagues and find your way through TECH FORWARD.",
    "sk": "Program, miestnosti a materiály na jednom mieste. Objavujte nápady, stretnite kolegov a zorientujte sa na TECH FORWARD.",
    "de": "Programm, Räume und Materialien an einem Ort. Entdecken Sie Ideen, treffen Sie Kolleg:innen und finden Sie sich bei TECH FORWARD zurecht."
  },
  "languages": ["en", "sk", "de"],
  "rooms": [
    {"id":"aurel","name":"BCT1 Aurel","building":"Building 1 · BCT1","floor":"Floor to be confirmed","equipment":"To be confirmed by the event team","mapUrl":"","floorPlanImageUrl":""},
    {"id":"congress","name":"Congress Hall","building":"Building to be confirmed","floor":"Floor to be confirmed","equipment":"To be confirmed by the event team","mapUrl":"","floorPlanImageUrl":""},
    {"id":"g031","name":"G.0.31","building":"Building to be confirmed","floor":"Ground floor","equipment":"To be confirmed by the event team","mapUrl":"","floorPlanImageUrl":""},
    {"id":"canteen","name":"BCT2 Canteen Platz","building":"Building 2 · BCT2","floor":"Floor to be confirmed","equipment":"To be confirmed by the event team","mapUrl":"","floorPlanImageUrl":""}
  ],
  "sessions": [
    {"id":"main","title":{"en":"Main programme","sk":"Hlavný program","de":"Hauptprogramm"},"start":"09:00","end":"11:00","roomId":"aurel","speaker":"","description":{"en":"The main TECH FORWARD programme.","sk":"Hlavný program podujatia TECH FORWARD.","de":"Das Hauptprogramm von TECH FORWARD."},"type":"main"},
    {"id":"breakout-one","title":{"en":"Breakout room session 1","sk":"Paralelná sekcia 1","de":"Parallele Session 1"},"start":"11:00","end":"12:00","roomId":"congress","speaker":"","description":{"en":"A breakout session. Session topic and speaker to be confirmed.","sk":"Paralelná sekcia. Téma a rečník budú potvrdení.","de":"Parallele Session. Thema und Referent:in werden noch bekannt gegeben."},"type":"breakout"},
    {"id":"breakout-two","title":{"en":"Breakout room session 2","sk":"Paralelná sekcia 2","de":"Parallele Session 2"},"start":"11:00","end":"12:00","roomId":"g031","speaker":"","description":{"en":"A breakout session. Session topic and speaker to be confirmed.","sk":"Paralelná sekcia. Téma a rečník budú potvrdení.","de":"Parallele Session. Thema und Referent:in werden noch bekannt gegeben."},"type":"breakout"},
    {"id":"lunch","title":{"en":"Lunch break","sk":"Obedová prestávka","de":"Mittagspause"},"start":"12:00","end":"13:00","roomId":"canteen","speaker":"","description":{"en":"Lunch and informal conversations.","sk":"Obed a neformálne rozhovory.","de":"Mittagessen und informeller Austausch."},"type":"lunch"}
  ],
  "materials": [],
  "announcement": {"en":"","sk":"","de":""},
  "announcementVersion": 0
}
$event$::jsonb);
