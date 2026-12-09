// The small movements of a person standing still (replaces the plain sine
// `breath()` in lib/emotion.js and `createWeightShift()` in lib/gaze.js).
//
// Five layers, all tiny, all ADDED on top of the idle clip:
//   sway      the body is never quite still: a slow wander forward/back and side to side
//   shift     now and then the weight moves a little to the other side
//   breath    chest and shoulders rise on the inhale (shorter) and fall on the exhale (longer)
//   accent    one quick extra breath in, just before speech starts
//   fingers   now and then the fingers of one hand curl or relax a little
//
// Rules: nothing here touches Hips, legs or feet (the feet must not slide).
// The spine total stays under 2 degrees. The head turns the other way from the
// spine, so it stays nearly level and the eyes stay steady.
//
// Output each frame: bone name -> [x, y, z] radians to add. The same arrays are
// reused every frame. Bones with no base-clip track (maybe the fingers) are NOT
// reset by the compositor: the caller must add these on a fresh base pose.
// Pure JavaScript, unit-tested with a seeded random generator.

const DEG = Math.PI / 180
const TAU = Math.PI * 2
const MAX_DT = 0.05 // seconds; a longer frame is treated as this long (same cap as lib/gaze.js)

// --- 1. sway ---
// Quiet standing: mean power frequency about 0.32 Hz, 95% of power below about
// 1.1 Hz (posturography of healthy adults). Three sines per axis, no common period.
const SWAY_FREQ_X = [0.13, 0.29, 0.47] // Hz, forward/back
const SWAY_FREQ_Z = [0.17, 0.31, 0.53] // Hz, side to side
const SWAY_MIX = [0.35, 0.45, 0.2] // share of each sine (sums to 1); most energy near 0.3 Hz
export const SWAY_AMP = 0.4 * DEG // most the Spine sways on x or z (brief: about ±0.4°)
export const SWAY_SPINE1 = 0.5 // Spine1 takes half of what Spine does (brief)
export const HEAD_COUNTER = 0.6 // the head undoes 60% of the spine total (brief)
// how much sway each state keeps: a person paying attention stands a little stiller (to tune on video)
const SWAY_BY_STATE = { idle: 1, speaking: 1, thinking: 0.85, listening: 0.7 }
const SWAY_EASE = 1.5 // seconds to settle after a state change

// --- 2. weight shift ---
export const SHIFT_EVERY = [15, 40] // seconds between shifts (brief; to tune on video)
const SHIFT_TAKES = [2, 3] // seconds one shift lasts (brief)
export const SHIFT_MAX = 1.2 * DEG // largest side lean on Spine z (brief)
const SHIFT_MIN = 0.5 // a shift is at least this share of SHIFT_MAX, so it can be seen
export const SHIFT_SPINE2 = 0.4 // Spine2 leans back by 40%: the shoulders stay over the feet (brief)

// --- 3. breathing ---
export const RATE_MIN = 12 // breaths per minute at arousal 0 (resting adults: 12 to 20)
export const RATE_MAX = 18 // breaths per minute at arousal 1
const RATE_EASE = 1.5 // seconds for the rate to follow a change of arousal
export const INHALE_PART = 0.4 // inhale takes 40% of the cycle (brief)
const REST_PART = 0.08 // short rest at the end of the exhale; the exhale gets the other 52%
export const CHEST_AMP = 0.6 * DEG // Spine2 x at full inhale (brief)
export const BELLY_AMP = 0.3 * DEG // Spine1 x at full inhale (brief)
export const SHOULDER_AMP = 0.5 * DEG // shoulders rise this much at full inhale (brief)
// Sign for "chest lifts". In lib/gestures.js bow and lean ADD to spine x to bend
// forward, so lifting is minus. Taken from those gestures, not checked on video: flip here.
export const CHEST_SIGN = -1
// Axis and sign for "shoulder goes up". From the shrug in lib/gestures.js:
// RightShoulder z += and LeftShoulder z -= raise both. Not checked on video: flip here.
export const SHOULDER_AXIS = 2
export const SHOULDER_SIGN = { Left: -1, Right: 1 }
export const TALK_BOOST = 0.3 // depth and rate go up by at most 30% in long speech (brief)
const TALK_AFTER = 6 // seconds of speech before the boost starts (brief)
const TALK_HOLD = 5 // seconds the boost stays after speech stops (brief)
const TALK_EASE = 1.5 // seconds for the boost to come and go

// --- 4. inhale accent ---
export const ACCENT_AMP = 0.5 * DEG // extra chest lift on Spine2 x (brief)
const ACCENT_IN = 0.25 // seconds to rise (brief)
const ACCENT_OUT = 0.6 // seconds to let go (brief)
export const ACCENT_GAP = 1 // seconds: a second call sooner than this is ignored (brief)

