// Lip sync (docs/AVATAR-PLAN.md, Phase 5). Turns "which mouth shape is due now,
// which is next, and how soon" into smooth weights for the 15 viseme shapes.
//
// How good the timing is depends on the voice, so there are three classes and
// each is treated differently. The mouth never pretends to be more exact than it is.
//
//   exact     Kokoro: real viseme timestamps. Full strength, shapes overlap and
//             start a little early (lips move before the sound, as in real speech).
//   words     Browser voice that reports each word: shapes guessed from the
//             letters, re-synced per word. Weaker and smoother.
//   guessed   Browser voice with no word events: pure estimate. Gentle movement only.
//
// Rules for all: one-frame flicker is smoothed away; the mouth closes fully for
// P/B/M; the total opening is capped; the mouth stops within about 150 ms of the
// audio ending. Pure JavaScript, unit-tested.

export const VISEME_NAMES = ['viseme_sil', 'viseme_PP', 'viseme_FF', 'viseme_TH', 'viseme_DD', 'viseme_kk', 'viseme_CH', 'viseme_SS', 'viseme_nn', 'viseme_RR', 'viseme_aa', 'viseme_E', 'viseme_I', 'viseme_O', 'viseme_U']

export const CLASSES = {
  //          peak weight, how early the next shape starts (s), ease in / out rates
  exact: { strength: 0.7, lead: 0.06, up: 26, down: 15 },
  words: { strength: 0.5, lead: 0.09, up: 15, down: 10 },
  guessed: { strength: 0.38, lead: 0.12, up: 10, down: 8 },
}
const STOP = 20 // ease-out rate once the audio has ended (about 150 ms to rest)
const CLOSE = 40 // lips shut fast for P/B/M
/** Kokoro shapes are looked up this far ahead, so the lips lead the sound slightly. */
export const EXACT_AHEAD_MS = 40

const ease = (cur, target, rate, dt) => target + (cur - target) * Math.exp(-rate * dt)

export function createLipSync() {
  const w = Object.fromEntries(VISEME_NAMES.map((k) => [k, 0]))
  const target = Object.fromEntries(VISEME_NAMES.map((k) => [k, 0]))

  /**
   * info: null when silent, else { klass, now, next, toNext } with viseme names
   * and seconds until `next` starts (null if unknown). Returns the weights object.
   */
  function update(dt, info) {
    dt = Math.min(dt, 0.05)
    for (const k of VISEME_NAMES) target[k] = 0
    const c = info && CLASSES[info.klass]
    if (c && info.now) {
      // co-articulation: as the next shape approaches, hand over to it gradually
      let a = 0
      if (info.next && info.next !== info.now && info.toNext != null && info.toNext < c.lead) a = 1 - Math.max(0, info.toNext) / c.lead
      if (info.now !== 'viseme_sil' && target[info.now] !== undefined) target[info.now] += c.strength * (1 - a)
      if (a > 0 && info.next !== 'viseme_sil' && target[info.next] !== undefined) target[info.next] += c.strength * a
    }
    const closing = target.viseme_PP > 0.2
    for (const k of VISEME_NAMES) {
      const rising = target[k] > w[k]
      let rate = !c ? STOP : rising ? c.up : c.down
      if (c && closing) rate = k === 'viseme_PP' ? CLOSE : Math.max(rate, CLOSE) // P/B/M: shut now, everything else lets go
      w[k] = ease(w[k], target[k], rate, dt)
      if (w[k] < 0.002) w[k] = 0
    }
    // cap the total opening, so overlapping shapes never add up to a gaping mouth
    const cap = c ? c.strength : 0.7
    let sum = 0
    for (const k of VISEME_NAMES) sum += w[k]
    if (sum > cap) for (const k of VISEME_NAMES) w[k] *= cap / sum
    return w
  }

  return { update, weights: w }
}

// ---- Kokoro timeline helpers (pure; lib/kokoro.js passes its data in) ----
// timeline: [{ offsetMs, data: { visemes, vtimes, vdurations, words, wtimes } }]

/** Shape due at time tMs, the next different one, and seconds until it starts. */
export function timelineInfo(timeline, tMs) {
  let now = 'viseme_sil'
  let next = null
  let toNext = null
  for (const seg of timeline) {
    const { visemes = [], vtimes = [], vdurations = [] } = seg.data
    for (let i = 0; i < visemes.length; i++) {
      const start = seg.offsetMs + vtimes[i]
      const end = start + vdurations[i]
      if (tMs >= start && tMs < end) now = `viseme_${visemes[i]}`
      else if (start > tMs && next === null) {
        next = `viseme_${visemes[i]}`
        toNext = (start - tMs) / 1000
      }
    }
    if (next !== null) break
  }
  return { klass: 'exact', now, next, toNext }
}

const SMALL = new Set('a an the of to in on at by for and or but is are was were be been it its he she his her they them this that with as from has have had not do does did so if then than which who what when where how why'.split(' '))

/**
 * Words worth a small emphasis gesture: numbers and longer content words, at
 * least `gapMs` apart. Returns start times in ms. (No pitch data is available,
 * so this is a text guess at where the stress falls.)
 */
export function pickBeats(timeline, gapMs = 1500) {
  const out = []
  let last = -Infinity
  for (const seg of timeline) {
    const { words = [], wtimes = [] } = seg.data
    for (let i = 0; i < words.length; i++) {
      const word = String(words[i]).toLowerCase().replace(/[^a-z0-9]/g, '')
      const t = seg.offsetMs + wtimes[i]
      const strong = /\d/.test(word) || (word.length >= 6 && !SMALL.has(word))
      if (strong && t - last >= gapMs && t > 300) {
        out.push(t)
        last = t
      }
    }
  }
  return out
}
