// Natural voice: Kokoro-82M through HeadTTS, running in the browser on WebGPU.
// Gives audio plus exact word and viseme timings, so the lips match the voice.
//
// Loaded only when the visitor turns on "Natural voice" (desktop with a real
// WebGPU adapter). Model and code come from Hugging Face / jsDelivr, never from
// Netlify, so they don't use Netlify bandwidth credits.
//
// Gotchas (docs/ROADMAP.md, Audit 2):
// - HeadTTS defaults to fp32 (~326 MB). We ask for q8 (~92 MB), then fp16.
// - WebGPU only: on WASM Kokoro can take tens of seconds per sentence, so if
//   WebGPU fails we stay on the browser voice instead.
// - One HeadTTS session for the whole tab (releasing sessions can leak VRAM).

import { EXACT_AHEAD_MS, outputDelayMs, pickBeats, timelineInfo } from './lipsync.js'

const VERSION = '1.4.0'
const BASE = `https://cdn.jsdelivr.net/npm/@met4citizen/headtts@${VERSION}`
const VOICE = 'am_michael' // US male voice
const DTYPES = ['q8', 'fp16']

let tts = null
let ctx = null
let loading = null
let failed = false

// what is playing now
let play = null // { token, text, start, data, offsets, sources, resolve }
let token = 0
const cache = new Map() // text -> Promise<message[]>

export const kokoroReady = () => !!tts
export const kokoroFailed = () => failed

async function hasWebGPU() {
  try {
    return !!(await navigator.gpu?.requestAdapter())
  } catch {
    return false
  }
}

/** Load the model once. onProgress(0..1 or null). Resolves true when ready. */
export function loadKokoro(onProgress) {
  if (tts) return Promise.resolve(true)
  if (loading) return loading
  loading = (async () => {
    if (!(await hasWebGPU())) throw new Error('No WebGPU adapter')
    const { HeadTTS } = await import(/* @vite-ignore */ `${BASE}/modules/headtts.mjs`)
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)()
    let lastErr
    for (const dtype of DTYPES) {
      try {
        const t = new HeadTTS({
          endpoints: ['webgpu'],
          audioCtx: ctx,
          workerModule: `${BASE}/modules/worker-tts.mjs`,
          dictionaryURL: `${BASE}/dictionaries`,
          dtypeWebgpu: dtype,
          voices: [VOICE],
          defaultVoice: VOICE,
          languages: ['en-us'],
          splitSentences: false,
        })
        await t.connect(null, (ev) => {
          if (typeof onProgress === 'function') onProgress(ev?.total ? ev.loaded / ev.total : null)
        })
        t.setup({ voice: VOICE, language: 'en-us', speed: 1, audioEncoding: 'wav' })
        tts = t
        return true
      } catch (err) {
        lastErr = err
      }
    }
    throw lastErr || new Error('Kokoro failed to load')
  })().catch((err) => {
    failed = true
    loading = null
    throw err
  })
  return loading
}

/** Browsers start audio only after a tap: call inside a click handler. */
export function unlockKokoro() {
  try {
    if (ctx && ctx.state === 'suspended') ctx.resume()
  } catch {
    /* ignore */
  }
}

/** Start synthesizing early (e.g. the next queued sentence) so it plays without a gap. */
export function prepareKokoro(text) {
  if (!tts || !text) return null
  if (!cache.has(text)) {
    const p = tts.synthesize({ input: text }).catch((err) => {
      cache.delete(text)
      throw err
    })
    cache.set(text, p)
    if (cache.size > 12) cache.delete(cache.keys().next().value)
  }
  return cache.get(text)
}

// char offset of every word, so captions can follow the spoken word
function wordOffsets(text, words = []) {
  const out = []
  let from = 0
  const lower = text.toLowerCase()
  for (const w of words) {
    const i = lower.indexOf(String(w).toLowerCase(), from)
    out.push(i >= 0 ? i : from)
    if (i >= 0) from = i + String(w).length
  }
  return out
}

