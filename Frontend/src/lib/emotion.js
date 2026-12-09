// A small emotion engine for the face. Instead of snapping from one expression
// to the next, several expressions are held at once with weights that ease in,
// settle and fade, plus micro-expressions and eye movement:
//
//   blend      new expression rises to 1 in about half a second, holds, then
//              settles to ~0.6 while talking and ~0.3 when done; the previous one
//              fades out over about 2 s (slow in, slower out, no snapping)
//   fade       an expression left alone for 30 s goes back to the rest face
//   mood       a slow value that carries over between replies and tints the rest face
//   asymmetry  one side of the face is a little stronger, and no two sets are identical
//   arousal    how "awake" the face is (laugh/surprised high, sad low): drives
//              blink rate and how busy the eyes are
//   micro      brow flash when a sentence starts, half-smile when it ends
//              when idle, a tiny brow lift, squint or lip twitch every few seconds
//   gaze       small eye saccades; up-left while thinking; back to the viewer
//              when a sentence starts; small hops between the viewer's eyes and
//              mouth while looking at the viewer
//
// Pure JavaScript (no three.js), so it can be unit-tested.

const AROUSAL = { laugh: 0.9, surprised: 0.9, crazy: 0.9, angry: 0.8, funnyFace: 0.75, proud: 0.65, love: 0.6, curious: 0.6, confident: 0.55, smile: 0.5, thinking: 0.45, embarrassed: 0.45, default: 0.4, sad: 0.2, apologetic: 0.3 }

// how pleasant each emotion is, -1..1 (the rest count as 0): moves the mood
const VALENCE = { laugh: 0.8, love: 0.8, proud: 0.7, smile: 0.6, confident: 0.5, curious: 0.3, embarrassed: -0.3, apologetic: -0.4, sad: -0.7 }

const LN10 = Math.log(10)
// rise: 90% of the target in 0.5 s (Schmidt et al. 2009: real smiles form in 0.5-0.6 s; "fake" ones snap on in 0.13 s)
const RISE = LN10 / 0.5
// surprise is the one fast face: 90% in 0.2 s (still slower than a "fake" 0.13 s snap)
const RISE_FAST = LN10 / 0.2
const FAST = { surprised: true }
// fall: down to 10% in 2 s (Krumhuber et al.: smiles rated genuine release over about 2 s)
const FALL = LN10 / 2
// full strength until this age: 0.5 s to form + 1.3 s hold (Krumhuber et al.: genuine smiles hold about 1.3 s)
const HOLD_UNTIL = 1.8
// an emotion left alone fades to the rest face after this many seconds (ALMA: emotions decay within 20-60 s)
const FADE_AFTER = 30
// mood rests here: mildly positive, fits a friendly portfolio (ALMA: a default mood the face returns to)
const MOOD_DEFAULT = 0.15
// each set() moves the mood this share of the way to the emotion's valence (ALMA: emotions push the mood a little)
const MOOD_STEP = 0.25
// mood is half way back to its default after 5 minutes (ALMA: full return takes 10-20 minutes)
const MOOD_DECAY = Math.LN2 / 300
// biggest mood tint on the rest face, reached at mood +1 / -1 (kept tiny: the mood should be felt, not seen)
const TINT_SMILE = 0.06
const TINT_CHEEK = 0.03
const TINT_BROW = 0.05
// the stronger side of the face gets +4%, the other -4% (real faces are never mirrored)
const ASYMMETRY = 0.04
// each set() is up to 8% bigger or smaller, so the same emotion never looks identical twice
const VARIATION = 0.08
// an aim this close to the centre (eye units) means "looking at the viewer"
const NEAR_CENTRE = 0.15
// face triangle: people look at the other's left eye, right eye and mouth in turn (Yarbus 1967), in eye units
const TRIANGLE = [[-0.08, 0.04], [0.08, 0.04], [0, -0.12]]
// seconds between two hops on the triangle (fixations on a face last about 0.3-1 s)
const HOP_MIN = 0.3
const HOP_MAX = 1.0
// own saccade range while lib/gaze.js aims somewhere else: small, so the eyes stay on the target
const AIM_RANGE = 0.08
// idle micro-movements: one every 4-9 s, 0.4-0.8 s long (a resting face is never fully still)
const IDLE_GAP_MIN = 4
const IDLE_GAP_MAX = 9
const IDLE_DUR_MIN = 0.4
const IDLE_DUR_MAX = 0.8
const IDLE_BROW = 0.08
const IDLE_SQUINT = 0.08
const IDLE_LIP = 0.07

