# EventkaDT MVP

A mobile-first event companion prototype with an attendee agenda and an organiser workspace.

## Run locally

Use Node.js 24.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. The organiser demo access code is `EventkaDT` (case-sensitive).

The app opens with the modern Telekom look: a date-based event feed with a compact calendar, a split event overview, and an organiser dashboard with quick links to setup sections. Select a highlighted calendar date to filter the feed, or **All dates** to see the whole month. On wider screens, the calendar sits to the left of the feed and **Show month grid** opens the full calendar. Select **Classic look** in the header to restore the previous layouts, or **Modern look** to switch back. The choice is remembered in the current browser and does not change event data.

Attendees start on the event calendar. Browse with the arrows or select a month, enter a year, and choose **Go** to jump directly. Each event appears by name on all its scheduled dates and keeps the same color. On phones, dates are shown as a list for the selected month. Select an event to see its agenda, location guide, materials and updates.
The Agenda highlights the next sessions above the full timeline. Select a session card to see its description and speaker. Select the speaker's name to open their profile, which shows any bio, photo, or profile link the organiser has added.

In the attendee event details, choose **Share event** to display the QR code, download it as an SVG, or copy the direct link. In shared mode, the link opens that event for anyone who receives it. Local demo links only work where the demo and the event are available.

Select **Ask the assistant** below **No Photo QR** for help with the app, registration, Live Q&A, and the selected event’s public schedule and rooms. Use **Assistant language** to choose Slovak, English, or German independently of the rest of the app. The assistant uses the browser’s on-device Prompt API when it supports the selected language; otherwise it uses the built-in guide in that language. The browser may need to download its model first. Questions are not sent to a server. Switching events or choosing a different assistant language clears the conversation. Verify AI answers against the event details.

## Organiser workspace

- Create events from **Add new Event** by entering an event name and date.
- Use **List of Events** to open and manage existing events. **Upcoming events** includes today and sorts by the next scheduled date, earliest first. An event moves to **Past events** once all its dates have passed; past events are sorted by their last scheduled date, earliest first.
- Configure each event independently: event details and languages, agenda sessions and speakers, rooms and maps, materials, and attendee updates.
- In the general event settings, use **Add organiser** to add names and optional email addresses. Attendees can open **Event team ↗** to see and email the contacts. Only enter addresses intended to be public.
- In **Agenda & speakers**, add a speaker name and optionally a bio, an HTTPS profile link (such as LinkedIn), and a JPEG, PNG or WebP photo up to 10 MB per session. Photos are resized to thumbnails. Speaker information is visible to anyone who can view the event.
- Choose **On-site only**, **Online only**, or **Online and on-site** in Event setup. For each agenda session, set a room, an HTTPS meeting link (such as Microsoft Teams or Zoom), or both, depending on the format. Attendees click **Join online** on the agenda. Use only meeting links intended for attendees: they are visible without signing in.
- Under **Event dates**, add each offering of the event. Give dates optional labels (such as “English session”) and set a capacity or leave it blank for unlimited seats. Dates share the same agenda. A date with active bookings cannot be removed or moved.
- Under **Registration form**, select **Add form field**. Choose short text, email, checkbox, or single choice, and mark fields required or optional. Enter each single-choice option on a separate line. Registration opens when a valid field is saved. The form collects a booking email, using the first required email field if configured.
- The **Before event** banner shows **Register** when at least one valid registration field is configured, and **Register via Eventilo** when the optional **Eventilo registration URL** in general event settings contains a valid HTTPS link. Configure either or both; if neither is configured, neither button appears. Use a public Eventilo link intended for attendees.
- In **Organiser workspace → Details**, set the optional **Live Q&A URL** to an HTTPS attendee link for Slido or Telekom Vote. In **Live demo**, the **Live Q&A** button opens that link. If the field is blank, clicking the button opens a **No live Q&A** popup. The Agenda tab remains available.
- Attendees who register through the built-in form choose a date. A full date offers a waitlist. Attendees save their private booking code to check their status or cancel. When a seat opens, the next booking on that date’s waitlist is promoted. The shared backend queues a promotion email, but no sender is configured and **no emails are sent**.
- Use **View registrations** in Event setup to see submissions and booking statuses. Browser-only mode stores test bookings on the same device and does not queue emails. In shared mode, anyone with the organiser demo code can read submitted answers: **use test data only**. Booking does not change the manually configured attendee totals.
- **After event → Feedback** is read-only. Recipients can post one public message through their private invitation link. Names and email addresses are not displayed with feedback; recipients should not include personal information in their comments.
- In **Event setup → Feedback requests**, enter up to 50 recipient email addresses per send and choose **Send feedback requests**. Shared mode sends the same email text separately to each address with its own single-use link. The organiser supplies the list; it is not taken from registrations. Browser-only mode cannot send invitations.
- Use **Download Excel** in **Registrations** to export the latest submissions for that event as an `.xlsx` file, including event dates, booking statuses, and all submitted answers. Private booking codes are not exported.
- In **Rooms & maps**, link to a floor plan image or upload a JPEG, PNG, WebP or PDF file up to 1 MB per room. Uploading replaces the floor-plan image URL, not the separate map link. The **Location guide** shows thumbnails of configured images and first pages of uploaded PDFs. In **Explore**, attendees can see larger previews and download the full PDF.
- In the Modern look, attendees can select a floor-plan preview in **Agenda → Location guide** or **Explore** to enlarge it. PDF previews show the first page, with the full file available to download.
- In **Materials & updates**, add a material, choose its type, and upload a file, enter a link, or provide both. Accepted extensions are listed under the picker: slides include PowerPoint, Keynote, ODP and PDF; photos include JPEG, PNG, WebP and HEIC; guides include PDF, Word, ODT, RTF and text; and **Other** also accepts common spreadsheets, ZIP archives, audio and video. Files can be up to 10 MB each, with up to 20 MB of new uploads per shared save. Pick a new file to replace it, or remove just the file to keep the link. Shared files become publicly downloadable in **Materials** after **Save event**; local files stay in the current browser.
- In shared mode, select **Save event** to publish edits. Newly created events appear on the attendee list immediately. In local demo mode, edits save in the browser as you make them.