/** Speak one piece of text. Resolves when it has finished or was stopped. */
export async function speakKokoro(text) {
  const my = ++token
  stopKokoro(false)
  token = my
  const messages = await prepareKokoro(text)
  cache.delete(text)
  if (my !== token) return // stopped while synthesizing
  const parts = (messages || []).filter((m) => m?.type === 'audio' && m.data?.audio)
  if (!parts.length) throw new Error('No audio from Kokoro')
  if (ctx.state === 'suspended') await ctx.resume().catch(() => {})
  await new Promise((resolve) => {
    let at = ctx.currentTime + 0.05
    const sources = []
    const timeline = []
    let elapsed = 0
    for (const m of parts) {
      const d = m.data
      const src = ctx.createBufferSource()
      src.buffer = d.audio
      src.connect(ctx.destination)
      src.start(at)
      sources.push(src)
      timeline.push({ offsetMs: elapsed, data: d })
      at += d.audio.duration
      elapsed += d.audio.duration * 1000
    }
    const words = parts.flatMap((m) => m.data.words || [])
    play = { token: my, text, start: ctx.currentTime + 0.05, timeline, offsets: wordOffsets(text, words), sources, resolve, beats: pickBeats(timeline), beat: 0 }
    sources[sources.length - 1].onended = () => {
      if (play?.token === my) play = null
      resolve()
    }
  })
}

/** Stop now. Pending speakKokoro() promises resolve. */
export function stopKokoro(bump = true) {
  if (bump) token++
  const p = play
  play = null
  if (!p) return
  for (const s of p.sources) {
    try {
      s.onended = null
      s.stop()
      s.disconnect()
    } catch {
      /* already stopped */
    }
  }
  p.resolve()
}

const nowMs = () => (play ? (ctx.currentTime - play.start) * 1000 : -1)
// Playback time for the MOUTH (visemes and beats). Speakers, and Bluetooth most
// of all, play the sound later than the audio clock says, so the mouth waits by
// that much. Only the mouth uses this clock: kokoroSpeaking() and the karaoke
// text stay on the audio clock, so when speaking starts and stops is unchanged.
const mouthMs = () => nowMs() - outputDelayMs(ctx)

export const kokoroSpeaking = () => !!play && nowMs() >= 0

/** Oculus viseme name for right now, e.g. "viseme_aa" (null when silent). */
export function kokoroViseme() {
  if (!play) return null
  if (nowMs() < 0) return null
  const t = mouthMs()
  for (const seg of play.timeline) {
    const local = t - seg.offsetMs
    const { visemes = [], vtimes = [], vdurations = [] } = seg.data
    for (let i = 0; i < visemes.length; i++) {
      if (local >= vtimes[i] && local < vtimes[i] + vdurations[i]) return `viseme_${visemes[i]}`
    }
  }
  return 'viseme_sil'
}

/** Character index of the word being spoken now (-1 when silent). */
export function kokoroSpokenChar() {
  if (!play) return -1
  const t = nowMs()
  if (t < 0) return 0
  let idx = 0
  let w = 0
  for (const seg of play.timeline) {
    const local = t - seg.offsetMs
    const { wtimes = [] } = seg.data
    for (let i = 0; i < wtimes.length; i++, w++) {
      if (local >= wtimes[i]) idx = play.offsets[w] ?? idx
    }
  }
  return idx
}

/** Mouth shape now, the next one and how soon (exact timings). null when silent. */
export function kokoroVisemeInfo() {
  if (!play) return null
  if (nowMs() < 0) return null
  return timelineInfo(play.timeline, mouthMs() + EXACT_AHEAD_MS)
}

/**
 * true once, about 120 ms before a word that deserves a small emphasis gesture,
 * so the gesture peaks as the word starts.
 */
export function kokoroBeatDue() {
  if (!play) return false
  const t = mouthMs()
  let due = false
  while (play.beat < play.beats.length && play.beats[play.beat] - 120 <= t) {
    // a beat we are already late for (slow frame, tab was asleep) is skipped, not replayed
    if (t - play.beats[play.beat] < 150) due = true
    play.beat++
  }
  return due
}
