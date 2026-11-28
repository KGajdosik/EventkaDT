import { useState } from 'react'
import type { CSSProperties } from 'react'
import { datesOf, ui } from './data'
import type { Lang } from './data'
import type { EventRecord } from './eventBackend'
import './calendar.css'

const locales = { en: 'en-GB', sk: 'sk-SK', de: 'de-DE' }
const eventHues = [327, 261, 192, 154, 28, 355, 222, 75]
const dateKey = (date: Date) => date.toISOString().slice(0, 10)

function todayKey() {
  const now = new Date()
  return dateKey(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())))
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && dateKey(date) === value
}

export default function EventCalendar({ records, lang, month, onMonth, onOpen }: {
  records: EventRecord[]
  lang: Lang
  month: string | null
  onMonth: (month: string) => void
  onOpen: (eventId: string) => void
}) {
  const t = ui[lang]
  const today = todayKey()
  const currentMonth = today.slice(0, 7)
  const byDate = new Map<string, EventRecord[]>()
  const undated: EventRecord[] = []
  for (const record of records) {
    const dates = [...new Set(datesOf(record.event).map(item => item.date).filter(validDate))]
    if (!dates.length) undated.push(record)
    for (const date of dates) {
      const entries = byDate.get(date) ?? []
      entries.push(record)
      byDate.set(date, entries)
    }
  }
  const dates = [...byDate.keys()].sort()
  const nextDate = dates.find(date => date.slice(0, 7) >= currentMonth) ?? dates[dates.length - 1]
  const visibleMonth = month ?? nextDate?.slice(0, 7) ?? currentMonth
  const [visibleYear, visibleMonthNumber] = visibleMonth.split('-')
  const [jumpMonth, setJumpMonth] = useState<string | null>(null)
  const [jumpYear, setJumpYear] = useState<string | null>(null)
  const first = new Date(`${visibleMonth}-01T00:00:00Z`)
  const daysInMonth = new Date(first.getTime())
  daysInMonth.setUTCMonth(first.getUTCMonth() + 1, 0)
  const leading = (first.getUTCDay() + 6) % 7
  const totalCells = Math.ceil((leading + daysInMonth.getUTCDate()) / 7) * 7
  const monthFormat = new Intl.DateTimeFormat(locales[lang], { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const monthNameFormat = new Intl.DateTimeFormat(locales[lang], { month: 'long', timeZone: 'UTC' })
  const dayFormat = new Intl.DateTimeFormat(locales[lang], { dateStyle: 'full', timeZone: 'UTC' })
  const weekdayFormat = new Intl.DateTimeFormat(locales[lang], { weekday: 'short', timeZone: 'UTC' })
  const colors = new Map([...records].sort((a, b) => a.id.localeCompare(b.id)).map((record, index) => [
    record.id, records.length <= eventHues.length ? eventHues[index] : Math.round((327 + index * 360 / records.length) % 360),
  ]))
  const monthDates = dates.filter(date => date.startsWith(`${visibleMonth}-`))

  function changeMonth(value: string) {
    setJumpMonth(null)
    setJumpYear(null)
    onMonth(value)
  }

  function moveMonth(offset: number) {
    const next = new Date(first.getTime())
    next.setUTCMonth(next.getUTCMonth() + offset)
    if (next.getUTCFullYear() >= 1 && next.getUTCFullYear() <= 9999) changeMonth(dateKey(next).slice(0, 7))
  }

  function eventButtons(entries: EventRecord[], date?: string) {
    return entries.map(record => {
      const name = record.event.title || t.calendarUntitled
      return <button key={record.id} type="button" className="calendar-event"
        style={{ '--event-hue': colors.get(record.id) } as CSSProperties}
        aria-label={date ? `${name} — ${dayFormat.format(new Date(`${date}T00:00:00Z`))}` : name}
        onClick={() => onOpen(record.id)}>{name}</button>
    })
  }

  return <section className="event-calendar" aria-labelledby="calendar-month">
    <header className="calendar-header">
      <h2 id="calendar-month" aria-live="polite">{monthFormat.format(first)}</h2>
      <div className="calendar-controls">
        <form className="calendar-jump" onSubmit={event => {
          event.preventDefault()
          const year = String(Number(jumpYear ?? visibleYear)).padStart(4, '0')
          changeMonth(`${year}-${jumpMonth ?? visibleMonthNumber}`)
        }}>
          <label><span className="sr-only">{t.calendarMonth}</span>
            <select className="secondary-button" value={jumpMonth ?? visibleMonthNumber} onChange={event => setJumpMonth(event.target.value)}>
              {Array.from({ length: 12 }, (_, index) => {
                const value = String(index + 1).padStart(2, '0')
                return <option key={value} value={value}>{monthNameFormat.format(new Date(Date.UTC(2024, index, 1)))}</option>
              })}
            </select>
          </label>
          <label><span className="sr-only">{t.calendarYear}</span>
            <input className="secondary-button" type="number" min="1" max="9999" step="1" required
              value={jumpYear ?? String(Number(visibleYear))} onChange={event => setJumpYear(event.target.value)} />
          </label>
          <button type="submit" className="secondary-button">{t.calendarGo}</button>
        </form>
        <button type="button" className="secondary-button" aria-label={t.calendarPrevious} disabled={visibleMonth === '0001-01'} onClick={() => moveMonth(-1)}>‹</button>
        <button type="button" className="secondary-button" onClick={() => changeMonth(currentMonth)}>{t.calendarToday}</button>
        <button type="button" className="secondary-button" aria-label={t.calendarNext} disabled={visibleMonth === '9999-12'} onClick={() => moveMonth(1)}>›</button>
      </div>
    </header>
    <div className="calendar-grid">
      {Array.from({ length: 7 }, (_, index) => <div key={index} className="calendar-weekday">
        {weekdayFormat.format(new Date(Date.UTC(2024, 0, index + 1)))}
      </div>)}
      {Array.from({ length: totalCells }, (_, index) => {
        const day = index - leading + 1
        if (day < 1 || day > daysInMonth.getUTCDate()) return <div key={index} className="calendar-cell calendar-padding" aria-hidden="true" />
        const date = `${visibleMonth}-${String(day).padStart(2, '0')}`
        return <div key={index} className="calendar-cell">
          <time dateTime={date} aria-current={date === today ? 'date' : undefined}>{day}</time>
          {eventButtons(byDate.get(date) ?? [], date)}
        </div>
      })}
    </div>
    <div className="calendar-agenda">
      {monthDates.map(date => <section key={date} className="calendar-agenda-day">
        <h3><time dateTime={date} aria-current={date === today ? 'date' : undefined}>{dayFormat.format(new Date(`${date}T00:00:00Z`))}</time></h3>
        {eventButtons(byDate.get(date) ?? [], date)}
      </section>)}
    </div>
    {monthDates.length === 0 && <p className="calendar-note">{t.calendarEmpty}</p>}
    {undated.length > 0 && <div className="calendar-undated">
      <h3>{t.calendarUndated}</h3>
      {eventButtons(undated)}
    </div>}
  </section>
}
