// "Interrupt by voice": while the avatar is talking, the visitor can just start
// speaking and it stops to listen. Uses the Silero VAD model in the browser
// (@ricky0123/vad-web on onnxruntime-web, loaded from jsDelivr only when the
// visitor turns this on; ~2 MB). Nothing is recorded or sent anywhere: the VAD
// only answers "is someone speaking?".
//
// Echo: laptop speakers can leak the avatar's own voice into the mic. We ask
// for the browser's echo cancellation and check that it was really applied; if
// not, voice interrupt stays off (tap the mic or press Esc instead).

const CDN_ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/'
const CDN_VAD = 'https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.31/dist/'
// tests point these at a local copy (an audio worklet can't be intercepted by Playwright)
const base = (k, d) => (typeof window !== 'undefined' && window.__VM_ASSETS?.[k]) || d

let vad = null
let stream = null
let loading = null
let onSpeech = null
let active = false

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return resolve()
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.dataset.src = src
    s.crossOrigin = 'anonymous'
    s.onload = () => resolve()
    s.onerror = () => reject(new Error(`Could not load ${src}`))
    document.head.appendChild(s)
  })
}

export const handsFreeSupported = () =>
  typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof window.AudioWorkletNode === 'function'

async function openMic() {
  stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
  const settings = stream.getAudioTracks()[0]?.getSettings?.() || {}
  return settings.echoCancellation === true
}

/**
 * Turn on (asks for the mic). Resolves { ok, echoCancellation }.
 * onSpeechStart is called when a real speech start is detected (≥ ~250 ms).
 */
export function enableHandsFree(onSpeechStart) {
  onSpeech = onSpeechStart
  if (vad) return Promise.resolve({ ok: true, echoCancellation: true })
  if (loading) return loading
  loading = (async () => {
    const echoCancellation = await openMic()
    if (!echoCancellation) {
      stopTracks()
      return { ok: false, echoCancellation: false }
    }
    const ORT = base('ort', CDN_ORT)
    const VAD = base('vad', CDN_VAD)
    await loadScript(`${ORT}ort.wasm.min.js`)
    await loadScript(`${VAD}bundle.min.js`)
    const v = await window.vad.MicVAD.new({
      model: 'v5',
      baseAssetPath: VAD,
      onnxWASMBasePath: ORT,
      getStream: async () => stream,
      pauseStream: async () => {},
      resumeStream: async () => stream,
      startOnLoad: false,
      // stricter than the defaults: a cough or a bit of echo shouldn't interrupt
      positiveSpeechThreshold: 0.75,
      negativeSpeechThreshold: 0.6,
      minSpeechMs: 250,
      redemptionMs: 600,
      preSpeechPadMs: 100,
      onSpeechRealStart: () => {
        if (active) onSpeech?.()
      },
    })
    if (v.errored) {
      await v.destroy?.().catch?.(() => {})
      stopTracks()
      throw new Error(String(v.errored))
    }
    vad = v
    return { ok: true, echoCancellation: true }
  })().finally(() => {
    loading = null
  })
  return loading
}

function stopTracks() {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
}

/** Listen only while the avatar talks (saves CPU and avoids reacting to silence). */
export function setHandsFreeActive(on) {
  if (!vad || on === active) return
  active = on
  if (on) vad.start()
  else vad.pause()
}

export async function disableHandsFree() {
  active = false
  try {
    await vad?.destroy()
  } catch {
    /* ignore */
  }
  vad = null
  stopTracks()
}
