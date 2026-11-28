import { useEffect, useMemo, useState } from 'react'
import { makeQrMatrix } from './qr'

const NO_PHOTO_MESSAGE = 'NO PHOTO'

function NoPhotoQr() {
  const matrix = useMemo(() => makeQrMatrix(NO_PHOTO_MESSAGE), [])
  if (!matrix) return null

  const path = matrix.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x} ${y}h1v1h-1z`] : [])).join('')

  function downloadQr() {
    const size = matrix.length
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${size + 8} ${size + 8}" shape-rendering="crispEdges"><rect x="-4" y="-4" width="${size + 8}" height="${size + 8}" fill="white"/><path d="${path}" fill="#171a2e"/></svg>`
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'no-photo-qr.svg'
    link.click()
    URL.revokeObjectURL(url)
  }

  return <svg className="no-photo-qr" role="img" aria-label="QR code that displays NO PHOTO when scanned" viewBox={`-4 -4 ${matrix.length + 8} ${matrix.length + 8}`} shapeRendering="crispEdges"><rect x="-4" y="-4" width={matrix.length + 8} height={matrix.length + 8} fill="white"/><path d={path} fill="#171a2e"/></svg>
}

export default function NoPhoto() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  return <>
    <style>{`
      .no-photo-launcher{position:fixed;z-index:20;right:24px;bottom:24px;border:0;border-radius:999px;background:#b0005a;color:#fff;padding:13px 18px;font:700 14px 'DM Sans',system-ui,sans-serif;box-shadow:0 8px 26px #20223838;cursor:pointer}
      .no-photo-launcher:hover{background:#90004a}.no-photo-launcher:focus-visible,.no-photo-close:focus-visible,.no-photo-download:focus-visible{outline:3px solid #7356d8;outline-offset:3px}
      .no-photo-backdrop{position:fixed;z-index:30;inset:0;background:#171a2eb8;display:grid;place-items:center;padding:20px}
      .no-photo-dialog{position:relative;width:min(100%,420px);box-sizing:border-box;border-radius:20px;background:#fff;padding:30px;text-align:center;color:#202238;box-shadow:0 24px 80px #0004}
      .no-photo-close{position:absolute;right:14px;top:12px;border:0;background:transparent;color:#62647a;font-size:26px;cursor:pointer}
      .no-photo-kicker{display:block;color:#b0005a;font:700 11px 'DM Mono',monospace;letter-spacing:.13em;margin:4px 0 10px}
      .no-photo-dialog h2{margin:0;font:800 30px Manrope,'DM Sans',sans-serif}.no-photo-dialog p{color:#62647a;line-height:1.55;margin:10px 0 20px}
      .no-photo-badge{display:grid;justify-items:center;gap:12px;border:2px solid #b0005a;border-radius:14px;padding:18px;margin:0 auto 20px;width:min(100%,270px);box-sizing:border-box}
      .no-photo-badge strong{font:800 22px Manrope,'DM Sans',sans-serif;letter-spacing:.06em;color:#b0005a}
      .no-photo-qr{display:block;width:190px;height:190px;max-width:100%}.no-photo-download{border:0;border-radius:9px;background:#202238;color:#fff;padding:12px 16px;font:700 14px 'DM Sans',system-ui,sans-serif;cursor:pointer}
      @media(max-width:480px){.no-photo-launcher{right:14px;bottom:14px}.no-photo-dialog{padding:27px 20px}.no-photo-qr{width:170px;height:170px}}
    `}</style>
    <button className="no-photo-launcher" onClick={() => setOpen(true)} aria-haspopup="dialog">No Photo QR</button>
    {open && <div className="no-photo-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false) }}>
      <section className="no-photo-dialog" role="dialog" aria-modal="true" aria-labelledby="no-photo-title" aria-describedby="no-photo-description">
        <button className="no-photo-close" onClick={() => setOpen(false)} aria-label="Close No Photo QR">×</button>
        <span className="no-photo-kicker">YOUR PHOTO PREFERENCE</span>
        <h2 id="no-photo-title">No Photo</h2>
        <p id="no-photo-description">Show this badge to let event photographers and other attendees know you do not want to be photographed. Scanning the QR code displays “NO PHOTO”.</p>
        <div className="no-photo-badge"><strong>NO PHOTO</strong><NoPhotoQr /></div>
        <button className="no-photo-download" onClick={() => { const svg = document.querySelector('.no-photo-qr'); if (svg) { const size = 37; const path = svg.querySelector('path')?.getAttribute('d') || ''; const content = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${size} ${size}" shape-rendering="crispEdges"><rect x="-4" y="-4" width="${size}" height="${size}" fill="white"/><path d="${path}" fill="#171a2e"/></svg>`; const url = URL.createObjectURL(new Blob([content], { type: 'image/svg+xml' })); const link = document.createElement('a'); link.href = url; link.download = 'no-photo-qr.svg'; link.click(); URL.revokeObjectURL(url) } }}>Download QR badge</button>
      </section>
    </div>}
  </>
}
