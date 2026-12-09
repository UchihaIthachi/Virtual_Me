// Lip sync (docs/AVATAR-PLAN.md, Phase 5). Turns "which mouth shape is due now,
// which is next, and how soon" into smooth weights for the 15 viseme shapes.
//
// How good the timing is depends on the voice, so there are three classes and
// each is treated differently. The mouth never pretends to be more exact than it is.
//
//   exact     Kokoro: real viseme timestamps. Full strength, shapes overlap and
//             start early (lips move before the sound, as in real speech). Follows
//             the JALI model (Edwards et al., SIGGRAPH 2016): form before the sound,
//             hold, then let go; tongue sounds leave the lips to the vowels;
//             rounded lips move slower; a short pause does not shut the mouth.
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
  // exact: with the 60 ms look-ahead a shape starts forming about 120 ms before its
  // sound (JALI, Edwards et al. 2016). `swap` is the ease-out rate while another
  // shape takes over; `down` is the slower release into a pause (about 120 ms).
  // `hold`: a shape keeps its peak for this part of its sound before it lets go (JALI).
  exact: { strength: 0.7, lead: 0.06, up: 40, down: 20, swap: 40, hold: 0.75 },
  words: { strength: 0.5, lead: 0.09, up: 15, down: 10 },
  guessed: { strength: 0.38, lead: 0.12, up: 10, down: 8 },
}
const STOP = 20 // ease-out rate once the audio has ended (about 150 ms to rest)
const CLOSE = 40 // lips shut fast for P/B/M
/**
 * Kokoro shapes are looked up this far ahead, so the lips lead the sound. Early
 * lips are safe, late lips are not: viewers notice sound about 45 ms early but
 * only about 125 ms late (ITU-R BT.1359).
 */
export const EXACT_AHEAD_MS = 60
const SHUT_LEAD = 0.06 // P/B/M always get this long to close, so the lips are shut when the sound starts
const VOWELS = new Set(['viseme_aa', 'viseme_E', 'viseme_I', 'viseme_O', 'viseme_U'])
// Sounds made by the tongue: the lips stay near the vowel next to them (JALI).
const TONGUE = new Set(['viseme_DD', 'viseme_nn', 'viseme_kk'])
const TONGUE_WEIGHT = 0.5 // a tongue sound shows at half strength
const TONGUE_KEEP = 0.35 // and keeps this much of the neighbouring vowel
// Rounded or pushed-out lips move slower than the jaw (JALI: about 150 ms in and out).
const ROUNDED = new Set(['viseme_O', 'viseme_U', 'viseme_CH', 'viseme_RR'])
const ROUND_RATE = 20 // ease rate for rounded shapes (about 150 ms)
const ROUND_EARLY = 0.04 // so rounded shapes start this much earlier (s)
const SHORT_PAUSE_MS = 350 // a pause shorter than this is a breath inside a sentence, not a stop
const PAUSE_KEEP = 0.15 // part of the last shape kept during a short pause
const MERGE_GAP_MS = 30 // gaps shorter than two frames are not a pause (60 fps frame = 16.7 ms)
const MAX_OUTPUT_DELAY_MS = 400 // more than this is a wrong reading, not a real speaker delay

const ease = (cur, target, rate, dt) => target + (cur - target) * Math.exp(-rate * dt)
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

