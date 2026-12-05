// One voice API for the whole app. Picks the engine:
//   "web"    the browser's built-in speech (lib/speech.js), always available
//   "kokoro" natural voice in the browser (lib/kokoro.js), opt-in on WebGPU desktops
// Components import from here, never from speech.js or kokoro.js directly.

import * as web from './speech'
import { kokoroFailed, kokoroReady, kokoroSpeaking, kokoroSpokenChar, kokoroViseme, loadKokoro, prepareKokoro, speakKokoro, stopKokoro, unlockKokoro, kokoroBeatDue, kokoroVisemeInfo } from './kokoro'

export const VISEMES = web.VISEMES

const KEY = 'vm.voice'
let engine = 'web'
let kokoroActive = false // the current utterance is played by Kokoro

const read = () => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}
const write = (v) => {
  try {
    localStorage.setItem(KEY, v)
  } catch {
    /* ignore */
  }
}

/** Natural voice can be offered: WebGPU API present and not a touch-first device. */
export function naturalVoiceSupported() {
  if (typeof navigator === 'undefined' || !navigator.gpu) return false
  try {
    return !window.matchMedia('(pointer: coarse)').matches
  } catch {
    return true
  }
}

export const voiceEngine = () => engine
export const naturalVoiceWanted = () => read() === 'kokoro'

/** Turn the natural voice on (downloads ~90 MB once). Falls back to "web" on failure. */
export async function enableNaturalVoice(onProgress) {
  write('kokoro')
  try {
    await loadKokoro(onProgress)
    engine = 'kokoro'
    return true
  } catch (err) {
    engine = 'web'
    write('web')
    throw err
  }
}

export function disableNaturalVoice() {
  write('web')
  engine = 'web'
}

export const isMuted = web.isMuted
export const canSpeak = () => web.canSpeak() || engine === 'kokoro'

export function setMuted(m) {
  web.setMuted(m)
  if (m) stopKokoro()
}

export function unlockSpeech() {
  web.unlockSpeech()
  unlockKokoro()
}

/** Start work on text that will be spoken soon (no-op for the browser voice). */
export function prepare(text) {
  if (engine === 'kokoro' && !web.isMuted() && kokoroReady()) prepareKokoro(text)?.catch(() => {})
}

/** Speak text; resolves when finished or stopped. Kokoro errors fall back to the browser voice. */
export async function speak(text) {
  if (engine === 'kokoro' && kokoroReady() && !web.isMuted() && !kokoroFailed()) {
    kokoroActive = true
    try {
      await speakKokoro(text)
      return
    } catch {
      kokoroActive = false
      // fall through to the browser voice for this sentence
    } finally {
      kokoroActive = false
    }
  }
  return web.speak(text)
}

export function stopSpeaking() {
  stopKokoro()
  web.stopSpeaking()
}

export const isSpeaking = () => (kokoroActive ? kokoroSpeaking() : web.isSpeaking())
export const currentViseme = () => (kokoroActive ? kokoroViseme() : web.currentViseme())
/** { klass: exact | words | guessed, now, next, toNext } for lib/lipsync.js; null when silent. */
export const visemeInfo = () => (kokoroActive ? kokoroVisemeInfo() : web.visemeInfo())
/** true once when a small emphasis gesture is due (only the natural voice has the timings). */
export const beatDue = () => (kokoroActive ? kokoroBeatDue() : false)
export const spokenChar = () => (kokoroActive ? kokoroSpokenChar() : web.spokenChar())
