// Unit tests for the face's emotion engine (pure JS, runs in Node).
import { expect, test } from '@playwright/test'
import { ARKIT } from '../../Frontend/src/lib/arkitFace.js'
import { breath, createEmotionEngine } from '../../Frontend/src/lib/emotion.js'
import { REST, facialExpressions } from '../../Frontend/src/lib/expressions.js'

test.describe.configure({ mode: 'parallel' })
const EX = { smile: { mouthSmileLeft: 0.6 }, sad: { mouthFrownLeft: 0.7 }, thinking: { browInnerUp: 0.45 }, default: {} }
const seeded = () => {
  let r = 0.3
  return () => (r = ((r * 9301 + 49297) % 233280) / 233280)
}
const run = (e, secs, speaking) => {
  for (let i = 0; i < secs * 60; i++) e.update(1 / 60, speaking)
}

test('rest face when no expression is set', () => {
  const e = createEmotionEngine(EX, { mouthSmileLeft: 0.12 }, seeded())
  expect(e.value('mouthSmileLeft')).toBeCloseTo(0.12, 5)
})

test('an expression rises, then settles while talking', () => {
  const e = createEmotionEngine(EX, {}, seeded())
  e.set('smile')
  run(e, 0.5, true)
  expect(e.value('mouthSmileLeft')).toBeGreaterThan(0.4)
  run(e, 5, true)
  expect(e.weights().smile).toBeGreaterThan(0.55)
  expect(e.weights().smile).toBeLessThan(0.7)
})

test('two expressions blend instead of snapping, then the old one is dropped', () => {
  const e = createEmotionEngine(EX, {}, seeded())
  e.set('smile')
  run(e, 2, true)
  e.set('sad')
  run(e, 0.2, true)
  const w = e.weights()
  expect(w.smile).toBeGreaterThan(0.05)
  expect(w.sad).toBeGreaterThan(0.3)
  run(e, 5, false)
  expect(e.weights().smile).toBeUndefined()
})

test('a calm face blinks less often than a happy one', () => {
  const sad = createEmotionEngine(EX, {}, () => 0.5)
  sad.set('sad')
  const happy = createEmotionEngine(EX, {}, () => 0.5)
  happy.set('smile')
  expect(sad.blinkDelay()).toBeGreaterThan(happy.blinkDelay())
})

test('brow flash shows briefly, then is gone', () => {
  const e = createEmotionEngine(EX, {}, seeded())
  e.browFlash()
  e.update(0.15, true)
  expect(e.value('browInnerUp')).toBeGreaterThan(0.2)
  e.update(0.4, true)
  expect(e.value('browInnerUp')).toBeLessThan(0.01)
})

test('thinking looks up and to the side; morphs stay in 0..1', () => {
  const e = createEmotionEngine(EX, {}, seeded())
  e.set('thinking')
  run(e, 6, false)
  expect(e.gaze.y).toBeGreaterThan(0.3)
  expect(e.gaze.x).toBeLessThan(-0.3)
  for (const k of ['eyeLookOutLeft', 'eyeLookInLeft', 'eyeLookUpRight', 'eyeLookDownLeft']) {
    expect(e.value(k)).toBeGreaterThanOrEqual(0)
    expect(e.value(k)).toBeLessThanOrEqual(1)
  }
})

test('breathing stays a small movement', () => {
  let max = 0
  for (let i = 0; i < 400; i++) max = Math.max(max, Math.abs(breath(i * 0.05, 0.9)))
  expect(max).toBeLessThanOrEqual(0.0121)
  expect(max).toBeGreaterThan(0.01)
})

// ---- timing, mood, asymmetry, face triangle, idle micro-movements ----
// rand that always gives 0.5: no size variation, so timings can be measured exactly
// the old seeded() above settles on one number after a few calls, so the tests
// below use a real seeded generator (mulberry32): same seed, same numbers
const prng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const half = () => 0.5
const DT = 1 / 60
const QUIET = { idleMicro: false }
// seconds until check() is true, stepping one frame at a time
const timeUntil = (e, check, speaking, max = 20) => {
  let t = 0
  while (!check() && t < max) {
    e.update(DT, speaking)
    t += DT
  }
  return t
}

