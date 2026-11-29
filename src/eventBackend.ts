import { datesOf, validEventDates } from './data'
import type { BookingStatus, EventData, EventDate, Registration, RegistrationField } from './data'
import { fileAsBase64, readLocalMaterialFile } from './materialFiles'

export type EventRecord = { id: string; event: EventData; revision?: number }

const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/+$/, '')
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const sharedEvents = Boolean(url || key)
export const localDemoCode = import.meta.env.VITE_SUPABASE_URL || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  ? undefined
  : 'EventkaDT'

async function rpc(name: string, args: object): Promise<unknown> {
  if (!url || !key) throw new Error('Shared events are not configured. Set both Supabase environment variables.')
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    cache: 'no-store',
  })
  if (!response.ok) {
    const error: { code?: string } = await response.json().catch(() => ({}))
    if (error.code === 'PT401') throw new Error('That demo code is not correct.')
    if (error.code === 'PT503') throw new Error('Organiser access is not configured in Supabase.')
    if (error.code === 'PT409') {
      if (name === 'eventkadt_register') throw new RegistrationFormChangedError()
      throw new Error('This event changed elsewhere. Reopen the organiser workspace before making more changes.')
    }
    if (error.code === 'PT403' && name === 'eventkadt_submit_feedback') throw new FeedbackInvitationInvalidError()
    if (error.code === 'PT404' && name === 'eventkadt_manage_booking') throw new BookingNotFoundError()
    if (error.code === 'PT422' && (name === 'eventkadt_write' || name === 'eventkadt_write_with_materials')) throw new Error('A date with active bookings cannot be removed or changed. Cancel those bookings first.')
    if (error.code === 'PT404' && name === 'eventkadt_material_file') throw new Error('This file is no longer available.')
    if (error.code === 'PT400') throw new Error('The details could not be saved. Check the form and try again.')
    throw new Error(`Could not load or save shared events (HTTP ${response.status}).`)
  }
  return response.json()
}

export async function listSharedEvents(code: string | null = null): Promise<EventRecord[]> {
  const data = await (code === null ? rpc('eventkadt_list', {}) : rpc('eventkadt_list_for_organisers', { demo_code: code }))
  if (!Array.isArray(data)) throw new Error('The backend did not return an event list.')
  return data as EventRecord[]
}

export async function writeSharedEvent(code: string, record: EventRecord, operation: 'create' | 'update' | 'delete', files?: ReadonlyMap<string, File>) {
  const args = {
    demo_code: code,
    operation,
    event_id: record.id,
    expected_revision: record.revision ?? null,
    event_data: operation === 'delete' ? null : record.event,
  }
  const data = files?.size
    ? await rpc('eventkadt_write_with_materials', { ...args, uploads: await Promise.all([...files].map(async ([id, file]) => ({ id, data: await fileAsBase64(file) }))) })
    : await rpc('eventkadt_write', args)
  return data as EventRecord | null
}

export async function readMaterialFile(eventId: string, fileId: string) {
  if (!sharedEvents) return readLocalMaterialFile(fileId)
  const data = await rpc('eventkadt_material_file', { event_id: eventId, file_id: fileId })
  if (typeof data !== 'string' || !data) throw new Error('The server did not return a material file.')
  return new Blob([Uint8Array.from(atob(data), character => character.charCodeAt(0))], { type: 'application/octet-stream' })
}

export class RegistrationFormChangedError extends Error {}
export class BookingNotFoundError extends Error {}
export class FeedbackInvitationInvalidError extends Error {}
export type Booking = { date: string; status: BookingStatus }
export type BookingAvailability = { date: string; confirmed: number }
export type Feedback = { id: string; body: string }
export const feedbackMaxLength = 2000
type LocalRegistration = Registration & { code: string }

const registrationsKey = (eventId: string) => `eventkadt-registrations-v1:${eventId}`

function localRegistrations(eventId: string): LocalRegistration[] {
  const saved = localStorage.getItem(registrationsKey(eventId))
  if (saved === null) return []
  const data: unknown = JSON.parse(saved)
  if (!Array.isArray(data)) throw new Error('Invalid registration list in browser storage.')
  return data as LocalRegistration[]
}

export async function registerForEvent(eventId: string, date: EventDate, fields: RegistrationField[], answers: Record<string, string>, email: string): Promise<Booking & { code: string }> {
  if (sharedEvents) {
    return await rpc('eventkadt_register', { event_id: eventId, event_date: date.date, form_fields: fields, answers, booking_email: email }) as Booking & { code: string }
  }
  const registrations = localRegistrations(eventId)
  promoteLocalBookings([date], registrations)
  const code = crypto.randomUUID()
  const status = date.capacity !== null && registrations.filter(entry => entry.date === date.date && entry.status === 'confirmed').length >= date.capacity ? 'waitlisted' : 'confirmed'
  registrations.push({
    code,
    id: crypto.randomUUID(),
    submittedAt: new Date().toISOString(),
    date: date.date,
    status,
    answers: [
      ...fields.map(field => ({ label: field.label, value: answers[field.id] })),
      ...(fields.some(field => field.type === 'email' && field.required) ? [] : [{ label: 'Booking email', value: email }]),
    ],
  })
  localStorage.setItem(registrationsKey(eventId), JSON.stringify(registrations))
  return { date: date.date, status, code }
}