// --- 5. fingers ---
export const FINGER_EVERY = [3, 8] // seconds between changes (brief)
const FINGER_TAKES = [0.6, 1.2] // seconds one change lasts (brief)
// The brief allows 2 to 4 degrees, but the curl axis is NOT confirmed on this rig
// (no gesture in lib/gestures.js moves a finger), so the amount stays at 2.
export const FINGER_MAX = 2 * DEG
export const FINGER_AXIS = 2 // unverified guess (usual for this kind of skeleton): flip here
export const FINGER_SIGN = { Left: 1, Right: -1 } // unverified guess: flip here
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky']
const FINGER_SHARE = [0.7, 0.85, 1, 0.9] // the fingers do not move as one block
const FINGER_MIN_STEP = 0.25 // a change is at least this share of FINGER_MAX

const CALM_FADE = 0.8 // seconds for sway, shift and fingers to fade in at the start and when calm mode changes

export const BREATH_BONES = ['Spine1', 'Spine2', 'LeftShoulder', 'RightShoulder']
export const FINGER_BONES = ['Left', 'Right'].flatMap((side) => FINGERS.map((f) => `${side}Hand${f}1`))
export const IDLE_BONES = ['Spine', 'Spine1', 'Spine2', 'Head', 'LeftShoulder', 'RightShoulder', ...FINGER_BONES]

