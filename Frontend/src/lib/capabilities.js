// What this device can do, checked once at start-up. Later stages use it to pick
// the voice (Kokoro on WebGPU vs browser speech), the face tier and how heavy the
// scene may be. Nothing here downloads anything or asks for permissions.

const nav = typeof navigator !== 'undefined' ? navigator : {}
const win = typeof window !== 'undefined' ? window : {}

function hasWebGL2() {
  try {
    const c = document.createElement('canvas')
    return !!c.getContext('webgl2')
  } catch {
    return false
  }
}

/** Synchronous, cheap checks. */
export function detectCapabilities() {
  const mq = (q) => {
    try {
      return !!win.matchMedia?.(q).matches
    } catch {
      return false
    }
  }
  return {
    webgpuApi: !!nav.gpu, // API present; a real adapter is checked by webgpuAdapter()
    webgl2: hasWebGL2(),
    memoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null, // Chrome only, capped at 8
    cores: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    touch: mq('(pointer: coarse)'),
    reducedMotion: mq('(prefers-reduced-motion: reduce)'),
    speech: 'speechSynthesis' in win,
    mic: !!(win.SpeechRecognition || win.webkitSpeechRecognition),
    audioWorklet: typeof win.AudioWorkletNode === 'function',
  }
}

/** True only if the browser hands out a real WebGPU adapter (may be slow: call lazily). */
export async function webgpuAdapter() {
  try {
    const adapter = await nav.gpu?.requestAdapter()
    return !!adapter
  } catch {
    return false
  }
}

let cached = null
export const capabilities = () => (cached ||= detectCapabilities())

/** One short label for analytics, e.g. "webgpu · webgl2 · 8GB · 8 cores · mic · touch". */
export function capabilityLabel(c = capabilities()) {
  return [
    c.webgpuApi ? 'webgpu' : 'no-webgpu',
    c.webgl2 ? 'webgl2' : 'no-webgl2',
    c.memoryGb != null ? `${c.memoryGb}GB` : null,
    c.cores != null ? `${c.cores} cores` : null,
    c.mic ? 'mic' : null,
    c.touch ? 'touch' : null,
    c.reducedMotion ? 'reduced-motion' : null,
  ]
    .filter(Boolean)
    .join(' · ')
}
