// Animation compositor (docs/AVATAR-PLAN.md, sections 4 and 5).
//
// One rule above all: the base clip SETS the pose; everything else ADDS a small
// offset on top, in a fixed order, and the total offset per bone is clamped.
//
//   each frame:  mixer (base clip)            ← outside, runs first
//                begin(bones)                 remember the base pose
//                … posture / gaze / sway …    Avatar.jsx adds these
//                applyActions(bones, t)       gestures, each with its weight
//                end(bones)                   clamp (base + offset) per bone
//
// It also owns the life of every action:
//   requested → accepted | rejected(reason) → active → exiting → done | cancelled | timedOut
// - Two actions that own the same body part cannot run together: the higher
//   priority wins (equal: the newer one). The loser fades out, it is never cut.
// - A cancelled action fades from its current weight, so there is no jump.
// - Nothing is replayed after the browser tab wakes up: time that has passed has passed.
//
// No three.js in here: bones are anything with rotation {x,y,z}. Time comes in
// as milliseconds, so tests can use a manual clock.

import { ACTIONS, checkAction } from './actions.js'
import { GESTURES } from './gestures.js'

const DEG = Math.PI / 180
// most a bone may be turned away from the base clip, per axis (radians)
export const LIMITS = {
  Head: { x: 20 * DEG, y: 35 * DEG, z: 12 * DEG },
  Neck: { x: 15 * DEG, y: 15 * DEG, z: 15 * DEG },
  Spine: { x: 22 * DEG, y: 12 * DEG, z: 12 * DEG },
  Spine1: { x: 14 * DEG, y: 12 * DEG, z: 12 * DEG },
  Spine2: { x: 12 * DEG, y: 12 * DEG, z: 12 * DEG },
  LeftShoulder: { x: 20 * DEG, y: 20 * DEG, z: 20 * DEG },
  RightShoulder: { x: 20 * DEG, y: 20 * DEG, z: 20 * DEG },
}
// bones any added layer may touch (arms are owned by one action at a time, so no clamp)
export const BONES = ['Head', 'Neck', 'Spine', 'Spine1', 'Spine2', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm']
const MIN_EXIT_MS = 200
const INTERRUPT_MS = 300

export function createCompositor({ actions = ACTIONS, now = () => performance.now() } = {}) {
  const active = [] // { id, def, start, scale, state, exitStart, exitMs, exitFrom, released, source, reason }
  const lastRun = new Map() // id → time it last started (for cooldowns)
  const log = [] // { t, id, event, reason } newest last
  const base = BONES.map(() => ({ x: 0, y: 0, z: 0 }))
  const before = BONES.map(() => ({ x: 0, y: 0, z: 0 }))
  let disposed = false
  let reduced = false // the visitor asked for reduced motion: no gestures at all

  const note = (id, event, reason) => {
    log.push({ t: Math.round(now()), id, event, ...(reason ? { reason } : {}) })
    if (log.length > 200) log.shift()
  }

  const weightOf = (a, t) => (a.state === 'exiting' ? Math.max(0, a.exitFrom * (1 - (t - a.exitStart) / a.exitMs)) : 1)
  const progress = (a, t) => {
    let p = (t - a.start) / a.def.durationMs
    if (a.def.hold && !a.released) p = Math.min(p, 0.5) // stay at the middle until released
    return p
  }

  function exit(a, reason, ms, final = 'cancelled') {
    if (a.state === 'exiting') return
    const t = now()
    a.exitFrom = weightOf(a, t)
    a.state = 'exiting'
    a.exitStart = t
    a.exitMs = Math.max(MIN_EXIT_MS, ms ?? a.def.exitMs)
    a.final = final
    a.reason = reason
  }

  /** Ask for an action. Returns { ok, id, reason? }. Never throws. */
  function request(id, { source = 'server', scale = 1, _fallback = false } = {}) {
    if (disposed) return { ok: false, id, reason: 'disposed' }
    if (reduced) {
      note(id, 'rejected', 'reduced motion')
      return { ok: false, id, reason: 'reduced motion' }
    }
    const t = now()
    const def = actions[id]
    const refuse = (reason) => {
      note(id, 'rejected', reason)
      if (def?.fallback && !_fallback) return request(def.fallback, { source, scale, _fallback: true })
      return { ok: false, id, reason }
    }
    if (!def || !GESTURES[id]) return refuse('unknown action')
    if (checkAction(def, actions).length) return refuse('bad definition')
    if (!def.sources.includes(source)) return refuse(`not allowed from ${source}`)
    if (source !== 'button' && def.cooldownMs && t - (lastRun.get(id) ?? -Infinity) < def.cooldownMs) return refuse('cooldown')
    // whoever owns the same body part right now
    const rivals = active.filter((a) => a.state === 'active' && a.def.owns === def.owns)
    for (const r of rivals) if (r.def.priority > def.priority || !r.def.interruptible) return refuse(`busy: ${r.id}`)
    for (const r of rivals) exit(r, `replaced by ${id}`)
    lastRun.set(id, t)
    active.push({ id, def, start: t, scale: Number.isFinite(scale) ? Math.min(1, Math.max(0, scale)) : 1, state: 'active', released: false, source })
    note(id, 'accepted')
    return { ok: true, id }
  }

  /** Let a held action (e.g. thinking) finish its second half. */
  function release(id) {
    const t = now()
    for (const a of active) {
      if (a.id !== id || a.state !== 'active' || a.released || !a.def.hold) continue
      // continue from the middle, wherever the clock is now
      if ((t - a.start) / a.def.durationMs > 0.5) a.start = t - a.def.durationMs * 0.5
      a.released = true
    }
  }

  function cancel(id, reason = 'cancelled') {
    for (const a of active) if (a.id === id) exit(a, reason)
  }

  /** The visitor interrupted: everything fades out quickly. */
  function interrupt(reason = 'interrupt') {
    for (const a of active) exit(a, reason, INTERRUPT_MS)
    note('*', 'interrupt', reason)
  }

  /** Advance lifecycles. Call once per frame before applyActions. */
  function update() {
    const t = now()
    for (let i = active.length - 1; i >= 0; i--) {
      const a = active[i]
      if (a.state === 'active') {
        if (progress(a, t) >= 1) {
          note(a.id, 'done')
          active.splice(i, 1)
        } else if (t - a.start > a.def.timeoutMs) exit(a, 'timeout', undefined, 'timedOut')
      }
      if (a.state === 'exiting' && weightOf(a, t) <= 0) {
        note(a.id, a.final, a.reason)
        active.splice(i, 1)
      }
    }
  }

  /** Remember the pose the base clip just set. */
  function begin(bones) {
    for (let i = 0; i < BONES.length; i++) {
      const r = bones[BONES[i]]?.rotation
      if (r) (base[i].x = r.x), (base[i].y = r.y), (base[i].z = r.z)
    }
  }

  /** Add every running action on top, each scaled by its size and its fade weight. */
  function applyActions(bones, seconds) {
    const t = now()
    for (const a of active) {
      const p = progress(a, t)
      if (p >= 1 || p < 0) continue
      const k = a.scale * weightOf(a, t)
      if (k <= 0) continue
      if (k === 1) {
        GESTURES[a.id].apply(bones, p, seconds)
        continue
      }
      for (let i = 0; i < BONES.length; i++) {
        const r = bones[BONES[i]]?.rotation
        if (r) (before[i].x = r.x), (before[i].y = r.y), (before[i].z = r.z)
      }
      GESTURES[a.id].apply(bones, p, seconds)
      for (let i = 0; i < BONES.length; i++) {
        const r = bones[BONES[i]]?.rotation
        if (!r) continue
        r.x = before[i].x + (r.x - before[i].x) * k
        r.y = before[i].y + (r.y - before[i].y) * k
        r.z = before[i].z + (r.z - before[i].z) * k
      }
    }
  }

  /** Keep the total added rotation of each bone inside its limit. */
  function end(bones) {
    for (let i = 0; i < BONES.length; i++) {
      const lim = LIMITS[BONES[i]]
      const r = bones[BONES[i]]?.rotation
      if (!lim || !r) continue
      r.x = base[i].x + Math.min(lim.x, Math.max(-lim.x, r.x - base[i].x))
      r.y = base[i].y + Math.min(lim.y, Math.max(-lim.y, r.y - base[i].y))
      r.z = base[i].z + Math.min(lim.z, Math.max(-lim.z, r.z - base[i].z))
    }
  }

  /** true while an action owns this body part (used to soften the gaze during head gestures). */
  const owns = (part) => active.some((a) => a.state === 'active' && a.def.owns === part)

  function dispose() {
    active.length = 0
    disposed = true
    note('*', 'disposed')
  }

  /** Reduced-motion setting: running actions fade out, new ones are refused. */
  function setReducedMotion(on) {
    reduced = !!on
    if (reduced) for (const a of active) exit(a, 'reduced motion')
  }

  /** The avatar is mounted (again): accept requests. */
  function resume() {
    disposed = false
  }

  /** Read-only view for tests and ?debug. */
  const snapshot = () => ({ active: active.map((a) => ({ id: a.id, state: a.state, weight: +weightOf(a, now()).toFixed(3), source: a.source })), log: log.slice(-40) })

  return { request, release, cancel, interrupt, update, begin, applyActions, end, owns, dispose, resume, setReducedMotion, snapshot, log }
}
