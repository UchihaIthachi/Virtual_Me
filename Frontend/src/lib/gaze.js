// Where the avatar looks (docs/AVATAR-PLAN.md, section 8).
//
// One target at a time:
//   viewer   the camera: default, while listening, at the start of each sentence
//   panel    toward the stage panel for a moment when one appears
//   away     up and to one side while thinking (people look away to think)
//   glance   a short look aside now and then while idle
// plus an optional weak pull toward the mouse cursor, only just after it moved.
//
// Rules: a target is held at least 0.4 s before the next change (no jitter);
// the eyes go first and the head follows about 80 ms later; the head never turns
// faster than 60 degrees per second.
//
// Output each frame: head yaw/pitch to ADD on the base pose (radians; +yaw =
// screen right, +pitch = up) and an eye offset in "eye units" (-1..1) that
// lib/emotion.js adds to its own small eye movements.
// Pure JavaScript, unit-tested with a seeded random generator.

const DEG = Math.PI / 180
export const MAX_HEAD_SPEED = 60 * DEG // per second
export const MIN_HOLD = 0.4 // seconds
const HEAD_LAG = 0.08 // the head starts this long after the eyes
const EYE_RANGE = 0.45 // radians of gaze the eyes can cover by themselves

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

export function createGaze({ rand = Math.random } = {}) {
  let target = { name: 'viewer', yaw: 0, pitch: 0 }
  let pending = null
  let since = 10 // seconds the current target has been held
  let lag = 0 // counts down before the head starts to follow
  let head = { yaw: 0, pitch: 0 }
  let state = 'idle'
  let nextGlance = 6 + rand() * 8
  let glanceLeft = 0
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

  /** idle · listening · thinking · speaking */
  function setState(s) {
    if (s === state) return
    state = s
    if (s !== 'idle') glanceLeft = 0
  }
  /** A panel appeared on screen right: look toward it for a moment. */
  function lookAtPanel(seconds = 1.6) {
    panelLeft = seconds
  }
  /** Back to the viewer now (start of a sentence). */
  function lookAtViewer() {
    glanceLeft = 0
    panelLeft = 0
  }
  /** The mouse moved (x, y in -1..1, +y up). Ignored on touch devices by the caller. */
  function pointer(x, y) {
    cursor = { x: clamp(x, -1, 1), y: clamp(y, -1, 1), age: 0 }
  }

  let awaySide = rand() < 0.5 ? -1 : 1
  function choose(dt) {
    if (panelLeft > 0) {
      panelLeft -= dt
      // the pointing gesture turns the head itself; gaze adds a little and lets the eyes do the rest
      return aim('panel', 0.3, -0.02)
    }
    if (state === 'thinking') return aim('away', awaySide * 0.2, 0.09)
    if (state === 'idle') {
      if (glanceLeft > 0) {
        glanceLeft -= dt
        return // keep the glance target
      }
      nextGlance -= dt
      if (nextGlance <= 0) {
        nextGlance = 6 + rand() * 8
        glanceLeft = 0.5 + rand() * 0.4
        return aim('glance', (rand() < 0.5 ? -1 : 1) * (0.12 + rand() * 0.1), (rand() * 2 - 1) * 0.04)
      }
    }
    return aim('viewer', 0, 0)
  }

  function update(dt) {
    dt = Math.min(dt, 0.05)
    clock += dt
    since += dt
    cursor.age += dt
    choose(dt)
    if (pending && since >= MIN_HOLD) {
      if (target.name === 'away' && pending.name !== 'away') awaySide = rand() < 0.5 ? -1 : 1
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

    // head: waits a moment, then eases toward the target, never faster than the limit
    if (lag > 0) lag -= dt
    else {
      for (const axis of ['yaw', 'pitch']) {
        const want = (target[axis] - head[axis]) * (1 - Math.exp(-5 * dt))
        head[axis] += clamp(want, -MAX_HEAD_SPEED * dt, MAX_HEAD_SPEED * dt)
      }
    }
    // eyes: cover whatever the head has not reached yet, so they arrive first
    const eyeX = clamp((target.yaw - head.yaw) / EYE_RANGE, -1, 1)
    const eyeY = clamp((target.pitch - head.pitch) / EYE_RANGE, -1, 1) + (target.name === 'away' ? 0.5 : 0)
    return { yaw: head.yaw + pull.yaw, pitch: head.pitch + pull.pitch, eyeX, eyeY: clamp(eyeY, -1, 1), target: target.name }
  }

  return { update, setState, lookAtPanel, lookAtViewer, pointer, changes, get target() { return target.name } }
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
