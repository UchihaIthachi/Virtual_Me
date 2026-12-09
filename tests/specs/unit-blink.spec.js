// When and how the avatar blinks (lib/blink.js). Pure JS, seeded.
import { expect, test } from '@playwright/test'
import { MIN_GAP, RATE, createBlinker, lidFollow } from '../../Frontend/src/lib/blink.js'

test.describe.configure({ mode: 'parallel' })
const seeded = (s = 9) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
const DT = 1 / 60
const DEG = Math.PI / 180
const run = (b, secs, input, each, dt = DT) => {
  let out
  for (let i = 0; i < Math.round(secs / dt); i++) {
    out = b.update(dt, input)
    each?.(out, i)
  }
  return out
}
// all blink starts of a run (the module's own log keeps only the last 200)
const starts = (b, secs, input) => {
  const all = []
  let seen = 0
  run(b, secs, input, () => {
    if (b.count > seen) all.push({ ...b.log[b.log.length - 1] })
    seen = b.count
  })
  return all
}
// one triggered blink sampled every millisecond: how long the left lid rises, stays, falls
const shape = (kind, seed = 3) => {
  const b = createBlinker({ rand: seeded(seed) })
  b.trigger(kind)
  const left = []
  let either = 0
  // 0.7 s: this blink only, the next one cannot start before 0.8 s
  run(b, 0.7, undefined, (o) => (left.push(o.left), (either += o.left > 0 || o.right > 0 ? 1 : 0)), 0.001)
  const peak = Math.max(...left)
  const first = left.findIndex((v) => v > 0)
  const top = left.indexOf(peak)
  const lastTop = left.lastIndexOf(peak)
  const last = left.findLastIndex((v) => v > 0)
  return { peak, closing: (top - first) / 1000, opening: (last - lastTop) / 1000, total: either / 1000 }
}

test('blinks per minute follow the state: speaking most, reading least', () => {
  for (const state of ['idle', 'listening', 'thinking', 'speaking', 'reading']) {
    const b = createBlinker({ rand: seeded() })
    run(b, 600, { state })
    const perMinute = b.count / 10
    expect(perMinute, state).toBeGreaterThan(RATE[state] * 0.75)
    expect(perMinute, state).toBeLessThan(RATE[state] * 1.25)
  }
})

test('higher arousal gives more blinks, but only a little', () => {
  const count = (arousal) => {
    let n = 0
    for (let seed = 1; seed <= 5; seed++) {
      const b = createBlinker({ rand: seeded(seed) })
      run(b, 600, { state: 'idle', arousal })
      n += b.count
    }
    return n
  }
  const calm = count(0)
  const mid = count(0.4)
  const excited = count(1)
  expect(excited).toBeGreaterThan(mid)
  expect(mid).toBeGreaterThan(calm)
  expect(excited / mid).toBeLessThan(1.25)
  expect(calm / mid).toBeGreaterThan(0.75)
})

test('never two blink starts under 0.8 s apart, except the planned double blinks', () => {
  for (const state of ['speaking', 'reading']) {
    const all = starts(createBlinker({ rand: seeded(5) }), 600, { state })
    for (let i = 1; i < all.length; i++) {
      const gap = all[i].t - all[i - 1].t
      if (all[i].cause === 'double') {
        expect(gap).toBeLessThan(0.55)
        expect(gap).toBeGreaterThan(0.35) // a 230 ms blink, then 150-250 ms
      } else expect(gap).toBeGreaterThanOrEqual(MIN_GAP - 1e-6)
    }
  }
})

test('the rhythm is uneven, not a metronome', () => {
  const all = starts(createBlinker({ rand: seeded() }), 600, { state: 'idle' }).filter((s) => s.cause === 'auto')
  const gaps = all.slice(1).map((s, i) => s.t - all[i].t)
  const mean = gaps.reduce((a, g) => a + g, 0) / gaps.length
  const sd = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length)
  expect(sd / mean).toBeGreaterThan(0.4)
  expect(Math.max(...gaps)).toBeGreaterThan(mean * 2)
})

test('the lids close faster than they open, and reach fully shut', () => {
  const s = shape('normal')
  expect(s.peak).toBeCloseTo(1, 5)
  expect(s.closing).toBeLessThan(s.opening)
  expect(s.closing).toBeGreaterThan(0.05)
  expect(s.closing).toBeLessThan(0.09)
  expect(s.opening).toBeGreaterThan(0.11)
  expect(s.opening).toBeLessThan(0.15)
  expect(s.total).toBeLessThan(0.26)
})

test('weights always stay within 0..1, whatever happens', () => {
  const rand = seeded(4)
  const b = createBlinker({ rand: seeded(6) })
  const states = ['idle', 'listening', 'thinking', 'speaking', 'reading']
  let shut = 0
  let lo = 0
  let hi = 0
  for (let i = 0; i < 40000; i++) {
    if (rand() < 0.01) b.trigger(rand() < 0.5 ? 'long' : 'normal')
    const o = b.update(rand() * 0.08, {
      state: states[Math.floor(rand() * 5)],
      arousal: rand() * 1.4 - 0.2,
      gazeShift: rand() < 0.02 ? rand() * 60 * DEG : 0,
    })
    lo = Math.min(lo, o.left, o.right)
    hi = Math.max(hi, o.left, o.right)
    if (o.left === 1 && o.right === 1) shut++
  }
  expect(lo).toBe(0)
  expect(hi).toBe(1)
  expect(shut).toBeGreaterThan(0)
})

