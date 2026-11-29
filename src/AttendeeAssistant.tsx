import { useEffect, useRef, useState } from 'react'
import type { EventData, Lang } from './data'
import { askBrowserModel, attendeeHelp, helpTopics } from './attendeeHelp'
import type { ChatTurn } from './attendeeHelp'
import './attendeeAssistant.css'

export default function AttendeeAssistant({ event, lang }: { event?: EventData; lang: Lang }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const transcript = useRef<HTMLDivElement>(null)
  const activeRequest = useRef<AbortController | null>(null)
  const [history, setHistory] = useState<ChatTurn[]>([])
  const [input, setInput] = useState('')
  const [pending, setPending] = useState('')

  useEffect(() => () => {
    activeRequest.current?.abort()
    activeRequest.current = null
  }, [])

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight
  }, [history, pending])

  async function ask(raw: string, useGuide = false) {
    const question = raw.trim()
    if (!question || activeRequest.current) return
    const controller = new AbortController()
    activeRequest.current = controller
    setInput('')
    setPending(question)
    const timeout = window.setTimeout(() => controller.abort(), 25000)
    let answer: string | undefined
    try {
      if (!useGuide) answer = await askBrowserModel(question, history, event, lang, controller.signal)
    } catch (error) {
      if (!controller.signal.aborted) console.warn('On-device attendee assistant unavailable. Using the built-in guide.', error)
    } finally {
      window.clearTimeout(timeout)
    }
    if (activeRequest.current !== controller) return
    if (controller.signal.aborted) answer = undefined
    const turn: ChatTurn = answer
      ? { question, answer, source: 'On-device AI' }
      : { question, answer: attendeeHelp(question, event, lang), source: 'Built-in guide' }
    activeRequest.current = null
    setHistory(current => [...current.slice(-11), turn])
    setPending('')
  }

  function cancelRequest() {
    const request = activeRequest.current
    activeRequest.current = null
    request?.abort()
    setPending('')
  }

  return <>
    <button type="button" className="attendee-assistant-launcher" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>Ask the assistant</button>
    <dialog ref={dialog} className="share-modal event-share-modal attendee-assistant" aria-labelledby="attendee-assistant-title" onClose={cancelRequest}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.currentTarget.close() } }}>
      <button type="button" className="modal-close" aria-label="Close attendee assistant" onClick={() => dialog.current?.close()}>×</button>
      <h2 id="attendee-assistant-title">Attendee assistant</h2>
      <p className="assistant-intro">{event ? `Ask about ${event.title} or how to use EventkaDT.` : 'Ask how to use EventkaDT. Open an event for details about its agenda and rooms.'}</p>
      <div className="assistant-topics" aria-label="Suggested questions">
        {helpTopics.map(topic => <button key={topic} type="button" disabled={Boolean(pending)} onClick={() => void ask(topic, true)}>{topic}</button>)}
      </div>
      <div ref={transcript} className="assistant-transcript" role="log" aria-label="Conversation">
        {history.map((turn, index) => <div key={index} className="assistant-turn">
          <div className="assistant-question">{turn.question}</div>
          <div className="assistant-answer"><small>{turn.source}</small><div>{turn.answer}</div></div>
        </div>)}
        {pending && <div className="assistant-turn">
          <div className="assistant-question">{pending}</div>
          <div role="status">Looking up an answer…</div>
        </div>}
      </div>
      <form className="assistant-form" onSubmit={e => { e.preventDefault(); void ask(input) }}>
        <label className="sr-only" htmlFor="attendee-question">Your question</label>
        <input id="attendee-question" value={input} onChange={e => setInput(e.target.value)} placeholder="Ask a question" maxLength={500} required />
        <button type="submit" className="primary-button" disabled={Boolean(pending) || !input.trim()}>Send</button>
      </form>
      <p className="assistant-privacy">Questions stay on this device. Supported browsers may download an AI model; otherwise, the built-in guide answers. Check AI answers against the event details.</p>
    </dialog>
  </>
}