test('slow in: a new expression needs about half a second, surprise about 0.2 s', () => {
  for (const name of Object.keys(facialExpressions).filter((n) => n !== 'default' && n !== 'surprised')) {
    const e = createEmotionEngine(facialExpressions, REST, half, QUIET)
    e.set(name)
    const t = timeUntil(e, () => e.weights()[name] >= 0.9, true)
    expect(t, name).toBeGreaterThanOrEqual(0.45)
    expect(t, name).toBeLessThanOrEqual(0.6)
  }
  const e = createEmotionEngine(facialExpressions, REST, half, QUIET)
  e.set('surprised')
  const t = timeUntil(e, () => e.weights().surprised >= 0.9, true)
  expect(t).toBeGreaterThanOrEqual(0.15) // never a "fake" snap
  expect(t).toBeLessThanOrEqual(0.25)
})

test('full strength is held for about 1.3 s before it settles', () => {
  const e = createEmotionEngine(facialExpressions, REST, half, QUIET)
  e.set('smile')
  let held = 0
  for (let i = 0; i < 6 * 60; i++) {
    e.update(DT, false)
    if (e.weights().smile >= 0.9) held += DT
  }
  expect(held).toBeGreaterThan(1.1)
  expect(held).toBeLessThan(1.6)
  expect(e.weights().smile).toBeCloseTo(0.3, 1) // settled, not talking
})

test('slower out: a replaced expression takes about 2 s to drop to 10%', () => {
  const e = createEmotionEngine(facialExpressions, REST, half, QUIET)
  e.set('smile')
  run(e, 1, true)
  const from = e.weights().smile
  e.set('default')
  const t = timeUntil(e, () => (e.weights().smile ?? 0) <= from * 0.1, true)
  expect(t).toBeGreaterThanOrEqual(1.6)
  expect(t).toBeLessThanOrEqual(2.4)
})

test('an expression fades to the rest face after 30 s of silence; set again restarts it', () => {
  const e = createEmotionEngine(facialExpressions, REST, half, QUIET)
  e.set('sad')
  run(e, 29, false)
  expect(e.weights().sad).toBeCloseTo(0.3, 2)
  run(e, 7, false)
  expect(e.weights().sad).toBeUndefined()
  expect(e.value('mouthFrownLeft')).toBe(0)
  expect(e.arousal).toBeCloseTo(0.4, 5)
  e.set('sad')
  run(e, 1, false)
  expect(e.weights().sad).toBeGreaterThan(0.9)
  // while talking it stays, however old it is
  const t = createEmotionEngine(facialExpressions, REST, half, QUIET)
  t.set('smile')
  run(t, 40, true)
  expect(t.weights().smile).toBeCloseTo(0.6, 2)
  run(t, 5, false)
  expect(t.weights().smile).toBeUndefined()
})

test('mood: each set nudges it a quarter of the way, and it drifts back with a 5 minute half-life', () => {
  const e = createEmotionEngine(facialExpressions, REST, prng(7), QUIET)
  expect(e.mood).toBeCloseTo(0.15, 5)
  e.set('laugh')
  const up = e.mood
  expect(up).toBeGreaterThan(0.15)
  expect(up).toBeLessThan(0.15 + 0.25 * 0.85 + 1e-9) // at most a quarter of the gap to +1
  e.set('sad')
  expect(e.mood).toBeLessThan(up)
  e.set('surprised') // neutral: a quarter of the way to 0
  const before = e.mood
  e.set('surprised')
  expect(e.mood).toBeCloseTo(before * 0.75, 6)
  for (let i = 0; i < 12; i++) e.set('sad')
  expect(e.mood).toBeLessThan(-0.5)
  expect(e.mood).toBeGreaterThanOrEqual(-1)
  const gap = e.mood - 0.15
  for (let i = 0; i < 300; i++) e.update(1, false)
  expect((e.mood - 0.15) / gap).toBeCloseTo(0.5, 3)
  for (let i = 0; i < 3000; i++) e.update(1, false)
  expect(e.mood).toBeCloseTo(0.15, 2)
})

