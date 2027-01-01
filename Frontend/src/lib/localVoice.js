// Voice input that runs on the visitor's own device (tinyasr, Telegram's open speech model, Apache 2.0).
// Opt-in only: nothing here downloads until the visitor says yes, because the speech model is 33 to 39 MB.
// After that first download it is kept in the browser's cache, so later visits start in a second or two,
// and the audio never leaves the device.
//
//   localVoiceSupported()            can this browser run it at all
//   savedVoice() / forgetVoice()     the language chosen in an earlier visit
//   isCached(lang)                   is that language's model already on this device
//   prepare(lang, onProgress)        download (or read from cache) and load; resolves when ready
//   listen({ onText, onDone, onError })   open the mic; returns stop()
//   release()                        drop the model from memory (the cached download stays)

import { hear, heardText, newHearing, worthSending } from './voiceText'

// The engine and the pause detector are small and come with the site; the language packs come from
// the model's own home (Hugging Face). Tests point `asr` and `asrModels` at local copies.
const asset = (k, d) => (typeof window !== 'undefined' && window.__VM_ASSETS?.[k]) || d
const ENGINE = () => asset('asr', '/asr/')
const PACKS = () => asset('asrModels', 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/')
const CACHE = 'vm-voice-10' // the number is the model format's version: a new one downloads afresh
const KEY = 'vm-local-voice'

/** languages on offer: the code the model wants, the pack that has it, and its download size */
export const VOICES = [
  { id: 'en', name: 'English', pack: 'en-ru-uk.tzf.gz', mb: 33 },
  { id: 'si', name: 'සිංහල (Sinhala)', pack: 'gu-bn-pa-si-or-as.tzf.gz', mb: 38, beta: true },
  { id: 'ta', name: 'தமிழ் (Tamil)', pack: 'ta-te-kn-ml.tzf.gz', mb: 39, beta: true },
]
export const voiceFor = (id) => VOICES.find((v) => v.id === id) || VOICES[0]

export const localVoiceSupported = () =>
  typeof window !== 'undefined' &&
  typeof WebAssembly === 'object' &&
  typeof Worker === 'function' &&
  typeof window.AudioWorkletNode === 'function' &&
  typeof window.DecompressionStream === 'function' &&
  !!navigator.mediaDevices?.getUserMedia

export function savedVoice() {
  try {
    const v = localStorage.getItem(KEY)
    return VOICES.some((x) => x.id === v) ? v : null
  } catch {
    return null
  }
}
const remember = (id) => {
  try {
    if (id) localStorage.setItem(KEY, id)
    else localStorage.removeItem(KEY)
  } catch {
    /* private mode: it just asks again next visit */
  }
}

const openCache = async () => {
  try {
    return await caches.open(CACHE)
  } catch {
    return null // no cache here (some private modes): it still works, it just downloads each visit
  }
}

export async function isCached(id) {
  const c = await openCache()
  return !!(c && (await c.match(PACKS() + voiceFor(id).pack)))
}

/** fetch with progress; `expect` is the size to assume when the server doesn't say */
async function download(url, expect, onBytes) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`download failed (${r.status})`)
  const total = Number(r.headers.get('content-length')) || expect
  if (!r.body) return new Uint8Array(await r.arrayBuffer())
  const reader = r.body.getReader()
  const parts = []
  let got = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    got += value.length
    onBytes?.(Math.min(got, total), total)
  }
  const out = new Uint8Array(got)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

