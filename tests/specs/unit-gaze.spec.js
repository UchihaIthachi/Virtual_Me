// Where the avatar looks (lib/gaze.js; docs/AVATAR-PLAN.md section 8). Pure JS, seeded.
import { expect, test } from '@playwright/test'
import { EYE_ONLY, HEAD_SHARE, MAX_HEAD_SPEED, MIN_HOLD, createGaze, createWeightShift } from '../../Frontend/src/lib/gaze.js'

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

// Changed: speaking and listening used to be a fixed stare at the viewer. Now eye contact
// comes in episodes with short looks aside ('aside'); the exact shares are tested below.
test('listening and speaking: mostly on the viewer, with short looks aside and nothing else', () => {
  for (const st of ['listening', 'speaking']) {
    const g = createGaze({ rand: seeded() })
    g.setState(st)
    let viewer = 0
    let n = 0
    run(g, 60, (o) => {
      expect(['viewer', 'aside']).toContain(o.target)
      n++
      if (o.target === 'viewer') viewer++
    })
    expect(viewer / n).toBeGreaterThan(0.6)
    expect(viewer).toBeLessThan(n) // not a fixed stare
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
  g.setState('listening') // no look aside in the first 6 s (speaking now has them, so this test listens)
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

// ---- eye contact in episodes, head joins late, spring head, shift ----

const DEG = Math.PI / 180
// lengths in seconds of each finished stretch on one target: [{ name, secs }]
const stretches = (g, secs) => {
  const list = []
  let name = null
  let frames = 0
  run(g, secs, (o) => {
    if (o.target !== name) {
      if (name !== null) list.push({ name, secs: frames * DT })
      name = o.target
      frames = 0
    }
    frames++
  })
  return list.slice(1) // the first one started before we looked
}

test('speaking: eye contact in episodes of 2 to 3.3 s, on the viewer 60 to 80% of the time', () => {
  for (const seed of [1, 9, 23]) {
    const g = createGaze({ rand: seeded(seed) })
    g.setState('speaking')
    let viewer = 0
    let n = 0
    const each = (o) => (n++, o.target === 'viewer' && viewer++)
    const g2 = createGaze({ rand: seeded(seed) })
    g2.setState('speaking')
    run(g2, 120, each)
    expect(viewer / n).toBeGreaterThanOrEqual(0.6)
    expect(viewer / n).toBeLessThanOrEqual(0.8)
    const list = stretches(g, 120)
    expect(list.length).toBeGreaterThan(40)
    for (const s of list) {
      if (s.name === 'viewer') {
        expect(s.secs).toBeGreaterThanOrEqual(2 - 2 * DT)
        expect(s.secs).toBeLessThanOrEqual(3.3 + 2 * DT)
      } else {
        expect(s.name).toBe('aside')
        expect(s.secs).toBeGreaterThanOrEqual(0.6 - 2 * DT)
        expect(s.secs).toBeLessThanOrEqual(1.2 + 2 * DT)
      }
    }
  }
})

test("'aside' is small (6 to 12 degrees), down or sideways, never up", () => {
  for (const st of ['speaking', 'listening']) {
    const g = createGaze({ rand: seeded(5) })
    g.setState(st)
    let jumps = 0
    let prev = 'viewer'
    run(g, 240, (o) => {
      if (o.target === 'aside') {
        expect(o.eyeY).toBeLessThanOrEqual(1e-9) // eyes never above the middle
        expect(o.pitch).toBeLessThan(0.2 * DEG) // head never up (but a hair of spring swing from the look before)
        if (prev === 'viewer') {
          jumps++
          expect(o.shift).toBeGreaterThanOrEqual(6 * DEG - 1e-9)
          expect(o.shift).toBeLessThanOrEqual(12 * DEG + 1e-9)
        }
      }
      prev = o.target
    })
    expect(jumps).toBeGreaterThan(st === 'speaking' ? 40 : 15)
  }
})

test('listening: a rare short look aside (every 6 to 12 s, 0.5 to 0.9 s), on the viewer over 90%', () => {
  const g = createGaze({ rand: seeded(3) })
  g.setState('listening')
  const list = stretches(g, 240)
  let viewer = 0
  let all = 0
  for (const s of list) {
    all += s.secs
    if (s.name === 'viewer') {
      viewer += s.secs
      expect(s.secs).toBeGreaterThanOrEqual(6 - 2 * DT)
      expect(s.secs).toBeLessThanOrEqual(12 + 2 * DT)
    } else {
      expect(s.name).toBe('aside')
      expect(s.secs).toBeGreaterThanOrEqual(0.5 - 2 * DT)
      expect(s.secs).toBeLessThanOrEqual(0.9 + 2 * DT)
    }
  }
  expect(list.length).toBeGreaterThan(30)
  expect(viewer / all).toBeGreaterThan(0.9)
})

test("lookAtViewer during 'aside' brings the gaze back within the minimum hold and restarts the episode", () => {
  const g = createGaze({ rand: seeded() })
  g.setState('speaking')
  let guard = 0
  while (g.update(DT).target !== 'aside') expect(guard++).toBeLessThan(600)
  g.lookAtViewer()
  let back = null
  run(g, 1, (o, i) => {
    if (back === null && o.target === 'viewer') back = (i + 1) * DT
  })
  expect(back).not.toBeNull()
  expect(back).toBeLessThanOrEqual(MIN_HOLD + DT)
  // a full new episode of eye contact follows: 1 s is gone, at least 1 s more to go
  run(g, 0.9, (o) => expect(o.target).toBe('viewer'))
  // and again while already on the viewer: the timer starts over
  g.lookAtViewer()
  run(g, 1.9, (o) => expect(o.target).toBe('viewer'))
})

test('thinking: back to the viewer as soon as the state leaves thinking (after the minimum hold)', () => {
  for (const next of ['idle', 'listening', 'speaking']) {
    const g = createGaze({ rand: seeded() })
    g.setState('thinking')
    run(g, 0.2) // the look away has only just started
    expect(g.target).toBe('away')
    g.setState(next)
    expect(g.state).toBe(next)
    let back = null
    run(g, 1, (o, i) => {
      if (back === null && o.target === 'viewer') back = (i + 1) * DT
    })
    expect(back).toBeGreaterThanOrEqual(MIN_HOLD - 0.2 - DT)
    expect(back).toBeLessThanOrEqual(MIN_HOLD - 0.2 + 2 * DT)
    // held long enough already: back on the very next frame
    g.setState('thinking')
    run(g, 1)
    g.setState(next)
    expect(g.update(DT).target).toBe('viewer')
  }
})

test('small targets (within 10 degrees) are done by the eyes alone: the head stays at 0', () => {
  const g = createGaze({ rand: seeded(5) })
  g.setState('speaking')
  let small = 0
  let big = 0
  let size = 0
  let headMax = 0
  run(g, 120, (o) => {
    if (o.shift > 0) {
      // a new look: close the old one, note the new size
      if (size > 0 && size <= EYE_ONLY) {
        small++
        expect(headMax).toBeLessThan(1e-3)
      } else if (size > EYE_ONLY * 1.1) big++
      size = o.target === 'aside' ? o.shift : 0
      headMax = 0
    }
    if (o.target === 'aside') {
      headMax = Math.max(headMax, Math.hypot(o.yaw, o.pitch))
      if (size <= EYE_ONLY && size > 0) expect(Math.hypot(o.eyeX, o.eyeY)).toBeGreaterThan((6 * DEG) / 0.45 - 0.01) // the eyes do it all
    }
  })
  expect(small).toBeGreaterThan(10)
  expect(big).toBeGreaterThan(0) // some looks aside are over 10 degrees (those may turn the head)
})

test('a large target turns the head about 70% of the way; the eyes cover the rest', () => {
  const g = createGaze({ rand: seeded() })
  run(g, 1)
  g.lookAtPanel(3) // 0.3 rad to the right: about 17 degrees
  const o = run(g, 2.5)
  expect(o.target).toBe('panel')
  expect(o.yaw).toBeGreaterThan(0.3 * HEAD_SHARE - 0.003)
  expect(o.yaw).toBeLessThan(0.3 * HEAD_SHARE + 0.003)
  expect(o.eyeX).toBeGreaterThan((0.3 * (1 - HEAD_SHARE)) / 0.45 - 0.01)
  expect(o.eyeX).toBeLessThan((0.3 * (1 - HEAD_SHARE)) / 0.45 + 0.01)
  // thinking (about 11.5 degrees to the side) still turns the head a little
  const t = createGaze({ rand: seeded() })
  t.setState('thinking')
  const away = run(t, 2)
  expect(Math.abs(away.yaw)).toBeGreaterThan(0.2 * HEAD_SHARE - 0.003)
  expect(Math.abs(away.yaw)).toBeLessThan(0.2 * HEAD_SHARE + 0.003)
})

test('the head settles like a spring: a small overshoot (under 8%), never over the speed limit, then still', () => {
  for (const kind of ['panel', 'away']) {
    const g = createGaze({ rand: seeded() })
    run(g, 1)
    if (kind === 'panel') g.lookAtPanel(10)
    else g.setState('thinking')
    let prev = g.update(DT)
    let peak = 0
    let fastest = 0
    let settledAt = null
    const frames = []
    for (let i = 0; i < 4 / DT; i++) {
      const o = g.update(DT)
      fastest = Math.max(fastest, Math.hypot(o.yaw - prev.yaw, o.pitch - prev.pitch) / DT)
      peak = Math.max(peak, Math.abs(o.yaw))
      frames.push(o)
      prev = o
    }
    const end = Math.abs(prev.yaw)
    expect(end).toBeGreaterThan(0.1)
    expect(peak).toBeGreaterThan(end * 1.002) // it does swing past
    expect(peak).toBeLessThan(end * 1.08)
    expect(fastest).toBeLessThanOrEqual(MAX_HEAD_SPEED * 1.0001)
    expect(fastest).toBeGreaterThan(MAX_HEAD_SPEED * 0.5) // a real head turn, not a crawl
    // settled (within 2% and staying there) in roughly half a second
    for (let i = frames.length - 1; i >= 0; i--) {
      if (Math.abs(Math.abs(frames[i].yaw) - end) > end * 0.02) {
        settledAt = (i + 1) * DT
        break
      }
    }
    expect(settledAt).toBeGreaterThan(0.25)
    expect(settledAt).toBeLessThan(0.7)
    // no swinging once the target has been the same for 2 s
    for (let i = Math.round(2 / DT); i < frames.length; i++) {
      expect(Math.abs(frames[i].yaw - frames[i - 1].yaw) / DT).toBeLessThan(1e-4)
      expect(Math.abs(frames[i].pitch - frames[i - 1].pitch) / DT).toBeLessThan(1e-4)
    }
  }
})

test('the head speed limit holds at any frame rate and through fast state flips', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 30, 0.05]) {
    const rand = seeded(8)
    const g = createGaze({ rand })
    let prev = g.update(dt)
    let fastest = 0
    for (let i = 0; i < 100 / dt; i++) {
      if (rand() < 0.02) g.setState(['idle', 'thinking', 'speaking', 'listening'][Math.floor(rand() * 4)])
      if (rand() < 0.01) g.lookAtPanel()
      const o = g.update(dt)
      fastest = Math.max(fastest, Math.hypot(o.yaw - prev.yaw, o.pitch - prev.pitch) / dt)
      prev = o
    }
    expect(fastest).toBeLessThanOrEqual(MAX_HEAD_SPEED * 1.0001)
    expect(fastest).toBeGreaterThan(MAX_HEAD_SPEED * 0.3)
  }
})