export function createLipSync() {
  const w = Object.fromEntries(VISEME_NAMES.map((k) => [k, 0]))
  const target = Object.fromEntries(VISEME_NAMES.map((k) => [k, 0]))

  // Add one shape to the targets. A tongue sound (only when `tongue` is on) is
  // weaker and keeps part of the vowel beside it, so the lips do not snap shut
  // between two vowels.
  function add(name, amount, tongue, vowelA, vowelB) {
    if (name === 'viseme_sil' || target[name] === undefined || amount <= 0) return
    if (!tongue || !TONGUE.has(name)) {
      target[name] += amount
      return
    }
    target[name] += amount * TONGUE_WEIGHT
    const vowel = VOWELS.has(vowelA) ? vowelA : VOWELS.has(vowelB) ? vowelB : null
    if (vowel) target[vowel] += amount * TONGUE_KEEP
  }

  /**
   * info: null when silent, else { klass, now, next, toNext } with viseme names
   * and seconds until `next` starts (null if unknown). Returns the weights object.
   *
   * The exact class may also give { prev, frac, nowMs, pauseMs, more } (see
   * timelineInfo). All of these are optional: without them the mouth simply
   * hands over to `next` during the last `lead` seconds.
   */
  function update(dt, info) {
    dt = Math.min(dt, 0.05)
    for (const k of VISEME_NAMES) target[k] = 0
    const c = info && CLASSES[info.klass]
    if (c && info.now) {
      const jali = !!c.hold // only the exact class knows enough for the rules below
      const tongue = jali && info.prev !== undefined
      // How long the hand-over to the next shape takes. Normally `lead`. With the
      // length of the current shape known, it waits until the shape has been held
      // for `hold` of its sound (the info is already looked up EXACT_AHEAD_MS
      // early, so that time is taken off).
      let win = c.lead
      let early = 0
      if (jali && Number.isFinite(info.nowMs) && info.now !== 'viseme_sil') {
        win = clamp(((1 - c.hold) * info.nowMs - EXACT_AHEAD_MS) / 1000, 0, c.lead)
        if (info.next === 'viseme_PP') win = Math.max(win, SHUT_LEAD)
      }
      if (jali && Number.isFinite(info.nowMs) && ROUNDED.has(info.next)) early = ROUND_EARLY
      // co-articulation: as the next shape approaches, hand over to it gradually
      let a = 0
      if (info.next && info.next !== info.now && info.toNext != null) {
        const to = Math.max(0, info.toNext - early)
        if (to < win) a = 1 - to / win
        else if (to <= 0) a = 1
      }
      add(info.now, c.strength * (1 - a), tongue, info.prev, info.next)
      if (a > 0) add(info.next, c.strength * a, tongue, info.now, null)
      // a short pause inside a sentence: the mouth stays a little open instead of
      // shutting, like a person taking a breath. A long pause or the end closes it.
      if (jali && info.now === 'viseme_sil' && info.more && info.pauseMs > 0 && info.pauseMs < SHORT_PAUSE_MS && info.prev) {
        add(info.prev, c.strength * PAUSE_KEEP * (1 - a), false)
      }
    }
    const closing = target.viseme_PP > 0.2
    // another shape is taking over (not a pause): the old one must let go as fast
    // as the new one comes in, or the two together would hit the cap
    let total = 0
    for (const k of VISEME_NAMES) total += target[k]
    const swapping = !!c && !!c.swap && total >= c.strength / 2
    for (const k of VISEME_NAMES) {
      const rising = target[k] > w[k]
      let rate = !c ? STOP : rising ? c.up : swapping ? c.swap : c.down
      if (c && c.hold && ROUNDED.has(k)) rate = Math.min(rate, ROUND_RATE)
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

/**
 * How much later the sound really leaves the speakers than the audio clock says,
 * in ms (Web Audio: AudioContext.outputLatency + baseLatency, both in seconds).
 * Bluetooth can add 100-300 ms. 0 when unknown.
 */
export function outputDelayMs(ctx) {
  if (!ctx) return 0
  const out = ctx.outputLatency || 0
  const base = ctx.baseLatency || 0
  if (!Number.isFinite(out) || !Number.isFinite(base)) return 0
  return clamp((out + base) * 1000, 0, MAX_OUTPUT_DELAY_MS)
}

// ---- Kokoro timeline helpers (pure; lib/kokoro.js passes its data in) ----
// timeline: [{ offsetMs, data: { visemes, vtimes, vdurations, words, wtimes } }]

// The timeline as a gap-free list of shapes [{ name, start, end }] in ms:
// repeats of one shape are joined, tiny gaps are closed, and real gaps become
// 'sil'. Built once per timeline (it is asked for on every frame).
const runsCache = new WeakMap()
function shapeRuns(timeline) {
  const hit = runsCache.get(timeline)
  if (hit && hit.segs === timeline.length) return hit.runs
  const runs = []
  for (const seg of timeline) {
    const { visemes = [], vtimes = [], vdurations = [] } = seg.data || {}
    for (let i = 0; i < visemes.length; i++) {
      const name = `viseme_${visemes[i]}`
      const start = seg.offsetMs + vtimes[i]
      const end = start + vdurations[i]
      if (!Number.isFinite(start) || !(end > start)) continue
      const last = runs[runs.length - 1]
      if (!last) {
        runs.push({ name, start, end })
        continue
      }
      const gap = start - last.end
      const same = last.name === name
      // the same shape again, back to back: one longer shape. Silence joins silence over any gap.
      if (same && (gap < MERGE_GAP_MS || name === 'viseme_sil')) {
        last.end = Math.max(last.end, end)
        continue
      }
      if (end <= last.end) continue // lies inside the shape before it
      if (gap < MERGE_GAP_MS) last.end = start // tiny gap or overlap: the earlier shape runs up to this one
      else if (last.name === 'viseme_sil') last.end = start
      else if (name === 'viseme_sil') {
        runs.push({ name, start: last.end, end })
        continue
      } else runs.push({ name: 'viseme_sil', start: last.end, end: start })
      runs.push({ name, start: Math.max(start, runs[runs.length - 1].end), end })
    }
  }
  runsCache.set(timeline, { segs: timeline.length, runs })
  return runs
}

/**
 * Shape due at time tMs, the next different one, and seconds until it starts.
 * Repeats of the same shape (back to back) count as one longer shape.
 *
 * Also, for the smoother (all optional there):
 *   prev     the shape before the current one, or null
 *   frac     0..1, how far through the current shape we are
 *   nowMs    length of the current shape in ms
 *   pauseMs  if the current shape is 'sil': its whole length in ms, else 0
 *   more     true if any real (non-sil) shape still comes later
 */
export function timelineInfo(timeline, tMs) {
  const runs = shapeRuns(timeline)
  let i = -1 // the last shape that has started
  for (let j = 0; j < runs.length && runs[j].start <= tMs; j++) i = j
  const cur = i >= 0 && tMs < runs[i].end ? runs[i] : null
  const nextRun = runs[i + 1] || null
  const prevRun = cur ? runs[i - 1] || null : i >= 0 ? runs[i] : null
  let more = false
  for (let j = i + 1; j < runs.length && !more; j++) more = runs[j].name !== 'viseme_sil'
  // outside every shape (before the first, after the last) it is silent
  const now = cur ? cur.name : 'viseme_sil'
  const start = cur ? cur.start : prevRun ? prevRun.end : Math.min(0, tMs)
  const end = cur ? cur.end : nextRun ? nextRun.start : null
  const nowMs = end === null ? 0 : end - start
  return {
    klass: 'exact',
    now,
    next: nextRun ? nextRun.name : null,
    toNext: nextRun ? (nextRun.start - tMs) / 1000 : null,
    prev: prevRun ? prevRun.name : null,
    frac: nowMs > 0 ? clamp((tMs - start) / nowMs, 0, 1) : 1,
    nowMs,
    pauseMs: now === 'viseme_sil' ? nowMs : 0,
    more,
  }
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