const gunzip = async (bytes) => {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes.buffer // the server already unpacked it
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

async function pack(id, onProgress) {
  const v = voiceFor(id)
  const url = PACKS() + v.pack
  const c = await openCache()
  const hit = c && (await c.match(url))
  if (hit) return gunzip(new Uint8Array(await hit.arrayBuffer()))
  const bytes = await download(url, v.mb * 1048576, (got, total) => onProgress?.({ step: 'download', got, total }))
  // keep it for next time; a full disk or a refused cache is not a reason to fail now
  if (c) c.put(url, new Response(bytes, { headers: { 'content-type': 'application/gzip' } })).catch(() => {})
  return gunzip(bytes)
}

// the engine, in its fastest form this browser can run
async function engine() {
  const get = async (name) => {
    const r = await fetch(ENGINE() + name)
    if (!r.ok) throw new Error(`${name}: ${r.status}`)
    return r.arrayBuffer()
  }
  const fast = await get('tinyasr-relaxed.wasm').catch(() => null)
  return fast && WebAssembly.validate(fast) ? fast : get('tinyasr.wasm')
}

let worker = null
let loaded = null // language id that is ready
let preparing = null
let handle = null // what the worker's messages go to while listening
let waiting = null // {resolve, reject} of the step in progress

function startWorker() {
  worker = new Worker(new URL('./localVoice.worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = (e) => {
    const m = e.data
    if (m.type === 'ready' || m.type === 'loaded') waiting?.resolve()
    else if (m.type === 'error' && (m.during === 'init' || m.during === 'model')) waiting?.reject(new Error(m.text))
    else handle?.(m)
  }
  worker.onerror = (e) => {
    e.preventDefault?.()
    const err = new Error(e.message || 'the speech engine stopped')
    waiting?.reject(err)
    handle?.({ type: 'error', text: err.message })
    release()
  }
}
const step = (msg, transfer) =>
  new Promise((resolve, reject) => {
    waiting = { resolve, reject }
    worker.postMessage(msg, transfer)
  }).finally(() => {
    waiting = null
  })

export const voiceReady = () => loaded

/** Download if needed, then load. Safe to call again: the second call waits for the first. */
export function prepare(id, onProgress) {
  const v = voiceFor(id)
  if (loaded === v.id) return Promise.resolve(v.id)
  if (preparing?.id === v.id) return preparing.done
  const done = (async () => {
    // one language at a time: the engine holds about 90 MB with a model loaded
    if (worker) release()
    const [wasm, vadGz, model] = await Promise.all([engine(), fetch(`${ENGINE()}silero_vad.onnx.gz`).then((r) => r.arrayBuffer()), pack(v.id, onProgress)])
    const vad = await gunzip(new Uint8Array(vadGz))
    onProgress?.({ step: 'load' })
    startWorker()
    await step({ type: 'init', wasm, vad }, [wasm, vad])
    await step({ type: 'model', buf: model }, [model])
    loaded = v.id
    remember(v.id)
    return v.id
  })()
  preparing = { id: v.id, done }
  done
    .catch(() => release())
    .finally(() => {
      if (preparing?.done === done) preparing = null
    })
  return done
}

export function release() {
  closeMic()
  worker?.terminate()
  worker = null
  loaded = null
  handle = null
}

/** forget the choice and delete the downloaded models */
export async function forgetVoice() {
  release()
  remember(null)
  try {
    await caches.delete(CACHE)
  } catch {
    /* nothing to delete */
  }
}

// ---- the microphone: at the device's own rate, brought down to 16 kHz in a worklet, 40 ms at a time ----
const WORKLET = `class P extends AudioWorkletProcessor{constructor(){super();this.r=sampleRate/16000;this.t=0;this.p=0;this.q=0;this.o=[]}
process(i){const c=i[0][0];if(!c)return true;const r=this.r,n=c.length,x=new Float32Array(n);
for(let j=0;j<n;j++){const a=j>0?c[j-1]:this.p,b=c[j],d=j+1<n?c[j+1]:c[j];x[j]=r>=2?(a+b+d)/3:b}
let t=this.t;while(t<n-1){const k=Math.floor(t),f=t-k,a=k<0?this.q:x[k];this.o.push(a+(x[k+1]-a)*f);t+=r}
this.t=t-n;this.p=c[n-1];this.q=x[n-1];
if(this.o.length>=640){const o=Float32Array.from(this.o);this.o=[];this.port.postMessage(o,[o.buffer])}return true}}
registerProcessor("vm-mic",P)`

let mic = null
async function openMic(onChunk) {
  // echo cancellation stays on (the avatar may still be finishing a word); the rest is left raw, as the model was trained
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false, channelCount: 1 } })
  const ctx = new AudioContext()
  const src = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))
  try {
    await ctx.audioWorklet.addModule(src)
  } finally {
    URL.revokeObjectURL(src)
  }
  const node = new AudioWorkletNode(ctx, 'vm-mic')
  node.port.onmessage = (e) => onChunk(e.data)
  ctx.createMediaStreamSource(stream).connect(node)
  if (ctx.state === 'suspended') await ctx.resume()
  mic = { stream, ctx }
}
function closeMic() {
  if (!mic) return
  mic.stream.getTracks().forEach((t) => t.stop())
  mic.ctx.close().catch(() => {})
  mic = null
}

export const QUIET_MS = 1300 // nothing new for this long after some words: the question is over
export const EMPTY_MS = 8000 // nothing heard at all: give up
export const LONGEST_MS = 45000

/**
 * Listen for one spoken question. `onText(text)` as words arrive; `onDone(text)` once, with the final
 * words ('' when nothing was said); `onError(err)` instead of onDone when it could not listen.
 * Returns stop(): ends the turn now and still delivers what was heard.
 */
export function listen({ onText, onDone, onError }) {
  if (!loaded || !worker) {
    onError?.(new Error('not ready'))
    return () => {}
  }
  let h = newHearing()
  let last = ''
  let over = false
  let quiet = null
  const longest = setTimeout(() => stop(), LONGEST_MS)
  const arm = (ms) => {
    clearTimeout(quiet)
    quiet = setTimeout(() => stop(), ms)
  }
  const end = () => {
    clearTimeout(quiet)
    clearTimeout(longest)
    closeMic()
    handle = null
  }
  function stop() {
    if (over) return
    over = true
    clearTimeout(quiet)
    closeMic()
    worker?.postMessage({ type: 'stop' }) // the last words arrive, then 'stopped'
  }
  handle = (m) => {
    if (m.type === 'events') {
      h = hear(h, m.ev)
      const text = heardText(h)
      if (text !== last) {
        last = text
        onText?.(text)
        if (!over && worthSending(text)) arm(QUIET_MS)
      }
      if (!over && h.ended && worthSending(text)) stop()
    } else if (m.type === 'stopped') {
      end()
      onDone?.(worthSending(last) ? last : '')
    } else if (m.type === 'error') {
      end()
      onError?.(new Error(m.text))
    }
  }
  worker.postMessage({ type: 'start', lang: loaded })
  arm(EMPTY_MS)
  const feed = (x) => !over && worker?.postMessage({ type: 'audio', x }, [x.buffer])
  openMic(feed)
    .then(() => over && closeMic()) // stopped while the mic was still opening
    .catch((err) => {
      over = true
      end()
      worker?.postMessage({ type: 'stop' })
      onError?.(err)
    })
  return stop
}
