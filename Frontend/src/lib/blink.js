// When and how the avatar blinks.
//
// The old blink was a timer: a random wait, then 200 ms, the same in every state.
// Real blinks are not like that:
//   - people blink more while talking and much less while reading
//   - the lids close fast and open slowly
//   - some blinks do not close all the way, some come in pairs
//   - a big jump of the eyes nearly always comes with a blink
//   - a listener sometimes gives a long, slow blink ("I got that")
//
// This module is driven once per frame. It returns how far each upper lid is
// closed (0 = open, 1 = shut), already shaped, so the caller sets the two
// eyeBlink face shapes directly.
// Pure JavaScript, unit-tested with a seeded random generator.

const DEG = Math.PI / 180

// Blinks per minute. Bentivoglio et al. 1997: 26 in conversation, 17 at rest, 4.5 reading.
export const RATE = { idle: 17, listening: 17, thinking: 20, speaking: 26, reading: 5 }
// Arousal moves the rate by this much at most, up or down (our own choice, kept small).
export const AROUSAL_SWING = 0.15
const AROUSAL_NEUTRAL = 0.4
// Never two blink starts closer than this, except a planned double blink.
export const MIN_GAP = 0.8
// The random part of a gap is cut off at this many times its mean, so no endless stare.
const GAP_CUT = 3
const GAP_CUT_MEAN = 1 - (1 + GAP_CUT) * Math.exp(-2 * GAP_CUT) // mean of the cut-off draw

// Lid timing in seconds. Sforza et al. 2008: closing is 40-47% faster than opening.
export const CLOSE = 0.07
export const SHUT = 0.03
export const OPEN = 0.13
// Variety (typical figures from the blink literature; starting values).
export const INCOMPLETE_CHANCE = 0.15 // the lids stop at 0.5-0.7
export const DOUBLE_CHANCE = 0.08 // a second blink follows
const DOUBLE_WAIT = [0.15, 0.25] // seconds between the two
export const MAX_LEAD = 0.02 // one eye may start this much before the other

// Blinks that come with eye jumps. Evinger et al. 1994: rare with small jumps,
// nearly always with jumps above about 30 degrees.
export const SHIFT_MAYBE = 15 * DEG
export const SHIFT_ALWAYS = 30 * DEG

// Long blinks of a listener last 410-600 ms. Hömke, Holler & Levinson 2018.
// The drawn length leaves room for the eye lead and one frame of rounding.
const LONG_TOTAL = [0.43, 0.56]
const LONG_CLOSE = 0.09
const LONG_OPEN = 0.17

// trigger() is ignored this long after a blink ended
export const REFRACTORY = 0.25

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const smooth = (x) => x * x * (3 - 2 * x)

