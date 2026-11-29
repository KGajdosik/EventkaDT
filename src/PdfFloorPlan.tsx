import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

export default function PdfFloorPlan({ source, alt, loading, unavailable, maxDimension = 1600 }: {
  source: string
  alt: string
  loading: string
  unavailable: string
  maxDimension?: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let active = true
    let documentTask: PDFDocumentLoadingTask | undefined
    let renderTask: RenderTask | undefined
    setStatus('loading')

    async function renderPreview(canvas: HTMLCanvasElement) {
      try {
        const { AnnotationMode, GlobalWorkerOptions, getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
        if (!active) return
        GlobalWorkerOptions.workerSrc = workerUrl
        const data = Uint8Array.from(atob(source.slice(source.indexOf(',') + 1)), char => char.charCodeAt(0))
        documentTask = getDocument({ data })
        const pdf = await documentTask.promise
        if (!active) return
        const page = await pdf.getPage(1)
        if (!active) return
        const { width, height } = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: Math.min(3, maxDimension / Math.max(width, height)) })
        canvas.width = Math.max(1, Math.ceil(viewport.width))
        canvas.height = Math.max(1, Math.ceil(viewport.height))
        renderTask = page.render({ canvas, viewport, annotationMode: AnnotationMode.DISABLE })
        await renderTask.promise
        if (active) setStatus('ready')
      } catch (error) {
        if (!active) return
        console.error('Could not render the floor-plan preview.', error)
        setStatus('error')
      }
    }

    void renderPreview(canvas)
    return () => {
      active = false
      renderTask?.cancel()
      void documentTask?.destroy().catch(error => console.error('Could not release the floor-plan preview.', error))
    }
  }, [source, maxDimension])

  return <>
    {status !== 'ready' && <p role="status">{status === 'loading' ? loading : unavailable}</p>}
    <canvas ref={canvasRef} className="event-floor-plan" style={{ display: status === 'ready' ? undefined : 'none' }} role="img" aria-label={alt} />
  </>
}
