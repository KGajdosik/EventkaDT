# EventkaDT MVP

A mobile-first event companion prototype with an attendee agenda and an organiser workspace.

## Run locally

Use Node.js 24.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. The organiser demo access code is `EventkaDT` (case-sensitive).

Attendees start on the event list. Select an event to see its agenda, location guide, materials and updates.
The Agenda highlights the next sessions above the full timeline. Select a session card to see its description and, if provided, its speaker.

## Organiser workspace

- Create events from **Add new Event** by entering an event name and date.
- Use **List of Events** to open and manage existing events.
- Configure each event independently: event details and languages, agenda sessions and speakers, rooms and maps, materials, and attendee updates.
- Choose **On-site only**, **Online only**, or **Online and on-site** in Event setup. For each agenda session, set a room, an HTTPS meeting link (such as Microsoft Teams or Zoom), or both, depending on the format. Attendees click **Join online** on the agenda. Use only meeting links intended for attendees: they are visible without signing in.
- In **Rooms & maps**, link to a floor plan or upload a JPEG, PNG, WebP or PDF file up to 1 MB per room. Uploading replaces the floor-plan image URL, not the separate map link. In **Explore**, attendees can view uploaded images and the first page of uploaded PDFs inline, or download the full PDF.
- In shared mode, select **Save event** to publish edits. Newly created events appear on the attendee list immediately. In local demo mode, edits save in the browser as you make them.

## Shared backend (Supabase)

1. In your Supabase project's SQL Editor, run the files in [`supabase/migrations`](./supabase/migrations) in filename order, or apply them with an already-linked Supabase CLI. The second migration seeds TECH FORWARD. Browser-local events are not imported.
2. In the Supabase Vault dashboard, create a secret named `eventkadt_organiser_demo_code` with the agreed demo code (`EventkaDT`). This server-side value is required to open the organiser workspace or make changes. Do not put the Vault secret or a service-role key in the frontend.
3. Copy [`.env.example`](./.env.example) to `.env.local` and set `VITE_SUPABASE_URL` to the project URL and `VITE_SUPABASE_PUBLISHABLE_KEY` to the project's publishable API key. Restart Vite. With neither variable set, the app runs in local demo mode.
4. For GitHub Pages, add the same two values as **repository variables** under **Settings → Secrets and variables → Actions → Variables**. Then run the Pages workflow again so the build picks up the values.

Attendees can read shared events without signing in; organiser-only equipment notes are omitted from public responses. Attendee pages refresh shared data every 30 seconds. Verify the setup by creating an event, saving edits, and opening the attendee list in a separate browser.

On an existing Supabase project, apply [`20261128210000_event_attendance.sql`](./supabase/migrations/20261128210000_event_attendance.sql) before deploying the frontend with attendance formats. Existing events default to on-site.

## Included demo data

- TECH FORWARD · 12 May 2027
- About 200 attendees, including 30 international guests
- Main programme, two parallel breakouts and lunch
- Slovak, English and German attendee language options

## Demo boundaries

GitHub Pages hosts the frontend only. In shared mode, anyone who knows the demo code can manage all events; there are no individual accounts or role assignments. Use demo data only, not confidential or personal information. For production, replace the shared code with individual organiser accounts and role-based permissions.
