// Where the avatar looks (docs/AVATAR-PLAN.md, section 8).
//
// One target at a time:
//   viewer   the camera: the default, and where every sentence starts
//   panel    toward the stage panel for a moment when one appears
//   away     up and to one side while thinking (people look away to think)
//   glance   a short look aside now and then while idle
//   aside    a short look down or to the side while speaking (often) or
//            listening (rarely); never up, "up" is kept for thinking
// plus an optional weak pull toward the mouse cursor, only just after it moved.
//
// Eye contact comes in episodes, not as a fixed stare: while speaking the avatar
// holds the viewer for 2 to 3.3 s, looks aside for about a second, and comes back.
//
// Rules: a target is held at least 0.4 s before the next change (no jitter);
// the eyes go first and the head follows about 80 ms later; the head never turns
// faster than 60 degrees per second. Small looks are done by the eyes alone; for
// bigger ones the head covers most of the angle and settles like a soft spring.
//
// Output each frame: head yaw/pitch to ADD on the base pose (radians; +yaw =
// screen right, +pitch = up), an eye offset in "eye units" (-1..1) that
// lib/emotion.js adds to its own small eye movements, and `shift`: how big the
// jump was (radians) on the one frame the target changed, else 0 (for blinks).
// Pure JavaScript, unit-tested with a seeded random generator.

const DEG = Math.PI / 180
export const MAX_HEAD_SPEED = 60 * DEG // per second
export const MIN_HOLD = 0.4 // seconds
const HEAD_LAG = 0.08 // the head starts this long after the eyes
const EYE_RANGE = 0.45 // radians of gaze the eyes can cover by themselves

// Eye contact while speaking. Source: Argyle (speakers look at the listener
// 40-60% of the time); Rogers et al. 2018 (episodes about 2.2 s, preferred up to 3.3 s).
// These numbers give about 75%: a presenter should look a bit more than a person would.
export const SPEAK_CONTACT = [2, 3.3] // seconds on the viewer
export const SPEAK_ASIDE = [0.6, 1.2] // seconds looking aside
// While listening people look at the speaker 70% of the time or more (Argyle): rare, short looks aside.
export const LISTEN_CONTACT = [6, 12]
export const LISTEN_ASIDE = [0.5, 0.9]
export const ASIDE_SIZE = [6 * DEG, 12 * DEG] // how far aside; small, down or sideways

// The head joins late. Source: Stahl 1999 (eyes alone do about +-18 degrees; beyond that head slope about 0.77).
export const EYE_ONLY = 10 * DEG // targets inside this, in both axes, are done by the eyes alone
export const HEAD_SHARE = 0.7 // outside it the head covers this part of the angle

// The head settles like a spring that swings a tiny bit past the goal (damping ratio 0.8).
// The frequency makes a 15 degree look settle in about 0.4-0.5 s. Source: tuned by simulation.
const HEAD_DAMPING = 0.8
const HEAD_FREQ = 9 // radians per second
const SPRING_STEP = 1 / 120 // the spring is worked out in steps this small, at any frame rate

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

