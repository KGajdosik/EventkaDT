import { useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ui } from './data'
import type { floorPlanSource, Lang } from './data'
import PdfFloorPlan from './PdfFloorPlan'

export default function FloorPlanZoom({ plan, roomName, lang, children }: {
  plan: NonNullable<ReturnType<typeof floorPlanSource>>
  roomName: string
  lang: Lang
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [open, setOpen] = useState(false)
  const [failedSource, setFailedSource] = useState<string>()
  const t = ui[lang]

  return <div className="floor-plan-zoom">
    {children}
    <button type="button" className="floor-plan-trigger" aria-haspopup="dialog"
      aria-label={`${t.enlargeFloorPlan}: ${roomName}`} onClick={() => {
        dialog.current?.showModal()
        setFailedSource(undefined)
        setOpen(true)
      }}>
      <span aria-hidden="true">⤢</span>
    </button>
    <dialog ref={dialog} className="floor-plan-dialog" aria-labelledby={titleId} onClose={() => setOpen(false)} onKeyDown={event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.currentTarget.close()
      }
    }}>
      <div className="floor-plan-dialog-header">
        <h2 id={titleId}>{roomName}</h2>
        <button type="button" className="quiet-button" autoFocus onClick={() => dialog.current?.close()}>{t.closeFloorPlan}</button>
      </div>
      {open && (plan.type === 'pdf' ? <>
        <PdfFloorPlan source={plan.source} alt={`${roomName} — ${t.floorPlanFirstPage}`} loading={t.floorPlanLoading} unavailable={t.floorPlanUnavailable} />
        <a href={plan.source} download="floor-plan.pdf">{t.downloadFloorPlan}</a>
      </> : failedSource === plan.source ? <p role="status">{t.floorPlanThumbnailUnavailable}</p>
        : <img className="event-floor-plan" src={plan.source} alt={`${roomName} — ${t.location}`} onError={() => setFailedSource(plan.source)} />)}
    </dialog>
  </div>
}
