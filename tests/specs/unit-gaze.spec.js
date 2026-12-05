// Where the avatar looks (lib/gaze.js; docs/AVATAR-PLAN.md section 8). Pure JS, seeded.
import { expect, test } from '@playwright/test'
import { MAX_HEAD_SPEED, MIN_HOLD, createGaze, createWeightShift } from '../../Frontend/src/lib/gaze.js'

test.describe.configure({ mode: 'parallel' })
const seeded = (s = 9) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
const DT = 1 / 60
const run = (g, secs, each) => {
  let out
  for (let i = 0; i < secs / DT; i++) {
    out = g.update(DT)
    each?.(out, i)
  }
  return out
}

test('idle: mostly looks at the viewer, with a short glance aside every 6 to 14 seconds', () => {
  const g = createGaze({ rand: seeded() })
  let viewer = 0
  let glance = 0
  run(g, 120, (o) => (o.target === 'viewer' ? viewer++ : o.target === 'glance' ? glance++ : 0))
  expect(viewer / (viewer + glance)).toBeGreaterThan(0.85)
  expect(glance).toBeGreaterThan(0)
  const glances = g.changes.length / 2 // out and back
  expect(glances).toBeGreaterThanOrEqual(120 / 15)
  expect(glances).toBeLessThanOrEqual(120 / 6 + 1)
})

test('thinking: looks up and away; when the answer starts, back to the viewer', () => {
  const g = createGaze({ rand: seeded() })
  g.setState('thinking')
  const away = run(g, 1.5)
  expect(away.target).toBe('away')
  expect(Math.abs(away.yaw)).toBeGreaterThan(0.12)
  expect(away.pitch).toBeGreaterThan(0.05)
  expect(away.eyeY).toBeGreaterThan(0.3) // eyes up
  g.setState('speaking')
  const back = run(g, 2)
  expect(back.target).toBe('viewer')
  expect(Math.abs(back.yaw)).toBeLessThan(0.02)
})

test('listening and speaking: no glances away, eyes stay on the viewer', () => {
  for (const st of ['listening', 'speaking']) {
    const g = createGaze({ rand: seeded() })
    g.setState(st)
    run(g, 60, (o) => expect(o.target).toBe('viewer'))
  }
})

test('the eyes go first, the head follows', () => {
  const g = createGaze({ rand: seeded() })
  run(g, 1)
  g.lookAtPanel()
  let eyesAt = null
  let headAt = null
  run(g, 1.2, (o, i) => {
    if (eyesAt === null && o.eyeX > 0.3) eyesAt = i * DT
    if (headAt === null && o.yaw > 0.1) headAt = i * DT
  })
  expect(eyesAt).not.toBeNull()
  expect(headAt).not.toBeNull()
  expect(headAt - eyesAt).toBeGreaterThan(0.07)
})

test('no jitter: a target is held at least 0.4 s, however fast the state flips', () => {
  const rand = seeded(4)
  const g = createGaze({ rand })
  const states = ['idle', 'thinking', 'speaking', 'listening']
  for (let i = 0; i < 3000; i++) {
    if (rand() < 0.2) g.setState(states[Math.floor(rand() * 4)])
    if (rand() < 0.05) g.lookAtPanel(0.3)
    if (rand() < 0.05) g.lookAtViewer()
    g.update(DT)
  }
  expect(g.changes.length).toBeGreaterThan(5)
  for (let i = 1; i < g.changes.length; i++) expect(g.changes[i] - g.changes[i - 1]).toBeGreaterThanOrEqual(MIN_HOLD - 1e-6)
})

test('the head never turns faster than 60 degrees per second (without the cursor)', () => {
  const rand = seeded(8)
  const g = createGaze({ rand })
  let prev = g.update(DT)
  let fastest = 0
  for (let i = 0; i < 6000; i++) {
    if (rand() < 0.02) g.setState(['idle', 'thinking', 'speaking'][Math.floor(rand() * 3)])
    if (rand() < 0.01) g.lookAtPanel()
    const o = g.update(DT)
    fastest = Math.max(fastest, Math.hypot(o.yaw - prev.yaw, o.pitch - prev.pitch) / DT)
    prev = o
  }
  expect(fastest).toBeLessThanOrEqual(MAX_HEAD_SPEED * 1.42) // yaw and pitch are limited separately
  expect(fastest).toBeGreaterThan(0)
})

test('the cursor only pulls weakly, and only for 2 s after it moved', () => {
  const g = createGaze({ rand: seeded() })
  g.setState('speaking') // no glances
  run(g, 1)
  g.pointer(1, 1)
  const pulled = run(g, 0.6)
  expect(pulled.yaw).toBeGreaterThan(0.03)
  expect(pulled.yaw).toBeLessThan(0.45 * 0.3 + 0.001) // at most 30% of the old cursor-following
  expect(pulled.target).toBe('viewer') // the target does not change
  const later = run(g, 3)
  expect(Math.abs(later.yaw)).toBeLessThan(0.01)
})

test('posture shift is slow and small', () => {
  const shift = createWeightShift({ rand: seeded() })
  let max = 0
  let fastest = 0
  let prev = 0
  for (let i = 0; i < 120 / DT; i++) {
    const v = shift(DT)
    max = Math.max(max, Math.abs(v))
    fastest = Math.max(fastest, Math.abs(v - prev) / DT)
    prev = v
  }
  expect(max).toBeGreaterThan(0.005)
  expect(max).toBeLessThanOrEqual(0.025)
  expect(fastest).toBeLessThan(0.04) // radians per second: about 2 degrees
})