// Most this layer ever adds to a bone, on any axis (radians). Worked out from the numbers above.
const SPINE_SUM = SWAY_AMP * (1 + SWAY_SPINE1) + SHIFT_MAX * (1 - SHIFT_SPINE2)
export const LIMITS = {
  Spine: SWAY_AMP + SHIFT_MAX,
  Spine1: SWAY_AMP * SWAY_SPINE1 + BELLY_AMP * (1 + TALK_BOOST),
  Spine2: CHEST_AMP * (1 + TALK_BOOST) + ACCENT_AMP,
  Head: HEAD_COUNTER * SPINE_SUM,
  LeftShoulder: SHOULDER_AMP * (1 + TALK_BOOST),
  RightShoulder: SHOULDER_AMP * (1 + TALK_BOOST),
  ...Object.fromEntries(FINGER_BONES.map((b) => [b, FINGER_MAX])),
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (p) => p * p * p * (p * (p * 6 - 15) + 10) // 0 -> 1 with no jerk at either end
const between = (range, r) => range[0] + (range[1] - range[0]) * r

/** How full the lungs are (0..1) at a point of the breath cycle (0..1). */
export function breathShape(p) {
  if (p < INHALE_PART) return 0.5 - 0.5 * Math.cos((Math.PI * p) / INHALE_PART)
  const out = 1 - INHALE_PART - REST_PART
  if (p < INHALE_PART + out) return 0.5 + 0.5 * Math.cos((Math.PI * (p - INHALE_PART)) / out)
  return 0
}

export function createIdle({ rand = Math.random } = {}) {
  const out = {}
  for (const name of IDLE_BONES) out[name] = [0, 0, 0]

  let clock = 0
  let calm = false
  // 1 = all layers, 0 = breathing only; fades when calm mode changes.
  // Starts at 0, so the first frames fade in from the base pose (no jump at start).
  let life = 0

  // sway
  const phaseX = SWAY_FREQ_X.map(() => rand() * TAU)
  const phaseZ = SWAY_FREQ_Z.map(() => rand() * TAU)
  let swayGain = 1
  let swayX = 0
  let swayZ = 0

  // weight shift
  const shift = { from: 0, to: 0, t: 1, takes: 1, cur: 0 }
  let shiftSide = rand() < 0.5 ? -1 : 1
  let nextShift = between(SHIFT_EVERY, rand())

  // breathing
  let phase = 0
  let baseRate = RATE_MIN + (RATE_MAX - RATE_MIN) * 0.4
  let talkFor = 0 // seconds of speech without a break
  let holdLeft = 0 // seconds the boost still has to stay
  let boost = 0 // 0..1

  // inhale accent
  let accentAge = 99 // seconds since the last accepted inhale()

  // fingers
  const hands = ['Left', 'Right'].map((side) => ({ side, from: 0, to: 0, t: 1, takes: 1, cur: 0 }))
  let nextFinger = between(FINGER_EVERY, rand())

  const events = { shifts: [], fingers: [] } // start times, for tests
  const note = (list) => {
    list.push(clock)
    if (list.length > 200) list.shift()
  }

  /** A quick visible breath in. Call just before speech starts. */
  function inhale() {
    if (calm || accentAge < ACCENT_GAP) return false
    accentAge = 0
    return true
  }

  /** Reduced motion: breathing only. */
  function setCalm(on) {
    calm = !!on
  }

  function update(dt, { speaking = false, arousal = 0.4, state = 'idle' } = {}) {
    dt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), MAX_DT) : 0
    clock += dt
    life = clamp01(life + (calm ? -dt : dt) / CALM_FADE)
    const k = smooth(life)

    // 1. sway
    swayGain += ((SWAY_BY_STATE[state] ?? 1) - swayGain) * (1 - Math.exp(-dt / SWAY_EASE))
    swayX = 0
    swayZ = 0
    for (let i = 0; i < 3; i++) {
      swayX += SWAY_MIX[i] * Math.sin(TAU * SWAY_FREQ_X[i] * clock + phaseX[i])
      swayZ += SWAY_MIX[i] * Math.sin(TAU * SWAY_FREQ_Z[i] * clock + phaseZ[i])
    }
    swayX *= SWAY_AMP * swayGain
    swayZ *= SWAY_AMP * swayGain

    // 2. weight shift: to the other side each time, slowly
    nextShift -= dt
    if (nextShift <= 0) {
      nextShift += between(SHIFT_EVERY, rand())
      shiftSide = -shiftSide
      shift.from = shift.cur
      shift.to = shiftSide * SHIFT_MAX * (SHIFT_MIN + (1 - SHIFT_MIN) * rand())
      shift.takes = between(SHIFT_TAKES, rand())
      shift.t = 0
      note(events.shifts)
    }
    if (shift.t < 1) {
      shift.t = Math.min(1, shift.t + dt / shift.takes)
      shift.cur = shift.from + (shift.to - shift.from) * smooth(shift.t)
    }

    // 3. breathing: deeper and faster in long speech, and for a while after
    if (speaking) {
      talkFor += dt
      if (talkFor > TALK_AFTER) holdLeft = TALK_HOLD
    } else {
      talkFor = 0
      holdLeft = Math.max(0, holdLeft - dt)
    }
    boost += ((holdLeft > 0 ? 1 : 0) - boost) * (1 - Math.exp(-dt / TALK_EASE))
    const a = Number.isFinite(arousal) ? clamp01(arousal) : 0.4
    baseRate += (RATE_MIN + (RATE_MAX - RATE_MIN) * a - baseRate) * (1 - Math.exp(-dt / RATE_EASE))
    const more = 1 + TALK_BOOST * boost
    phase += ((baseRate * more) / 60) * dt
    phase -= Math.floor(phase)
    const air = breathShape(phase) * more

    // 4. inhale accent
    accentAge += dt
    let accent = 0
    if (accentAge < ACCENT_IN) accent = smooth(accentAge / ACCENT_IN)
    else if (accentAge < ACCENT_IN + ACCENT_OUT) accent = 1 - smooth((accentAge - ACCENT_IN) / ACCENT_OUT)

    // 5. fingers: one hand at a time, then held
    nextFinger -= dt
    if (nextFinger <= 0) {
      nextFinger += between(FINGER_EVERY, rand())
      const h = hands[rand() < 0.5 ? 0 : 1]
      let to = rand() * FINGER_MAX
      // too close to where it is now: go to the far end instead, so something is seen
      if (Math.abs(to - h.cur) < FINGER_MIN_STEP * FINGER_MAX) to = h.cur > FINGER_MAX / 2 ? to * 0.3 : FINGER_MAX - to * 0.3
      h.from = h.cur
      h.to = to
      h.takes = between(FINGER_TAKES, rand())
      h.t = 0
      note(events.fingers)
    }
    for (const h of hands) {
      if (h.t < 1) {
        h.t = Math.min(1, h.t + dt / h.takes)
        h.cur = h.from + (h.to - h.from) * smooth(h.t)
      }
      for (let i = 0; i < FINGERS.length; i++) {
        out[`${h.side}Hand${FINGERS[i]}1`][FINGER_AXIS] = FINGER_SIGN[h.side] * h.cur * FINGER_SHARE[i] * k
      }
    }

    // put it together
    const sx = swayX * k
    const sz = swayZ * k
    const lean = shift.cur * k
    out.Spine[0] = sx
    out.Spine[2] = sz + lean
    out.Spine1[0] = sx * SWAY_SPINE1 + CHEST_SIGN * BELLY_AMP * air
    out.Spine1[2] = sz * SWAY_SPINE1
    out.Spine2[0] = CHEST_SIGN * (CHEST_AMP * air + ACCENT_AMP * accent * k)
    out.Spine2[2] = -lean * SHIFT_SPINE2
    // the head undoes most of what the spine did (sway and lean, not the breath)
    out.Head[0] = -HEAD_COUNTER * sx * (1 + SWAY_SPINE1)
    out.Head[2] = -HEAD_COUNTER * (out.Spine[2] + out.Spine1[2] + out.Spine2[2])
    out.LeftShoulder[SHOULDER_AXIS] = SHOULDER_SIGN.Left * SHOULDER_AMP * air
    out.RightShoulder[SHOULDER_AXIS] = SHOULDER_SIGN.Right * SHOULDER_AMP * air
    return out
  }

  return {
    update,
    inhale,
    setCalm,
    events,
    /** where in the breath cycle we are: 0 = start of the inhale */
    get breathPhase() { return phase },
    /** breaths per minute right now */
    get rate() { return baseRate * (1 + TALK_BOOST * boost) },
    /** for tests: the side-to-side sway on Spine alone, and the lean alone (radians) */
    get swayZ() { return swayZ },
    get lean() { return shift.cur },
  }
}