## Shared backend (Supabase)

1. In your Supabase project's SQL Editor, run the files in [`supabase/migrations`](./supabase/migrations) in filename order, or apply them with an already-linked Supabase CLI. The second migration seeds TECH FORWARD. Browser-local events are not imported.
2. In the Supabase Vault dashboard, create a secret named `eventkadt_organiser_demo_code` with the agreed demo code (`EventkaDT`). This server-side value is required to open the organiser workspace or make changes. Do not put the Vault secret or a service-role key in the frontend.
3. Copy [`.env.example`](./.env.example) to `.env.local` and set `VITE_SUPABASE_URL` to the project URL and `VITE_SUPABASE_PUBLISHABLE_KEY` to the project's publishable API key. Restart Vite. With neither variable set, the app runs in local demo mode.
4. For GitHub Pages, add the same two values as **repository variables** under **Settings → Secrets and variables → Actions → Variables**. Then run the Pages workflow again so the build picks up the values.

Attendees can read shared events without signing in; organiser-only equipment notes are omitted from public responses. Attendee pages refresh shared data every 30 seconds. Verify the setup by creating an event, saving edits, and opening the attendee list in a separate browser.

On an existing Supabase project, apply pending migrations in filename order before deploying the frontend, including [registration](./supabase/migrations/20261128213000_event_registration.sql) and [dated bookings](./supabase/migrations/20261128215000_dated_bookings.sql). Existing events keep their original date, with unlimited capacity until configured. Earlier submissions without a booking date remain visible to organisers but are not counted against any date or given a cancellation code.

Apply the [material uploads migration](./supabase/migrations/20261128220000_material_uploads.sql) before deploying a frontend with file uploads. Existing material links keep working.

Apply the [Eventilo migration](./supabase/migrations/20261128221000_eventilo_registration.sql) before deploying the Eventilo registration option so attendees can receive the saved link.

Apply the [organiser contacts migration](./supabase/migrations/20261128222000_organiser_contacts.sql) before deploying the event team contact feature. Existing organiser names are kept and start without email addresses.

Apply the [Live Q&A migration](./supabase/migrations/20261129110000_live_qa.sql) before deploying Live Q&A so attendees can receive the saved link.

Before deploying event feedback, apply the [event feedback migration](./supabase/migrations/20261129022500_event_feedback.sql). Set these Supabase Edge Function secrets (do not put them in the frontend or commit them):

- `FEEDBACK_APP_URL`: the public HTTPS app URL, including its base path (for example `https://kgajdosik.github.io/EventkaDT/`).
- `FEEDBACK_TOKEN_SECRET`: a randomly generated, 64-character hexadecimal secret. Keep this value stable across deployments so a recipient gets the same link if invited again.

Deploy with `supabase functions deploy send-feedback-invitations --no-verify-jwt` before deploying the frontend. The function checks the existing organiser code before issuing links. In **Event setup → Feedback requests**, enter the recipients and select **Prepare email drafts**. Open and send each prefilled draft in your default email app. Each draft has one recipient and a private, single-use link. Preparing drafts does not send anything, and no Resend account or verified sender is required. No recipient addresses are stored by the feedback database.

If the organiser cannot reach the feedback email service, check that `send-feedback-invitations` is deployed to the same Supabase project as the frontend and that `FEEDBACK_APP_URL` matches the live app's origin and base path.

## Included demo data

- TECH FORWARD · 12 May 2027
- About 200 attendees, including 30 international guests
- Main programme, two parallel breakouts and lunch
- Slovak, English and German attendee language options

## Demo boundaries

GitHub Pages hosts the frontend only. In shared mode, anyone who knows the demo code can manage all events; there are no individual accounts or role assignments. Use demo data only, not confidential or personal information. For production, replace the shared code with individual organiser accounts and role-based permissions.
