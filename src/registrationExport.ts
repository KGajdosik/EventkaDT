import type { Registration } from './data'

export async function registrationWorkbook(entries: Registration[]) {
  const headers = ['Registration ID', 'Submitted at', 'Event date', 'Booking status']
  const usedHeaders = new Set(headers.map(header => header.toLowerCase()))
  const answerColumns = new Map<string, number>()

  const rows = entries.map(entry => {
    const row = [entry.id, entry.submittedAt, entry.date ?? '', entry.status ?? '']
    const occurrences = new Map<string, number>()
    for (const { label, value } of entry.answers) {
      const occurrence = (occurrences.get(label) ?? 0) + 1
      occurrences.set(label, occurrence)
      const key = JSON.stringify([label, occurrence])
      let column = answerColumns.get(key)
      if (column === undefined) {
        let header = label
        let suffix = 2
        while (usedHeaders.has(header.toLowerCase())) header = `${label} (${suffix++})`
        column = headers.length
        answerColumns.set(key, column)
        usedHeaders.add(header.toLowerCase())
        headers.push(header)
      }
      row[column] = value
    }
    return row
  })

  const { default: writeWorkbook } = await import('write-excel-file/browser')
  return writeWorkbook([
    headers.map(value => ({ value, type: String, fontWeight: 'bold' })),
    ...rows.map(row => headers.map((_, column) => ({ value: row[column] ?? '', type: String }))),
  ], {
    sheet: 'Registrations',
    stickyRowsCount: 1,
    columns: headers.map(header => ({ width: Math.min(42, Math.max(24, header.length + 2)) })),
  })
}