test('one eye may lead the other, by 20 ms at most', () => {
  let uneven = 0
  for (let seed = 1; seed <= 20; seed++) {
    const b = createBlinker({ rand: seeded(seed) })
    b.trigger()
    let l = null
    let r = null
    run(b, 0.4, undefined, (o, i) => {
      if (l === null && o.left > 0) l = i
      if (r === null && o.right > 0) r = i
    }, 0.001)
    expect(Math.abs(l - r)).toBeLessThanOrEqual(21)
    if (Math.abs(l - r) >= 3) uneven++
  }
  expect(uneven).toBeGreaterThan(5)
})

test('a 40 degree eye jump starts a blink on that frame; a 5 degree one never does', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const b = createBlinker({ rand: seeded(seed) })
    run(b, 0.3, { state: 'reading' })
    if (b.count) continue // a blink of its own is already under way
    b.update(DT, { state: 'reading', gazeShift: 40 * DEG })
    expect(b.count).toBe(1)
    expect(b.log[0].cause).toBe('gaze')
  }
  const small = createBlinker({ rand: seeded() })
  const all = starts(small, 120, { state: 'idle', gazeShift: 5 * DEG })
  expect(all.length).toBeGreaterThan(0)
  expect(all.filter((s) => s.cause === 'gaze')).toHaveLength(0)
})

test('a 20 degree eye jump brings a blink about half the time', () => {
  let hits = 0
  for (let seed = 1; seed <= 200; seed++) {
    const b = createBlinker({ rand: seeded(seed * 7919) })
    b.update(DT, { state: 'reading' })
    b.update(DT, { state: 'reading', gazeShift: 20 * DEG })
    hits += b.count
  }
  expect(hits).toBeGreaterThan(70)
  expect(hits).toBeLessThan(130)
})

test('a long blink lasts 410 to 600 ms, with the same fast-close slow-open shape', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const s = shape('long', seed)
    expect(s.total).toBeGreaterThanOrEqual(0.41)
    expect(s.total).toBeLessThanOrEqual(0.6)
    expect(s.closing).toBeLessThan(s.opening)
    expect(s.peak).toBeCloseTo(1, 5)
  }
})

test('trigger is ignored during a blink and for 0.25 s after one', () => {
  const b = createBlinker({ rand: seeded() })
  b.trigger()
  b.trigger()
  expect(b.count).toBe(1)
  run(b, 0.1)
  b.trigger('long')
  expect(b.count).toBe(1)
  run(b, 0.3) // the blink ended about 0.15 s ago
  b.trigger()
  expect(b.count).toBe(1)
  run(b, 0.15)
  b.trigger('long')
  expect(b.count).toBe(2)
  expect(b.log.map((e) => e.kind)).toEqual(['normal', 'long'])
})

test('incomplete blinks and double blinks both happen, in about the planned share', () => {
  const all = starts(createBlinker({ rand: seeded() }), 600, { state: 'speaking' })
  const part = all.filter((s) => s.peak < 1)
  const second = all.filter((s) => s.cause === 'double')
  for (const s of part) {
    expect(s.peak).toBeGreaterThanOrEqual(0.5)
    expect(s.peak).toBeLessThanOrEqual(0.7)
  }
  expect(part.length / all.length).toBeGreaterThan(0.07)
  expect(part.length / all.length).toBeLessThan(0.25)
  expect(second.length / all.length).toBeGreaterThan(0.03)
  expect(second.length / all.length).toBeLessThan(0.14)
})

test('a state change rescales the wait; it does not blink at once', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const b = createBlinker({ rand: seeded(seed) })
    run(b, 0.5, { state: 'reading' })
    const before = b.count
    b.update(DT, { state: 'speaking' })
    expect(b.count).toBe(before)
  }
  // flipping the state every frame still gives a rate between the two states
  const b = createBlinker({ rand: seeded() })
  let i = 0
  const all = []
  let seen = 0
  for (; i < 600 / DT; i++) {
    b.update(DT, { state: i % 2 ? 'reading' : 'speaking' })
    if (b.count > seen) all.push(b.log[b.log.length - 1])
    seen = b.count
  }
  expect(b.count / 10).toBeGreaterThan(RATE.reading)
  expect(b.count / 10).toBeLessThan(RATE.speaking)
  for (let k = 1; k < all.length; k++) if (all[k].cause !== 'double') expect(all[k].t - all[k - 1].t).toBeGreaterThanOrEqual(MIN_GAP - 1e-6)
})

test('the same seed gives the same blinks; the log keeps the last 200', () => {
  const once = () => {
    const b = createBlinker({ rand: seeded(21) })
    const out = []
    run(b, 900, { state: 'speaking', arousal: 0.6 }, (o) => out.push(o.left + o.right))
    return { b, sum: out.reduce((a, v) => a + v, 0) }
  }
  const a = once()
  const c = once()
  expect(a.b.log).toEqual(c.b.log)
  expect(a.sum).toBe(c.sum)
  expect(a.b.count).toBeGreaterThan(200)
  expect(a.b.log).toHaveLength(200)
  const other = createBlinker({ rand: seeded(22) })
  run(other, 900, { state: 'speaking', arousal: 0.6 })
  expect(other.log).not.toEqual(a.b.log)
})

test('lidFollow: the lids follow the eyes down and up, linear and clamped', () => {
  expect(lidFollow(0)).toEqual({ close: 0, wide: 0 })
  expect(lidFollow(-1)).toEqual({ close: 0.25, wide: 0 })
  expect(lidFollow(1)).toEqual({ close: 0, wide: 0.2 })
  expect(lidFollow(-0.5).close).toBeCloseTo(0.125, 6)
  expect(lidFollow(-0.5).wide).toBe(0)
  expect(lidFollow(0.5).wide).toBeCloseTo(0.1, 6)
  expect(lidFollow(0.5).close).toBe(0)
  expect(lidFollow(-3)).toEqual({ close: 0.25, wide: 0 })
  expect(lidFollow(3)).toEqual({ close: 0, wide: 0.2 })
})