test('mood tints only the rest face, by tiny amounts', () => {
  const good = createEmotionEngine(facialExpressions, REST, prng(7), QUIET)
  for (let i = 0; i < 30; i++) good.set('laugh')
  // while the laugh is fully on, the rest face (and its tint) is not in the mix
  run(good, 1.5, true)
  const side = (k) => (k.endsWith(good.strongSide) ? 1.04 : 0.96)
  for (const k of ['mouthSmileLeft', 'mouthSmileRight', 'cheekSquintLeft', 'cheekSquintRight']) {
    const w = good.weights().laugh
    expect(good.value(k)).toBeCloseTo(facialExpressions.laugh[k] * w * side(k) + (REST[k] || 0) * (1 - w), 2)
  }
  run(good, 40, false) // laugh has faded, the good mood is still there
  expect(good.weights().laugh).toBeUndefined()
  expect(good.mood).toBeGreaterThan(0.6)
  for (const k of ['mouthSmileLeft', 'mouthSmileRight']) {
    expect(good.value(k)).toBeGreaterThan(REST[k] + 0.02)
    expect(good.value(k)).toBeLessThanOrEqual(REST[k] + 0.06)
  }
  expect(good.value('mouthSmileLeft')).toBe(good.value('mouthSmileRight'))
  for (const k of ['cheekSquintLeft', 'cheekSquintRight']) {
    expect(good.value(k)).toBeGreaterThan(0.01)
    expect(good.value(k)).toBeLessThanOrEqual(0.03)
  }
  expect(good.value('browInnerUp')).toBe(0)

  const low = createEmotionEngine(facialExpressions, REST, prng(7), QUIET)
  for (let i = 0; i < 30; i++) low.set('sad')
  run(low, 40, false)
  expect(low.mood).toBeLessThan(-0.5)
  expect(low.value('browInnerUp')).toBeGreaterThan(0.02)
  expect(low.value('browInnerUp')).toBeLessThanOrEqual(0.05)
  expect(low.value('mouthSmileLeft')).toBeCloseTo(REST.mouthSmileLeft, 6)
  expect(low.value('cheekSquintLeft')).toBe(0)
})

test('a fresh engine shows the plain rest face (within 0.02), also after idle time', () => {
  const e = createEmotionEngine(facialExpressions, REST, prng(7), QUIET)
  for (const k of ARKIT) expect(Math.abs(e.value(k) - (REST[k] || 0)), k).toBeLessThanOrEqual(0.02)
  run(e, 20, false)
  for (const k of ARKIT.filter((n) => !n.startsWith('eyeLook'))) expect(Math.abs(e.value(k) - (REST[k] || 0)), k).toBeLessThanOrEqual(0.02)
})

