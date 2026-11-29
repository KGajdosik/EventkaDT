import { useEffect, useRef, useState } from 'react'
import { languageLabels } from './data'
import type { EventData, Lang } from './data'
import { askBrowserModel, attendeeHelp } from './attendeeHelp'
import type { ChatTurn } from './attendeeHelp'
import { assistantLanguages, assistantText, helpTopics } from './attendeeAssistantText'
import type { Topic } from './attendeeAssistantText'
import './attendeeAssistant.css'

export default function AttendeeAssistant({ event, lang, contentLang, onLanguageChange }: {
  event?: EventData
  lang: Lang
  contentLang: Lang
  onLanguageChange: (lang: Lang) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const transcript = useRef<HTMLDivElement>(null)
  const activeRequest = useRef<AbortController | null>(null)
  const [history, setHistory] = useState<ChatTurn[]>([])
  const [input, setInput] = useState('')
  const [pending, setPending] = useState('')
  const t = assistantText[lang]

  useEffect(() => () => {
    activeRequest.current?.abort()
    activeRequest.current = null
  }, [])

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight
  }, [history, pending])

  async function ask(raw: string, topic?: Topic) {
    const question = raw.trim()
    if (!question || activeRequest.current) return
    const controller = new AbortController()
    activeRequest.current = controller
    setInput('')
    setPending(question)
    const timeout = window.setTimeout(() => controller.abort(), 25000)
    let answer: string | undefined
    try {
      if (!topic) answer = await askBrowserModel(question, history, event, lang, contentLang, controller.signal)
    } catch (error) {
      if (!controller.signal.aborted) console.warn('On-device attendee assistant unavailable. Using the built-in guide.', error)
    } finally {
      window.clearTimeout(timeout)
    }
    if (activeRequest.current !== controller) return
    if (controller.signal.aborted) answer = undefined
    const turn: ChatTurn = answer
      ? { question, answer, source: 'ai' }
      : { question, answer: attendeeHelp(question, event, lang, contentLang, topic), source: 'guide' }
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
    <button type="button" lang={lang} className="attendee-assistant-launcher" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>{t.launcher}</button>
    <dialog ref={dialog} lang={lang} className="share-modal event-share-modal attendee-assistant" aria-labelledby="attendee-assistant-title" onClose={cancelRequest}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.currentTarget.close() } }}>
      <button type="button" className="modal-close" aria-label={t.close} onClick={() => dialog.current?.close()}>×</button>
      <h2 id="attendee-assistant-title">{t.title}</h2>
      <label className="assistant-language">{t.language}
        <select value={lang} onChange={e => {
          const next = assistantLanguages.find(code => code === e.target.value)
          if (!next || next === lang) return
          cancelRequest()
          setHistory([])
          setInput('')
          onLanguageChange(next)
        }}>{assistantLanguages.map(code => <option key={code} value={code} lang={code}>{languageLabels[code]}</option>)}</select>
      </label>
      <p className="assistant-intro">{event ? t.intro(event.title) : t.homeIntro}</p>
      <div className="assistant-topics" aria-label={t.suggestions}>
        {helpTopics.map(topic => <button key={topic} type="button" disabled={Boolean(pending)} onClick={() => void ask(t.topics[topic], topic)}>{t.topics[topic]}</button>)}
      </div>
      <div ref={transcript} className="assistant-transcript" role="log" aria-label={t.conversation}>
        {history.map((turn, index) => <div key={index} className="assistant-turn">
          <div className="assistant-question">{turn.question}</div>
          <div className="assistant-answer"><small>{t[turn.source]}</small><div>{turn.answer}</div></div>
        </div>)}
        {pending && <div className="assistant-turn">
          <div className="assistant-question">{pending}</div>
          <div role="status">{t.pending}</div>
        </div>}
      </div>
      <form className="assistant-form" onSubmit={e => { e.preventDefault(); void ask(input) }}>
        <label className="sr-only" htmlFor="attendee-question">{t.question}</label>
        <input id="attendee-question" value={input} onChange={e => setInput(e.target.value)} placeholder={t.placeholder} maxLength={500} required />
        <button type="submit" className="primary-button" disabled={Boolean(pending) || !input.trim()}>{t.send}</button>
      </form>
      <p className="assistant-privacy">{t.privacy}</p>
    </dialog>
  </>
}
