import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { prepare, speak, stopSpeaking, unlockSpeech } from '../lib/voice'
import { currentTurn, isCurrent, newTurn } from '../lib/conversation'
import { stopLaugh } from '../lib/laugh'
import { localAnswer, poke as pokeLine } from '../lib/local'
import { runRoomCommand } from '../lib/place'
import { getIds, track } from '../lib/track'
import { PERSONAS, VIRTUAL_ME_READY, readPersona, savePersona } from '../lib/persona'

// Same origin on Netlify (/api/ask); `netlify dev` serves it locally too.
const API = import.meta.env.VITE_API_URL || '/api/ask'

const ChatContext = createContext()

export const ChatProvider = ({ children }) => {
  const [queue, setQueue] = useState([]) // replies waiting to be spoken
  const [message, setMessage] = useState(null) // the one being spoken now
  const [log, setLog] = useState([]) // [{role, content}] transcript + history
  const [loading, setLoading] = useState(false)
  const [cameraZoomed, setCameraZoomed] = useState(true)
  const [view, setView] = useState('face') // face | half | full
  const [lastActive, setLastActive] = useState(() => Date.now())
  const busy = useRef(false)
  const request = useRef(null) // AbortController of the answer being fetched
  const [display, setDisplayState] = useState(null) // panel on the stage (steps / stat / timeline / diagram)
  const [panels, setPanels] = useState([]) // every panel from this conversation, newest last (history tray)
  const [mode, setMode] = useState('talk') // talk | explain | lab | learn
  const [stageFull, setStageFull] = useState(false) // panel full screen, avatar as a small bubble
  // showing a new panel also files it in the history tray
  const setDisplay = useCallback((d) => {
    setDisplayState(d)
    if (!d) {
      setStageFull(false)
      return
    }
    setPanels((list) => {
      const key = `${d.type}:${d.title}`
      const rest = list.filter((p) => p.key !== key)
      return [...rest, { key, display: d }].slice(-12)
    })
  }, [])
  const [look, setLookState] = useState(() => {
    try {
      return localStorage.getItem('vm.look') || 'dev'
    } catch {
      return 'dev'
    }
  })
  const [glasses, setGlasses] = useState(true)
  // who is talking: Harshana's assistant, or (once his model exists) Virtual Me
  const [persona, setPersonaState] = useState(readPersona)
  const setPersona = useCallback((id) => {
    const next = id === 'me' && VIRTUAL_ME_READY ? 'me' : 'assistant'
    setPersonaState(next)
    savePersona(next)
    track('vm_action', { label: `Persona · ${next}` })
  }, [])
  const setLook = useCallback((id) => {
    setLookState(id)
    try {
      localStorage.setItem('vm.look', id)
    } catch {
      /* ignore */
    }
  }, [])

  // every queued line belongs to a turn; lines from an older turn are never spoken
  const say = useCallback((m, { record = true, turn = currentTurn() } = {}) => {
    if (!isCurrent(turn)) return
    if (record) setLog((l) => [...l, { role: 'assistant', content: m.text }])
    prepare(m.text) // natural voice: start synthesizing before its turn to speak
    setQueue((qq) => [...qq, { ...m, turn }])
  }, [])

  // Stop everything now: speech, queue, the answer being fetched. Starts a new turn.
  const stop = useCallback(() => {
    newTurn()
    request.current?.abort()
    request.current = null
    stopSpeaking()
    stopLaugh()
    setDisplayState(null) // the panel goes, its history stays in the tray
    setStageFull(false)
    setQueue([])
    setMessage(null)
    setLoading(false)
    busy.current = false
  }, [])

  // how: 'text' (typed) | 'voice' (mic) | 'topic' (suggested question) | 'nudge'
  // Asking while the avatar talks or thinks interrupts it (barge-in).
  const chat = useCallback(async (text, how = 'text') => {
    const q = String(text || '').trim()
    if (!q) return
    stop()
    const turn = currentTurn()
    track('vm_ask', { label: how })
    unlockSpeech() // still inside the click/keypress, so mobile browsers allow audio
    setLastActive(Date.now())
    // orders for the room (lights, day and night, screens, going in and out): lib/place.js
    const room = runRoomCommand(q)
    if (room) {
      track('vm_action', { label: `Room · ${room.ok ? `${room.action} ${room.value}` : 'not available'}` })
      setLog((l) => [...l, { role: 'user', content: q }])
      say({ text: room.text, facialExpression: room.ok ? 'smile' : 'default', animation: 'idle', gesture: room.ok ? 'nodSmall' : 'shrug' }, { turn })
      return
    }
    const local = localAnswer(q, persona)
    if (local) {
      setLog((l) => [...l, { role: 'user', content: q }])
      say(local, { turn })
      return
    }
    busy.current = true
    setLoading(true)
    const history = log.slice(-8)
    setLog((l) => [...l, { role: 'user', content: q }])
    const ac = new AbortController()
    request.current = ac
    try {
      const res = await fetch(API, {
        method: 'POST',
        signal: ac.signal,
        // ids link this answer to the visit on the portfolio's /insights page
        headers: { 'Content-Type': 'application/json', 'x-visitor-id': getIds().visitor, 'x-session-id': getIds().session },
        body: JSON.stringify({ message: q, history, persona, stream: true }),
      })
      const onLine = (ev) => {
        // a panel sent on its own (e.g. a career timeline the server built from the portfolio)
        if (ev?.t === 'show' && ev.show && isCurrent(turn)) {
          setDisplay({ ...ev.show, provenance: ev.show.provenance || ev.provenance || 'portfolio_fact' })
          return
        }
        if (ev?.t === 'say' && ev.text) {
          if (isCurrent(turn)) setLoading(false) // first sentence: stop "thinking", start talking
          const { t, ...m } = ev
          say({ ...m, logPart: true }, { record: false, turn })
        }
      }
      if ((res.headers.get('content-type') || '').includes('ndjson') && res.body) {
        const reader = res.body.getReader()
        const dec = new TextDecoder()
        let buf = ''
        for (;;) {
          const { value, done } = await reader.read()
          if (done || !isCurrent(turn)) break
          buf += dec.decode(value, { stream: true })
          let nl
          while ((nl = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, nl).trim()
            buf = buf.slice(nl + 1)
            if (!line) continue
            try {
              onLine(JSON.parse(line))
            } catch {
              /* skip a broken line */
            }
          }
        }
      } else {
        // older server: one JSON with all messages
        const data = await res.json()
        ;(Array.isArray(data.messages) ? data.messages : []).forEach((m) => onLine({ t: 'say', ...m }))
      }
    } catch (err) {
      if (err?.name !== 'AbortError' && isCurrent(turn)) {
        track('vm_error', { label: `ask failed: ${String(err?.message || err).slice(0, 80)}` })
        const sorry = "Sorry, I can't reach my brain right now. Please try again."
        say({ text: sorry, facialExpression: 'sad', animation: 'idle', logPart: true }, { record: false, turn })
      }
    } finally {
      if (isCurrent(turn)) {
        setLoading(false)
        busy.current = false
        request.current = null
      }
      setLastActive(Date.now())
    }
  }, [log, say, persona, stop])

  // tapping the avatar
  const poke = useCallback(() => {
    if (busy.current || message || queue.length) return
    unlockSpeech()
    setLastActive(Date.now())
    say(pokeLine(), { record: false })
  }, [message, queue.length, say])

  // speak queued replies one by one; a reply from an old turn (after Stop or a
  // new question) never advances the new turn's queue
  useEffect(() => {
    if (message || queue.length === 0) return
    const next = queue[0]
    if (!isCurrent(next.turn)) {
      setQueue((qq) => qq.filter((m) => isCurrent(m.turn)))
      return
    }
    setMessage(next)
    // a panel appears with the sentence that talks about it
    // the panel's own provenance wins: a chatty sentence can carry a panel of portfolio facts
    if (next.show) setDisplay({ ...next.show, provenance: next.show.provenance || next.provenance || 'portfolio_fact' })
    // the transcript only gets sentences that were actually spoken: an answer cut
    // off by a new question keeps just its spoken part (one entry per answer)
    if (next.logPart) {
      setLog((l) => {
        const last = l[l.length - 1]
        if (last?.role === 'assistant' && last.turn === next.turn) return [...l.slice(0, -1), { ...last, content: `${last.content} ${next.text}` }]
        return [...l, { role: 'assistant', content: next.text, turn: next.turn }]
      })
    }
    speak(next.text).then(() => {
      if (!isCurrent(next.turn)) return
      setQueue((qq) => (qq[0] === next ? qq.slice(1) : qq))
      setMessage((m) => (m === next ? null : m))
      setLastActive(Date.now())
    })
  }, [queue, message])

  return (
    <ChatContext.Provider value={{ display, setDisplay, panels, mode, setMode, stageFull, setStageFull, idle: !message && queue.length === 0 && !loading, chat, say, poke, message, loading, cameraZoomed, setCameraZoomed, log, stop, lastActive, look, setLook, glasses, setGlasses, view, setView, persona, setPersona, P: PERSONAS[persona] }}>
      {children}
    </ChatContext.Provider>
  )
}

export const useChat = () => {
  const context = useContext(ChatContext)
  if (!context) throw new Error('useChat must be used within a ChatProvider')
  return context
}