test('asymmetry: one side is 4% stronger; eyes and the rest face stay even', () => {
  const EXS = { ...facialExpressions, wink: { eyeBlinkLeft: 0.5, eyeBlinkRight: 0.5, eyeLookDownLeft: 0.3, eyeLookDownRight: 0.3, eyeWideLeft: 0.4, eyeWideRight: 0.4 } }
  const sides = new Set()
  for (const first of [0.1, 0.9]) {
    // first rand call picks the side; after that 0.5 (no size variation)
    let n = 0
    const e = createEmotionEngine(EXS, REST, () => (n++ === 0 ? first : 0.5), QUIET)
    expect(e.strongSide).toBe(first < 0.5 ? 'Left' : 'Right')
    sides.add(e.strongSide)
    const [strong, weak] = e.strongSide === 'Left' ? ['Left', 'Right'] : ['Right', 'Left']
    // rest face: mirrored
    expect(e.value('mouthSmileLeft')).toBe(e.value('mouthSmileRight'))
    // expression: proud has the same smile on both sides
    e.set('proud')
    run(e, 1.5, true)
    const w = e.weights().proud
    expect(e.value(`mouthSmile${strong}`)).toBeCloseTo(0.65 * w * 1.04 + 0.12 * (1 - w), 4)
    expect(e.value(`mouthSmile${weak}`)).toBeCloseTo(0.65 * w * 0.96 + 0.12 * (1 - w), 4)
    expect(e.value('jawForward')).toBeCloseTo(0.12 * w, 6) // no side, no change
    // micro-movement: the half smile
    e.set('default')
    run(e, 8, true)
    const base = e.value('mouthSmileLeft') // rest face + a little mood, same on both sides
    expect(e.value('mouthSmileRight')).toBe(base)
    e.halfSmile()
    e.update(0.35, true)
    const ms = e.value(`mouthSmile${strong}`) - base
    const mw = e.value(`mouthSmile${weak}`) - base
    expect(ms / mw).toBeCloseTo(1.04 / 0.96, 4)
    run(e, 1, true)
    // eyes: never scaled
    e.set('wink')
    run(e, 1.5, true)
    expect(e.value('eyeBlinkLeft')).toBe(e.value('eyeBlinkRight'))
    expect(e.value('eyeBlinkLeft')).toBeCloseTo(0.5 * e.weights().wink, 6)
    expect(e.value('eyeLookDownLeft')).toBe(e.value('eyeLookDownRight'))
    expect(e.value(`eyeWide${strong}`)).toBeGreaterThan(e.value(`eyeWide${weak}`))
  }
  expect(sides.size).toBe(2)
})

test('the same emotion is never exactly the same size twice (within 8%)', () => {
  const rand = prng(7)
  const seen = new Set()
  for (let i = 0; i < 40; i++) {
    const e = createEmotionEngine(facialExpressions, REST, rand, QUIET)
    e.set('smile', 0.6)
    run(e, 1.7, true) // end of the hold: weight = this set's size
    const w = e.weights().smile
    expect(w).toBeGreaterThanOrEqual(0.6 * 0.92 - 1e-3)
    expect(w).toBeLessThanOrEqual(0.6 * 1.08 + 1e-3)
    seen.add(w.toFixed(4))
    // full strength can only get smaller: never above 1
    e.set('laugh', 1)
    run(e, 1.7, true)
    expect(e.weights().laugh).toBeLessThanOrEqual(1)
    expect(e.weights().laugh).toBeGreaterThanOrEqual(0.92 - 1e-3)
  }
  expect(seen.size).toBeGreaterThan(30)
  // setting the same emotion again also gives a new size
  const e = createEmotionEngine(facialExpressions, REST, rand, QUIET)
  e.set('smile', 0.6)
  run(e, 1.7, true)
  const a = e.weights().smile
  e.set('smile', 0.6)
  run(e, 1.7, true)
  expect(e.weights().smile).not.toBeCloseTo(a, 4)
})

// follow the engine's own eye movement: where it rests, and when each jump starts
const watchEyes = (e, secs, speaking = false) => {
  const stops = []
  const jumps = []
  let prev = e.gaze
  let moving = false
  for (let i = 0; i < secs * 60; i++) {
    e.update(DT, speaking)
    const g = e.gaze
    const d = Math.hypot(g.x - prev.x, g.y - prev.y)
    if (d > 0.01 && !moving) {
      moving = true
      jumps.push(i * DT)
    } else if (d < 1e-4 && moving) {
      moving = false
      stops.push([Math.round(g.x * 1000) / 1000, Math.round(g.y * 1000) / 1000])
    }
    prev = g
  }
  return { stops, jumps }
}
const CORNERS = ['-0.08,0.04', '0.08,0.04', '0,-0.12']

