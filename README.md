# EventkaDT MVP

A mobile-first event companion prototype for the TECH FORWARD challenge. It includes a multilingual attendee experience, agenda and parallel-session navigation, a location guide, materials, a QR share dialog, and a demo organiser workspace.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. The organiser demo access code is `TECHFORWARD`.

## Included demo data

- TECH FORWARD · 12 May 2027
- About 200 attendees, including 30 international guests
- Main programme, two parallel breakouts and lunch using the rooms from the challenge deck
- Slovak, English and German attendee navigation and starter event content
- Editable event information, session details, rooms, map links and floor-plan image URLs
- Room technical-equipment notes appear only in the organiser interface
- Organiser announcements appear as an in-app attendee update

## GitHub Pages

The Vite configuration uses relative asset paths for a project site. The repository includes a GitHub Actions workflow at `.github/workflows/deploy.yml`. In the repository, enable **Settings → Pages → GitHub Actions**. Push to `main` to build and deploy the `dist` directory. The QR code uses the current site URL, so it will point to the public demo after deployment.

## Demo boundaries

This is a static prototype. Event edits are stored in the current browser and synchronized between open tabs on the same device. They do **not** synchronize between different phones or computers. Cross-device live updates need a shared backend (the current product proposal names Supabase) and its credentials/configuration.

The organiser code is visible in the source and is only a demo gate. It does not protect equipment data against someone inspecting browser storage or source files. Do not put confidential room information in this public prototype; production needs authenticated organiser accounts and server-side access controls that keep admin-only fields out of attendee responses.

The challenge deck does not contain actual floor plans, speaker details, equipment inventories, presentations or photos. Add those through the organiser workspace when the event team supplies them. The floor-plan view labels its illustrative guide as not to scale until real maps are added.
