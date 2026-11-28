import type { EventData } from './data'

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
    if (error.code === 'PT409') throw new Error('This event changed elsewhere. Reopen the organiser workspace before making more changes.')
    if (error.code === 'PT400') throw new Error('The event could not be saved. Check its name, date and details.')
    throw new Error(`Could not load or save shared events (HTTP ${response.status}).`)
  }
  return response.json()
}

export async function listSharedEvents(code: string | null = null): Promise<EventRecord[]> {
  const data = await (code === null ? rpc('eventkadt_list', {}) : rpc('eventkadt_list_for_organisers', { demo_code: code }))
  if (!Array.isArray(data)) throw new Error('The backend did not return an event list.')
  return data as EventRecord[]
}

export async function writeSharedEvent(code: string, record: EventRecord, operation: 'create' | 'update' | 'delete') {
  const data = await rpc('eventkadt_write', {
    demo_code: code,
    operation,
    event_id: record.id,
    expected_revision: record.revision ?? null,
    event_data: operation === 'delete' ? null : record.event,
  })
  return data as EventRecord | null
}