test('face triangle: looking at the viewer, the eyes hop between left eye, right eye and mouth', () => {
  const e = createEmotionEngine(facialExpressions, REST, prng(7), QUIET)
  e.aim(0.05, -0.1) // near the centre = the viewer
  const { stops, jumps } = watchEyes(e, 60)
  expect(stops.length).toBeGreaterThan(50)
  for (const s of stops) expect(CORNERS, s.join()).toContain(s.join())
  expect(new Set(stops.map((s) => s.join())).size).toBe(3)
  for (let i = 1; i < stops.length; i++) expect(stops[i].join()).not.toBe(stops[i - 1].join()) // a real hop every time
  for (let i = 2; i < jumps.length; i++) {
    const gap = jumps[i] - jumps[i - 1]
    expect(gap).toBeGreaterThanOrEqual(0.3 - 2 * DT)
    expect(gap).toBeLessThanOrEqual(1.0 + 2 * DT)
  }
})

test('aim away from the centre: only small eye movements, no triangle', () => {
  for (const [x, y] of [[0.5, 0], [0, 0.2], [-0.16, 0.1]]) {
    const e = createEmotionEngine(facialExpressions, REST, prng(7), QUIET)
    e.aim(x, y)
    let far = 0
    let low = 0
    for (let i = 0; i < 60 * 60; i++) {
      e.update(DT, i % 600 < 300)
      far = Math.max(far, Math.abs(e.gaze.x))
      low = Math.max(low, Math.abs(e.gaze.y))
    }
    expect(far).toBeLessThanOrEqual(0.08)
    expect(far).toBeGreaterThan(0.03)
    expect(low).toBeLessThanOrEqual(0.08 * 0.6 + 1e-9)
  }
  // moving the aim back to the centre starts the hops, moving it away stops them
  const e = createEmotionEngine(facialExpressions, REST, prng(7), QUIET)
  e.aim(0.5, 0)
  run(e, 10, false)
  e.aim(0, 0)
  expect(watchEyes(e, 20).stops.filter((s) => s.join() === '0,-0.12').length).toBeGreaterThan(3)
  e.aim(0.5, 0)
  run(e, 5, false)
  expect(watchEyes(e, 20).stops.filter((s) => CORNERS.includes(s.join()))).toHaveLength(0)
})

test('without an outside aim the eyes wander as before', () => {
  const e = createEmotionEngine(facialExpressions, REST, prng(7), QUIET)
  let far = 0
  for (let i = 0; i < 60 * 60; i++) {
    e.update(DT, false)
    far = Math.max(far, Math.abs(e.gaze.x))
  }
  expect(far).toBeGreaterThan(0.2)
  expect(far).toBeLessThanOrEqual(0.35)
  expect(watchEyes(e, 30).stops.filter((s) => CORNERS.includes(s.join()))).toHaveLength(0)
})

test('setCalm(true) stops the triangle hops; setCalm(false) brings them back', () => {
  const e = createEmotionEngine(facialExpressions, REST, prng(7))
  e.aim(0, 0)
  e.setCalm(true)
  const calm = watchEyes(e, 30).stops
  expect(calm.filter((s) => CORNERS.includes(s.join()))).toHaveLength(0)
  for (const s of calm) expect(Math.abs(s[0])).toBeLessThanOrEqual(0.08)
  e.setCalm(false)
  run(e, 5, false)
  const back = watchEyes(e, 20).stops
  expect(back.length).toBeGreaterThan(10)
  for (const s of back) expect(CORNERS).toContain(s.join())
})

// the shapes an idle micro-movement can touch
const IDLE_KEYS = ['browInnerUp', 'eyeSquintLeft', 'eyeSquintRight', 'mouthSmileLeft', 'mouthSmileRight']
// bursts of movement on an otherwise empty face: [{ start, end, peak, keys }]
const watchIdle = (e, secs, speaking) => {
  const bursts = []
  let cur = null
  for (let i = 0; i < secs * 60; i++) {
    e.update(DT, speaking)
    const on = IDLE_KEYS.filter((k) => e.value(k) > 1e-9)
    if (on.length) {
      if (!cur) bursts.push((cur = { start: i * DT, end: i * DT, peak: 0, keys: on.join() }))
      cur.end = i * DT
      cur.peak = Math.max(cur.peak, ...on.map((k) => e.value(k)))
    } else cur = null
  }
  return bursts
}