test('shift: the size of the jump on the frame the target changes, 0 on every other frame', () => {
  const g = createGaze({ rand: seeded() })
  expect(g.state).toBe('idle')
  run(g, 1, (o) => expect(o.shift).toBe(0))
  g.setState('thinking')
  expect(g.state).toBe('thinking')
  const first = g.update(DT)
  expect(first.target).toBe('away')
  expect(first.shift).toBeCloseTo(Math.hypot(0.2, 0.09), 9)
  run(g, 1, (o) => expect(o.shift).toBe(0))
  g.lookAtPanel(1)
  const second = g.update(DT) // from away (-+0.2, 0.09) to the panel (0.3, -0.02)
  expect(second.target).toBe('panel')
  const side = Math.sign(first.eyeX)
  expect(second.shift).toBeCloseTo(Math.hypot(0.3 - side * 0.2, -0.02 - 0.09), 9)
  // over a long mixed run: non-zero exactly on the frames where the target changed
  const rand = seeded(11)
  const m = createGaze({ rand })
  let prev = m.target
  let jumps = 0
  for (let i = 0; i < 120 / DT; i++) {
    if (rand() < 0.01) m.setState(['idle', 'thinking', 'speaking', 'listening'][Math.floor(rand() * 4)])
    if (rand() < 0.003) m.lookAtPanel()
    const before = m.changes.length
    const o = m.update(DT)
    const changed = m.changes.length > before
    if (o.target !== prev) expect(changed).toBe(true)
    if (changed) {
      jumps++
      expect(o.shift).toBeGreaterThan(0.01)
      expect(o.shift).toBeLessThan(0.6)
    } else expect(o.shift).toBe(0)
    prev = o.target
  }
  expect(jumps).toBeGreaterThan(20)
})

