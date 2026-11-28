const MONTHS: Record<string, number> = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
  Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
}

function isOlderThanOneYear(value: string) {
  const match = value.match(/\b(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\b/)
  if (!match || MONTHS[match[2]] === undefined) return false

  const eventDate = new Date(Date.UTC(Number(match[3]), MONTHS[match[2]], Number(match[1]), 12))
  if (Number.isNaN(eventDate.getTime())) return false

  const cutoff = new Date()
  cutoff.setUTCHours(0, 0, 0, 0)
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1)
  return eventDate < cutoff
}

function updateOldEventStyles() {
  document.querySelectorAll<HTMLElement>('.event-record').forEach((record) => {
    const dateText = record.querySelector('.event-record-copy small')?.textContent ?? ''
    record.classList.toggle('old-event', isOlderThanOneYear(dateText))
  })
}

updateOldEventStyles()
new MutationObserver(updateOldEventStyles).observe(document.getElementById('root')!, {
  childList: true,
  subtree: true,
  characterData: true,
})