function promoteLocalBookings(dates: EventDate[], entries: LocalRegistration[]) {
  for (const date of dates) {
    let remaining = date.capacity === null ? Infinity : date.capacity - entries.filter(entry => entry.date === date.date && entry.status === 'confirmed').length
    for (const entry of entries) {
      if (remaining > 0 && entry.date === date.date && entry.status === 'waitlisted') {
        entry.status = 'confirmed'
        remaining--
      }
    }
  }
}

export function checkLocalBookingDates(eventId: string, previous: EventData, next: EventData) {
  const dates = datesOf(next)
  if (JSON.stringify(dates) === JSON.stringify(datesOf(previous))) return
  if (!validEventDates(dates)) throw new Error('Enter distinct event dates and a valid capacity for each date.')
  const entries = localRegistrations(eventId)
  if (entries.some(entry => entry.status && entry.status !== 'cancelled' && !dates.some(date => date.date === entry.date))) {
    throw new Error('A date with active bookings cannot be removed or changed. Cancel those bookings first.')
  }
}

export async function bookingAvailability(eventId: string, dates: EventDate[]): Promise<BookingAvailability[]> {
  if (sharedEvents) return await rpc('eventkadt_booking_availability', { event_id: eventId }) as BookingAvailability[]
  const counts = new Map<string, number>()
  const entries = localRegistrations(eventId)
  promoteLocalBookings(dates, entries)
  for (const entry of entries) {
    if (entry.status === 'confirmed') counts.set(entry.date, (counts.get(entry.date) ?? 0) + 1)
  }
  return [...counts].map(([date, confirmed]) => ({ date, confirmed }))
}

export async function manageBooking(eventId: string, dates: EventDate[], code: string, cancel: boolean): Promise<Booking> {
  if (sharedEvents) return await rpc('eventkadt_manage_booking', { event_id: eventId, booking_code: code, cancel_booking: cancel }) as Booking
  const entries = localRegistrations(eventId)
  const entry = entries.find(item => item.code === code)
  if (!entry) throw new BookingNotFoundError()
  promoteLocalBookings(dates, entries)
  if (cancel && entry.status !== 'cancelled') {
    entry.status = 'cancelled'
    promoteLocalBookings(dates.filter(date => date.date === entry.date), entries)
  }
  localStorage.setItem(registrationsKey(eventId), JSON.stringify(entries))
  return { date: entry.date, status: entry.status }
}

export async function listRegistrations(eventId: string, code: string): Promise<Registration[]> {
  if (!sharedEvents) return localRegistrations(eventId).reverse()
  const data = await rpc('eventkadt_list_registrations', { event_id: eventId, demo_code: code })
  if (!Array.isArray(data)) throw new Error('The backend did not return a registration list.')
  return data as Registration[]
}

export async function listFeedback(eventId: string): Promise<Feedback[]> {
  if (!sharedEvents) return []
  const data = await rpc('eventkadt_list_feedback', { event_id: eventId })
  if (!Array.isArray(data)) throw new Error('The backend did not return feedback.')
  return data as Feedback[]
}

export async function submitInvitedFeedback(eventId: string, token: string, text: string) {
  const body = text.trim()
  if (!body || body.length > feedbackMaxLength) throw new Error('Invalid feedback length.')
  const saved = await rpc('eventkadt_submit_feedback', { event_id: eventId, invitation_token: token, feedback_body: body })
  if (saved !== true) throw new Error('The backend did not confirm the feedback was saved.')
}

type FeedbackDraft = { email: string; subject: string; text: string }

function isFeedbackDraft(value: unknown): value is FeedbackDraft {
  return !!value && typeof value === 'object'
    && 'email' in value && typeof value.email === 'string'
    && 'subject' in value && typeof value.subject === 'string'
    && 'text' in value && typeof value.text === 'string'
}

export async function prepareFeedbackDrafts(eventId: string, organiserCode: string, emails: string[]) {
  if (!url || !key) throw new Error('Preparing invitations requires the shared event backend.')
  let response: Response
  try {
    response = await fetch(`${url}/functions/v1/send-feedback-invitations`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      // Older function deployments reject draft requests instead of sending email.
      body: JSON.stringify({ eventId, organiserCode, draftRecipients: emails, mode: 'drafts' }),
    })
  } catch (error) {
    if (!(error instanceof TypeError)) throw error
    throw new Error('Could not reach the feedback invitation service. Check your connection and the Supabase function deployment.')
  }
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error(`Unexpected response from the feedback email service (HTTP ${response.status}).`)
  }
  const data: { drafts?: unknown; skipped?: unknown; error?: unknown; code?: unknown } = await response.json()
  if (response.status === 404 && data.code === 'NOT_FOUND') {
    throw new Error('The feedback email function has not been deployed to Supabase.')
  }
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : `Could not prepare invitations (HTTP ${response.status}).`)
  if (!Array.isArray(data.drafts) || !data.drafts.every(isFeedbackDraft) || typeof data.skipped !== 'number') {
    throw new Error('The invitation service did not return email drafts. Check that the latest Supabase function is deployed.')
  }
  return { drafts: data.drafts, skipped: data.skipped }
}
