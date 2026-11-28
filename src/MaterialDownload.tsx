import { useState } from 'react'
import type { MaterialFile } from './data'
import { readMaterialFile } from './eventBackend'

export default function MaterialDownload({ eventId, file, label, failure }: {
  eventId: string
  file: MaterialFile
  label: string
  failure: string
}) {
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  async function download() {
    setLoading(true)
    setFailed(false)
    try {
      const blob = await readMaterialFile(eventId, file.id)
      const url = URL.createObjectURL(blob.slice(0, blob.size, 'application/octet-stream'))
      const link = document.createElement('a')
      link.href = url
      link.download = file.name
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      console.error('Could not download material.', error)
      setFailed(true)
    } finally { setLoading(false) }
  }
  return <div className="material-file-name">
    <button type="button" className="secondary-button" disabled={loading} onClick={() => void download()}>{label}: {file.name}</button>
    {failed && <p role="alert">{failure}</p>}
  </div>
}