const approach = (cur, target, lambda, dt) => target + (cur - target) * Math.exp(-lambda * dt)
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const clampMood = (v) => (v < -1 ? -1 : v > 1 ? 1 : v)

/**
 * idleMicro: false switches off the tiny random movements of an idle face
 * (tests, reduced motion).
 */
export function createEmotionEngine(expressions, rest = {}, rand = Math.random, { idleMicro = true } = {}) {
  const w = new Map() // name -> { weight, target, age, gain }
  let primary = null
  let arousal = 0.4
  let mood = MOOD_DEFAULT // slow valence, -1..1
  let calm = false // reduced motion: no triangle hops, no idle micro-movements
  // one side of the face is the stronger one for the whole life of the engine
  const strongSide = rand() < 0.5 ? 'Left' : 'Right'
  const weakSide = strongSide === 'Left' ? 'Right' : 'Left'
  let idleNext = IDLE_GAP_MIN + rand() * (IDLE_GAP_MAX - IDLE_GAP_MIN)
  let corner = -1 // which point of the face triangle the eyes are on
  const micro = [] // { morphs, start, dur, t }
  let clock = 0

  // gaze in "eye units": x right/left, y up/down, roughly -1..1
  const gaze = { x: 0, y: 0, tx: 0, ty: 0, next: 0.8, ax: 0, ay: 0 }
  let thinking = false

  /** strength 0..1: how big the expression is (small reactions use about 0.6). */
  function set(name, strength = 1) {
    const key = expressions[name] ? name : null
    // every emotion leaves a small trace in the mood
    mood = clampMood(mood + ((VALENCE[name] ?? 0) - mood) * MOOD_STEP)
    // a little bigger or smaller each time
    const gain = key ? clamp01(strength * (1 + (rand() * 2 - 1) * VARIATION)) : 0
    if (key === primary) {
      if (key) {
        w.get(key).age = 0
        w.get(key).gain = gain
      }
      return
    }
    for (const [n, s] of w) if (n !== key) s.target = 0
    if (key) {
      const s = w.get(key) || { weight: 0, target: 1, age: 0 }
      s.gain = gain
      s.target = gain
      s.age = 0
      w.set(key, s)
    }
    primary = key
    arousal = AROUSAL[key || 'default'] ?? 0.4
    thinking = key === 'thinking'
  }

  /** A quick extra movement on top, e.g. a brow flash. */
  function flash(morphs, dur = 0.3) {
    micro.push({ morphs, start: clock, dur })
  }

  const browFlash = () => flash({ browInnerUp: 0.35, browOuterUpLeft: 0.25, browOuterUpRight: 0.25 }, 0.32)
  /** A small brow lift with a stressed word. */
  const emphasis = () => flash({ browInnerUp: 0.14, browOuterUpLeft: 0.1, browOuterUpRight: 0.1 }, 0.3)
  const halfSmile = () => flash({ mouthSmileLeft: 0.22, mouthSmileRight: 0.22 }, 0.7)

  /** Where lib/gaze.js wants the eyes (eye units, -1..1); eased fast, like a saccade. */
  let aimX = 0
  let external = false
  let aimY = 0
  function aim(x, y) {
    external = true // from now on "look away while thinking" comes from lib/gaze.js
    aimX = x
    aimY = y
  }

  /** Eyes back to the viewer (start of a sentence / the key point). */
  function lookAtViewer() {
    gaze.tx = 0
    gaze.ty = 0
    gaze.next = 0.9 + rand() * 0.8
  }

  /** Reduced motion: no hops between the viewer's eyes and mouth, no idle micro-movements. */
  function setCalm(on) {
    calm = !!on
  }

  // one tiny movement of the upper face or a lip corner, so an idle face is never frozen
  function idleFlash() {
    const pick = rand()
    const dur = IDLE_DUR_MIN + rand() * (IDLE_DUR_MAX - IDLE_DUR_MIN)
    if (pick < 1 / 3) flash({ browInnerUp: IDLE_BROW }, dur)
    else if (pick < 2 / 3) flash({ eyeSquintLeft: IDLE_SQUINT, eyeSquintRight: IDLE_SQUINT }, dur)
    else flash(rand() < 0.5 ? { mouthSmileLeft: IDLE_LIP } : { mouthSmileRight: IDLE_LIP }, dur)
  }

  function update(dt, speaking) {
    clock += dt
    // the mood drifts slowly back to its default
    mood = approach(mood, MOOD_DEFAULT, MOOD_DECAY, dt)
    for (const [n, s] of w) {
      s.age += dt
      if (n === primary && !speaking && s.age > FADE_AFTER) {
        // nobody feels one thing for ever: let it go, back to the rest face
        primary = null
        arousal = AROUSAL.default
        thinking = false
        s.target = 0
      }
      if (n === primary) s.target = (s.gain ?? 1) * (s.age < HOLD_UNTIL ? 1 : speaking ? 0.6 : 0.3)
      // slow in, slower out
      const rate = s.target > s.weight ? (FAST[n] ? RISE_FAST : RISE) : FALL
      s.weight = approach(s.weight, s.target, rate, dt)
      if (s.target === 0 && s.weight < 0.01) w.delete(n)
    }
    for (let i = micro.length - 1; i >= 0; i--) if (clock - micro[i].start > micro[i].dur) micro.splice(i, 1)

    // idle face: a tiny movement now and then, only when nothing else is going on
    if (idleMicro && !calm && !speaking && micro.length === 0) {
      idleNext -= dt
      if (idleNext <= 0) {
        idleFlash()
        idleNext = IDLE_GAP_MIN + rand() * (IDLE_GAP_MAX - IDLE_GAP_MIN)
      }
    }

    // saccades: busier when aroused or talking, slow drift while listening
    gaze.next -= dt
    if (gaze.next <= 0) {
      const atViewer = external && Math.abs(aimX) < NEAR_CENTRE && Math.abs(aimY) < NEAR_CENTRE
      if (atViewer && !calm) {
        // looking at the viewer: hop to another point of the face triangle
        const step = corner < 0 ? Math.floor(rand() * 3) : 1 + Math.floor(rand() * 2)
        corner = (Math.max(corner, 0) + Math.min(step, 2)) % 3
        gaze.tx = TRIANGLE[corner][0]
        gaze.ty = TRIANGLE[corner][1]
        gaze.next = HOP_MIN + rand() * (HOP_MAX - HOP_MIN)
      } else {
        corner = -1
        if (thinking && !external) {
          gaze.tx = -0.5 - rand() * 0.3
          gaze.ty = 0.5 + rand() * 0.3
        } else {
          // with an outside aim the eyes stay close to it
          const range = external ? AIM_RANGE : speaking ? 0.22 : 0.35
          gaze.tx = (rand() * 2 - 1) * range
          gaze.ty = (rand() * 2 - 1) * range * 0.6
        }
        const busy = 0.5 + arousal + (speaking ? 0.4 : 0)
        gaze.next = (0.6 + rand() * 2.2) / busy
      }
    }
    // saccades are fast
    gaze.ax = approach(gaze.ax, aimX, 30, dt)
    gaze.ay = approach(gaze.ay, aimY, 30, dt)
    gaze.x = approach(gaze.x, gaze.tx, 30, dt)
    gaze.y = approach(gaze.y, gaze.ty, 30, dt)
  }

  // stronger side a little more, the other a little less; eyes and the rest face stay even
  function sideScale(key) {
    if (key.startsWith('eyeLook') || key.startsWith('eyeBlink')) return 1
    if (key.endsWith(strongSide)) return 1 + ASYMMETRY
    if (key.endsWith(weakSide)) return 1 - ASYMMETRY
    return 1
  }

  // what the mood adds to the rest face: a hint of a smile when good, a hint of worry when low.
  // Counted from the default mood up, so a fresh engine shows the plain rest face.
  function moodTint(key) {
    if (mood > MOOD_DEFAULT) {
      const up = (mood - MOOD_DEFAULT) / (1 - MOOD_DEFAULT)
      if (key === 'mouthSmileLeft' || key === 'mouthSmileRight') return up * TINT_SMILE
      if (key === 'cheekSquintLeft' || key === 'cheekSquintRight') return up * TINT_CHEEK
    } else if (mood < 0 && key === 'browInnerUp') return -mood * TINT_BROW
    return 0
  }

  /** Target value 0..1 for one ARKit morph, from blended expressions + micro + gaze. */
  function value(key) {
    let total = 0
    let sum = 0
    const side = sideScale(key)
    for (const [n, s] of w) {
      total += s.weight
      const v = expressions[n]?.[key]
      if (v) sum += v * s.weight * side
    }
    // rest face (with its mood tint) fills whatever the expressions don't
    sum += ((rest[key] || 0) + moodTint(key)) * Math.max(0, 1 - total)
    for (const m of micro) {
      const p = (clock - m.start) / m.dur
      const env = Math.sin(Math.PI * Math.min(1, Math.max(0, p)))
      if (m.morphs[key]) sum += m.morphs[key] * env * side
    }
    sum += gazeMorph(key)
    return clamp01(sum)
  }

  // ARKit eye morphs: x > 0 = eyes to the avatar's left (viewer's right)
  function gazeMorph(key) {
    if (!key.startsWith('eyeLook')) return 0
    // own small eye movements + where lib/gaze.js is aiming
    const x = Math.max(-1, Math.min(1, gaze.x + gaze.ax))
    const y = Math.max(-1, Math.min(1, gaze.y + gaze.ay))
    const g = 0.55 // morph strength per eye unit
    switch (key) {
      case 'eyeLookOutLeft': return x > 0 ? x * g : 0
      case 'eyeLookInRight': return x > 0 ? x * g : 0
      case 'eyeLookInLeft': return x < 0 ? -x * g : 0
      case 'eyeLookOutRight': return x < 0 ? -x * g : 0
      case 'eyeLookUpLeft':
      case 'eyeLookUpRight': return y > 0 ? y * g : 0
      case 'eyeLookDownLeft':
      case 'eyeLookDownRight': return y < 0 ? -y * g : 0
      default: return 0
    }
  }

  /** Milliseconds until the next blink: calmer face blinks less. */
  function blinkDelay() {
    const base = 1400 + rand() * 3600
    return base * (1.25 - arousal * 0.5)
  }

  return {
    set,
    update,
    value,
    browFlash,
    halfSmile,
    emphasis,
    lookAtViewer,
    aim,
    setCalm,
    blinkDelay,
    get mood() {
      return mood
    },
    get strongSide() {
      return strongSide
    },
    get arousal() {
      return arousal
    },
    get gaze() {
      return { x: gaze.x, y: gaze.y }
    },
    weights: () => Object.fromEntries([...w].map(([n, s]) => [n, s.weight])),
  }
}

/** Slow breathing for the chest: radians to add to the spine's x rotation. */
export const breath = (t, arousal = 0.4) => Math.sin((t * 2 * Math.PI) / (4.6 - arousal * 1.4)) * 0.012