export function createGaze({ rand = Math.random } = {}) {
  const between = ([lo, hi]) => lo + rand() * (hi - lo)
  let target = { name: 'viewer', yaw: 0, pitch: 0 }
  let pending = null
  let since = 10 // seconds the current target has been held
  let lag = 0 // counts down before the head starts to follow
  let head = { yaw: 0, pitch: 0 }
  let speed = { yaw: 0, pitch: 0 } // how fast the head is turning now
  let goal = { yaw: 0, pitch: 0 } // where the head is going (not always the whole way to the target)
  let state = 'idle'
  let nextGlance = 6 + rand() * 8
  let look = null // a short look aside going on now: { name, yaw, pitch, left }
  let contact = 0 // seconds of eye contact left before the next look aside (speaking, listening)
  let panelLeft = 0
  let cursor = { x: 0, y: 0, age: 99 }
  let pull = { yaw: 0, pitch: 0 }
  const changes = [] // times of target changes, for tests

  let clock = 0
  function aim(name, yaw, pitch) {
    if (target.name === name && Math.abs(target.yaw - yaw) < 0.01 && Math.abs(target.pitch - pitch) < 0.01) {
      pending = null
      return
    }
    pending = { name, yaw, pitch }
  }
  // a fresh episode of eye contact; its length depends on the state
  function startContact() {
    contact = state === 'speaking' ? between(SPEAK_CONTACT) : state === 'listening' ? between(LISTEN_CONTACT) : 0
  }
  // a spot to look at for a moment: straight down, or to one side and a little down; never up
  function asideSpot(seconds) {
    const size = between(ASIDE_SIZE)
    const down = rand() < 0.35
    const side = rand() < 0.5 ? -1 : 1
    const tilt = rand() * 20 * DEG
    return down
      ? { name: 'aside', yaw: side * size * Math.sin(tilt), pitch: -size * Math.cos(tilt), left: seconds }
      : { name: 'aside', yaw: side * size * Math.cos(tilt), pitch: -size * Math.sin(tilt), left: seconds }
  }

  /** idle · listening · thinking · speaking */
  function setState(s) {
    if (s === state) return
    state = s
    look = null
    startContact()
  }
  /** A panel appeared on screen right: look toward it for a moment. */
  function lookAtPanel(seconds = 1.6) {
    panelLeft = seconds
  }
  /** Back to the viewer now (start of a sentence); eye contact starts over. */
  function lookAtViewer() {
    look = null
    panelLeft = 0
    startContact()
  }
  /** The mouse moved (x, y in -1..1, +y up). Ignored on touch devices by the caller. */
  function pointer(x, y) {
    cursor = { x: clamp(x, -1, 1), y: clamp(y, -1, 1), age: 0 }
  }

  let awaySide = rand() < 0.5 ? -1 : 1
  function choose(dt) {
    if (panelLeft > 0) {
      panelLeft -= dt
      look = null
      // the pointing gesture turns the head itself; gaze adds a little and lets the eyes do the rest
      return aim('panel', 0.3, -0.02)
    }
    if (state === 'thinking') return aim('away', awaySide * 0.2, 0.09)
    if (look) {
      look.left -= dt
      if (look.left > 0) return aim(look.name, look.yaw, look.pitch)
      look = null
      startContact()
    } else if (state === 'idle') {
      nextGlance -= dt
      if (nextGlance <= 0) {
        nextGlance = 6 + rand() * 8
        look = { name: 'glance', left: 0.5 + rand() * 0.4, yaw: (rand() < 0.5 ? -1 : 1) * (0.12 + rand() * 0.1), pitch: (rand() * 2 - 1) * 0.04 }
        return aim(look.name, look.yaw, look.pitch)
      }
    } else if (target.name === 'viewer') {
      // speaking or listening: only time really spent on the viewer counts as eye contact
      contact -= dt
      if (contact <= 0) {
        look = asideSpot(between(state === 'speaking' ? SPEAK_ASIDE : LISTEN_ASIDE))
        return aim(look.name, look.yaw, look.pitch)
      }
    }
    return aim('viewer', 0, 0)
  }

  // where the head should end up for a target: nowhere for a small look, most of the way for a big one
  function headGoal(t) {
    if (Math.abs(t.yaw) <= EYE_ONLY && Math.abs(t.pitch) <= EYE_ONLY) return { yaw: 0, pitch: 0 }
    return { yaw: t.yaw * HEAD_SHARE, pitch: t.pitch * HEAD_SHARE }
  }

  function update(dt) {
    dt = Math.min(dt, 0.05)
    clock += dt
    since += dt
    cursor.age += dt
    choose(dt)
    let shift = 0
    if (pending && since >= MIN_HOLD) {
      if (target.name === 'away' && pending.name !== 'away') awaySide = rand() < 0.5 ? -1 : 1
      shift = Math.hypot(pending.yaw - target.yaw, pending.pitch - target.pitch)
      target = pending
      pending = null
      since = 0
      lag = HEAD_LAG
      changes.push(clock)
      if (changes.length > 200) changes.shift()
    }
    // weak pull toward the cursor, fading 2 s after it last moved
    const k = cursor.age < 2 ? 0.3 * (1 - cursor.age / 2) : 0
    const rate = 1 - Math.exp(-6 * dt)
    pull.yaw += (cursor.x * 0.45 * k - pull.yaw) * rate
    pull.pitch += (cursor.y * 0.15 * k - pull.pitch) * rate

    // head: waits a moment after the eyes (it keeps settling on the old goal meanwhile),
    // then a spring carries it to the new goal, never faster than the limit
    if (lag > 0) {
      lag -= dt
      if (lag <= 0) goal = headGoal(target)
    }
    const steps = Math.ceil(dt / SPRING_STEP - 1e-9)
    const h = dt / (steps || 1)
    for (let i = 0; i < steps; i++) {
      for (const axis of ['yaw', 'pitch']) {
        speed[axis] += (HEAD_FREQ * HEAD_FREQ * (goal[axis] - head[axis]) - 2 * HEAD_DAMPING * HEAD_FREQ * speed[axis]) * h
      }
      const v = Math.hypot(speed.yaw, speed.pitch)
      if (v > MAX_HEAD_SPEED) {
        speed.yaw *= MAX_HEAD_SPEED / v
        speed.pitch *= MAX_HEAD_SPEED / v
      }
      head.yaw += speed.yaw * h
      head.pitch += speed.pitch * h
    }
    // eyes: cover whatever the head does not, so they arrive first
    const eyeX = clamp((target.yaw - head.yaw) / EYE_RANGE, -1, 1)
    const eyeY = clamp((target.pitch - head.pitch) / EYE_RANGE, -1, 1) + (target.name === 'away' ? 0.5 : 0)
    return { yaw: head.yaw + pull.yaw, pitch: head.pitch + pull.pitch, eyeX, eyeY: clamp(eyeY, -1, 1), target: target.name, shift }
  }

  return {
    update,
    setState,
    lookAtPanel,
    lookAtViewer,
    pointer,
    changes,
    get target() { return target.name },
    get state() { return state },
  }
}

/** Slow posture shift: a new small lean every 5–15 s, eased. Returns radians for Spine z. */
export function createWeightShift({ rand = Math.random } = {}) {
  let cur = 0
  let want = 0
  let next = 3 + rand() * 5
  return (dt) => {
    dt = Math.min(dt, 0.05)
    next -= dt
    if (next <= 0) {
      next = 5 + rand() * 10
      want = (rand() * 2 - 1) * 0.025 // about 1.4 degrees at most
    }
    cur += (want - cur) * (1 - Math.exp(-0.8 * dt))
    return cur
  }
}