test('no target change comes sooner than the minimum hold, in any state, over 120 s', () => {
  for (const st of ['idle', 'listening', 'thinking', 'speaking']) {
    const rand = seeded(6)
    const g = createGaze({ rand })
    g.setState(st)
    const times = []
    let t = 0
    for (let i = 0; i < 120 / DT; i++) {
      // sentence starts, panels and short visits to other states, at random moments
      if (rand() < 0.02) g.lookAtViewer()
      if (rand() < 0.01) g.lookAtPanel(0.2 + rand())
      if (rand() < 0.01) g.setState(['idle', 'listening', 'thinking', 'speaking'][Math.floor(rand() * 4)])
      else if (rand() < 0.05) g.setState(st)
      t += DT
      if (g.update(DT).shift > 0) times.push(t)
    }
    expect(times.length).toBeGreaterThan(20)
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(MIN_HOLD - 1e-6)
  }
  // and with nothing disturbing it
  for (const st of ['idle', 'listening', 'thinking', 'speaking']) {
    const g = createGaze({ rand: seeded(6) })
    g.setState(st)
    run(g, 120)
    for (let i = 1; i < g.changes.length; i++) expect(g.changes[i] - g.changes[i - 1]).toBeGreaterThanOrEqual(MIN_HOLD - 1e-6)
  }
})

test('same seed, same result', () => {
  const play = (seed) => {
    const rand = seeded(seed)
    const g = createGaze({ rand })
    const log = []
    for (let i = 0; i < 60 / DT; i++) {
      if (i % 600 === 0) g.setState(['speaking', 'listening', 'thinking', 'idle'][(i / 600) % 4])
      if (i % 250 === 0) g.lookAtViewer()
      if (i === 1000) g.lookAtPanel()
      const o = g.update(DT)
      log.push([o.yaw, o.pitch, o.eyeX, o.eyeY, o.target, o.shift])
    }
    return JSON.stringify(log)
  }
  expect(play(7)).toBe(play(7))
  expect(play(7)).not.toBe(play(8))
})
