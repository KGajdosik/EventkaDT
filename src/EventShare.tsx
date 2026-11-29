import { useRef, useState } from 'react'
import { ui } from './data'
import type { Lang } from './data'
import { makeQrMatrix } from './qr'

function qrImage(url: string) {
  const matrix = makeQrMatrix(url)
  if (!matrix) return undefined
  const size = matrix.length + 8
  const path = matrix.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x} ${y}h1v1h-1z`] : [])).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size * 8}" height="${size * 8}" viewBox="-4 -4 ${size} ${size}" shape-rendering="crispEdges"><rect x="-4" y="-4" width="${size}" height="${size}" fill="white"/><path d="${path}" fill="black"/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export default function EventShare({ eventId, title, url, lang, shared }: {
  eventId: string; title: string; url: string; lang: Lang; shared: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const linkField = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState('')
  const [image, setImage] = useState<string>()
  const t = ui[lang]

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      setStatus(t.shareCopied)
    } catch (error) {
      console.error('Could not copy the event link.', error)
      linkField.current?.select()
      setStatus(t.shareCopyError)
    }
  }

  return <>
    <button type="button" className="share-button" aria-haspopup="dialog" onClick={() => {
      setStatus('')
      setImage(qrImage(url))
      dialog.current?.showModal()
    }}><span className="qr-glyph" aria-hidden="true">▦</span><span className="share-button-label">{t.shareEvent}</span></button>
    <dialog ref={dialog} className="share-modal event-share-modal" aria-labelledby="share-event-title">
      <button type="button" className="modal-close" aria-label={t.shareClose} onClick={() => dialog.current?.close()}>×</button>
      <h2 id="share-event-title">{title}</h2>
      <p>{shared ? t.shareScan : t.shareLocal}</p>
      {image ? <img className="qr-image" src={image} alt={t.shareQr} /> : <p className="qr-fallback">{t.shareQrUnavailable}</p>}
      <input className="share-url" ref={linkField} value={url} readOnly aria-label={t.shareLink} />
      <div className="event-share-actions">
        <button type="button" className="secondary-button" onClick={() => void copyLink()}>{t.shareCopy}</button>
        {image && <a className="secondary-button" href={image} download={`${eventId}-qr.svg`}>{t.shareDownload}</a>}
      </div>
      <div role="status">{status}</div>
    </dialog>
  </>
}