export function createBlinker({ rand = Math.random } = {}) {
  let clock = 0
  let count = 0
  const log = [] // { t, kind, peak, cause }, for tests
  let blink = null // the blink in progress
  let sinceStart = 99 // seconds since the last blink started
  let sinceEnd = 99 // seconds since the last blink ended
  let second = false // a second blink of a pair is planned
  let secondIn = 0 // and starts in this many seconds
  let mean = meanGap('idle', AROUSAL_NEUTRAL) // the mean the waiting time was drawn with
  let next = drawGap(mean) // seconds until the next blink by itself

  /** Mean seconds between ordinary blinks for this state and arousal. */
  function meanGap(state, arousal) {
    const perMinute = RATE[state] ?? RATE.idle
    const swing = clamp((arousal - AROUSAL_NEUTRAL) / AROUSAL_NEUTRAL, -1, 1) * AROUSAL_SWING
    // double blinks add to the count, so the ordinary ones are spaced a little wider
    return (60 / (perMinute * (1 + swing))) * (1 + DOUBLE_CHANCE)
  }

  /**
   * An uneven gap: at least MIN_GAP, then a draw with many short waits and a few long ones
   * (two exponential draws averaged: skewed like real blink gaps, but less wild than one).
   */
  function drawGap(m) {
    const draw = Math.min(-(Math.log(1 - rand()) + Math.log(1 - rand())) / 2, GAP_CUT)
    return MIN_GAP + (draw * Math.max(m - MIN_GAP, 0)) / GAP_CUT_MEAN
  }

  /** cause: auto (by itself) · double (second of a pair) · gaze · trigger */
  function start(kind, cause) {
    const lead = rand() * MAX_LEAD
    const leftFirst = rand() < 0.5
    let close = CLOSE
    let shut = SHUT
    let open = OPEN
    let peak = 1
    if (kind === 'long') {
      close = LONG_CLOSE
      open = LONG_OPEN
      shut = LONG_TOTAL[0] + rand() * (LONG_TOTAL[1] - LONG_TOTAL[0]) - close - open
    } else if (cause === 'auto' || cause === 'double') {
      if (rand() < INCOMPLETE_CHANCE) peak = 0.5 + rand() * 0.2
    }
    second = false
    let wait = -1
    if (cause === 'auto' && rand() < DOUBLE_CHANCE) wait = DOUBLE_WAIT[0] + rand() * (DOUBLE_WAIT[1] - DOUBLE_WAIT[0])
    blink = { t: 0, close, shut, open, peak, wait, leadL: leftFirst ? 0 : lead, leadR: leftFirst ? lead : 0, end: close + shut + open + lead }
    count++
    sinceStart = 0
    next = drawGap(mean)
    log.push({ t: clock, kind, peak, cause })
    if (log.length > 200) log.shift()
  }

  /** How far one lid is closed, t seconds into its own blink. */
  function lid(b, t) {
    if (t <= 0) return 0
    if (t < b.close) return b.peak * smooth(t / b.close)
    t -= b.close
    if (t < b.shut) return b.peak
    t -= b.shut
    if (t < b.open) return b.peak * (1 - smooth(t / b.open))
    return 0
  }

  /** Blink now. kind: normal · long. Ignored during a blink and just after one. */
  function trigger(kind = 'normal') {
    if (blink || sinceEnd < REFRACTORY) return
    start(kind === 'long' ? 'long' : 'normal', 'trigger')
  }

  function update(dt, { state = 'idle', arousal = 0.4, gazeShift = 0 } = {}) {
    dt = Math.min(dt, 0.05)
    clock += dt
    sinceStart += dt

    // a new state or arousal stretches or shrinks the wait that is left; it never starts a blink
    const m = meanGap(state, arousal)
    if (m !== mean) {
      next *= m / mean
      mean = m
    }
    next -= dt

    if (blink) {
      blink.t += dt
      if (blink.t >= blink.end) {
        second = blink.wait >= 0
        secondIn = blink.wait
        blink = null
        sinceEnd = 0
      }
    } else {
      sinceEnd += dt
      secondIn -= dt
    }

    if (!blink) {
      const shift = Math.abs(gazeShift)
      if (shift > SHIFT_ALWAYS || (shift >= SHIFT_MAYBE && rand() < 0.5)) start('normal', 'gaze')
      else if (second && secondIn <= dt * 0.5) start('normal', 'double')
      else if (!second && next <= 0 && sinceStart >= MIN_GAP && sinceEnd >= REFRACTORY) start('normal', 'auto')
    }

    if (!blink) return { left: 0, right: 0 }
    return { left: lid(blink, blink.t - blink.leadL), right: lid(blink, blink.t - blink.leadR) }
  }

  return { update, trigger, log, get count() { return count } }
}

/**
 * The lids follow the eyes up and down. eyeY: -1 = fully down, +1 = fully up.
 * Looking down lowers the upper lid (close); looking up opens the eye wider (wide).
 * The 0.25 and 0.2 are starting values, to be tuned on video.
 */
export const LID_DOWN = 0.25
export const LID_UP = 0.2
export function lidFollow(eyeY) {
  const y = clamp(eyeY, -1, 1)
  return { close: y < 0 ? -y * LID_DOWN : 0, wide: y > 0 ? y * LID_UP : 0 }
}
