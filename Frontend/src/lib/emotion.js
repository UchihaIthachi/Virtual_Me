// A small emotion engine for the face. Instead of snapping from one expression
// to the next, several expressions are held at once with weights that ease in,
// settle and fade, plus micro-expressions and eye movement:
//
//   blend      new expression rises to 1, then settles to ~0.6 while talking and
//              ~0.3 when done; the previous one fades out (no snapping)
//   arousal    how "awake" the face is (laugh/surprised high, sad low): drives
//              blink rate and how busy the eyes are
//   micro      brow flash when a sentence starts, half-smile when it ends
//   gaze       small eye saccades; up-left while thinking; back to the viewer
//              when a sentence starts
//
// Pure JavaScript (no three.js), so it can be unit-tested.

const AROUSAL = { laugh: 0.9, surprised: 0.9, crazy: 0.9, angry: 0.8, funnyFace: 0.75, proud: 0.65, love: 0.6, curious: 0.6, confident: 0.55, smile: 0.5, thinking: 0.45, embarrassed: 0.45, default: 0.4, sad: 0.2, apologetic: 0.3 }

const approach = (cur, target, lambda, dt) => target + (cur - target) * Math.exp(-lambda * dt)
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)

export function createEmotionEngine(expressions, rest = {}, rand = Math.random) {
  const w = new Map() // name -> { weight, target, age }
  let primary = null
  let arousal = 0.4
  const micro = [] // { morphs, start, dur, t }
  let clock = 0

  // gaze in "eye units": x right/left, y up/down, roughly -1..1
  const gaze = { x: 0, y: 0, tx: 0, ty: 0, next: 0.8, ax: 0, ay: 0 }
  let thinking = false

  /** strength 0..1: how big the expression is (small reactions use about 0.6). */
  function set(name, strength = 1) {
    const key = expressions[name] ? name : null
    if (key === primary) {
      if (key) {
        w.get(key).age = 0
        w.get(key).gain = strength
      }
      return
    }
    for (const [n, s] of w) if (n !== key) s.target = 0
    if (key) {
      const s = w.get(key) || { weight: 0, target: 1, age: 0 }
      s.gain = strength
      s.target = strength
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

  function update(dt, speaking) {
    clock += dt
    for (const [n, s] of w) {
      s.age += dt
      if (n === primary) s.target = (s.gain ?? 1) * (s.age < 1.2 ? 1 : speaking ? 0.6 : 0.3)
      s.weight = approach(s.weight, s.target, s.target > s.weight ? 6 : 2.5, dt)
      if (s.target === 0 && s.weight < 0.01) w.delete(n)
    }
    for (let i = micro.length - 1; i >= 0; i--) if (clock - micro[i].start > micro[i].dur) micro.splice(i, 1)

    // saccades: busier when aroused or talking, slow drift while listening
    gaze.next -= dt
    if (gaze.next <= 0) {
      if (thinking && !external) {
        gaze.tx = -0.5 - rand() * 0.3
        gaze.ty = 0.5 + rand() * 0.3
      } else {
        const range = speaking ? 0.22 : 0.35
        gaze.tx = (rand() * 2 - 1) * range
        gaze.ty = (rand() * 2 - 1) * range * 0.6
      }
      const busy = 0.5 + arousal + (speaking ? 0.4 : 0)
      gaze.next = (0.6 + rand() * 2.2) / busy
    }
    // saccades are fast
    gaze.ax = approach(gaze.ax, aimX, 30, dt)
    gaze.ay = approach(gaze.ay, aimY, 30, dt)
    gaze.x = approach(gaze.x, gaze.tx, 30, dt)
    gaze.y = approach(gaze.y, gaze.ty, 30, dt)
  }

  /** Target value 0..1 for one ARKit morph, from blended expressions + micro + gaze. */
  function value(key) {
    let total = 0
    let sum = 0
    for (const [n, s] of w) {
      total += s.weight
      const v = expressions[n]?.[key]
      if (v) sum += v * s.weight
    }
    // rest face fills whatever the expressions don't
    if (rest[key]) sum += rest[key] * Math.max(0, 1 - total)
    for (const m of micro) {
      const p = (clock - m.start) / m.dur
      const env = Math.sin(Math.PI * Math.min(1, Math.max(0, p)))
      if (m.morphs[key]) sum += m.morphs[key] * env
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
    blinkDelay,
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