test('idle face: a tiny brow lift, squint or lip twitch every 4-9 s, only when not speaking', () => {
  const e = createEmotionEngine(facialExpressions, {}, prng(7))
  const bursts = watchIdle(e, 300, false)
  expect(bursts.length).toBeGreaterThanOrEqual(300 / 9.8 - 1)
  expect(bursts.length).toBeLessThanOrEqual(300 / 4.4)
  const kinds = new Set(bursts.map((b) => b.keys))
  for (const k of kinds) expect(['browInnerUp', 'eyeSquintLeft,eyeSquintRight', 'mouthSmileLeft', 'mouthSmileRight']).toContain(k)
  expect(kinds.size).toBe(4)
  bursts.forEach((b, i) => {
    const len = b.end - b.start
    expect(len).toBeGreaterThanOrEqual(0.4 - 3 * DT)
    expect(len).toBeLessThanOrEqual(0.8 + 3 * DT)
    expect(b.peak).toBeGreaterThan(0.05)
    expect(b.peak).toBeLessThanOrEqual(0.08 * 1.04 + 1e-9)
    const gap = b.start - (i ? bursts[i - 1].end : 0)
    expect(gap).toBeGreaterThanOrEqual(4 - 3 * DT)
    expect(gap).toBeLessThanOrEqual(9 + 3 * DT)
  })
  // nothing while speaking
  expect(watchIdle(createEmotionEngine(facialExpressions, {}, prng(7)), 120, true)).toHaveLength(0)
  // and none on top of another micro-movement
  const busy = createEmotionEngine(facialExpressions, {}, prng(7))
  for (let i = 0; i < 60 * 60; i++) {
    if (i % 12 === 0) busy.emphasis()
    busy.update(DT, false)
    expect(busy.value('eyeSquintLeft')).toBe(0)
    expect(busy.value('mouthSmileLeft')).toBe(0)
  }
})

test('idle micro-movements are off with idleMicro false or setCalm(true)', () => {
  expect(watchIdle(createEmotionEngine(facialExpressions, {}, prng(7), { idleMicro: false }), 120, false)).toHaveLength(0)
  const e = createEmotionEngine(facialExpressions, {}, prng(7))
  e.setCalm(true)
  expect(watchIdle(e, 120, false)).toHaveLength(0)
  e.setCalm(false)
  expect(watchIdle(e, 60, false).length).toBeGreaterThan(3)
  // the old three-argument call still works and has them on
  expect(watchIdle(createEmotionEngine(facialExpressions, {}, prng(7)), 60, false).length).toBeGreaterThan(3)
})

test('same seed, same face: every frame of a whole scene is identical', () => {
  const scene = () => {
    const e = createEmotionEngine(facialExpressions, REST, prng(7))
    const out = [e.strongSide]
    const snap = () => out.push(ARKIT.map((k) => e.value(k)).join(), e.mood, e.blinkDelay())
    for (let i = 0; i < 60 * 60; i++) {
      if (i === 30) e.set('smile', 0.6)
      if (i === 300) e.aim(0, 0)
      if (i === 400) e.browFlash()
      if (i === 900) e.set('sad')
      if (i === 1500) e.aim(0.4, 0.1)
      if (i === 1600) e.halfSmile()
      if (i === 2400) e.set('curious', 0.8)
      if (i === 3000) e.setCalm(true)
      e.update(DT, i > 200 && i < 800)
      if (i % 7 === 0) snap()
    }
    return out
  }
  const a = scene()
  expect(scene()).toEqual(a)
  // and a different seed gives a different face
  const other = createEmotionEngine(facialExpressions, REST, prng(8))
  other.set('smile', 0.6)
  run(other, 1.7, true)
  const mine = createEmotionEngine(facialExpressions, REST, prng(7))
  mine.set('smile', 0.6)
  run(mine, 1.7, true)
  expect(other.weights().smile).not.toBe(mine.weights().smile)
})
