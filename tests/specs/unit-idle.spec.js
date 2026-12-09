// Standing still, alive (lib/idle.js): sway, weight shift, breathing, inhale accent, fingers. Pure JS, seeded.
import { expect, test } from '@playwright/test'
import { ACCENT_AMP, BREATH_BONES, FINGER_BONES, FINGER_EVERY, IDLE_BONES, LIMITS, SHIFT_EVERY, breathShape, createIdle } from '../../Frontend/src/lib/idle.js'

test.describe.configure({ mode: 'parallel' })
const seeded = (s = 9) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
const DT = 1 / 60
const DEG = Math.PI / 180
const run = (idle, secs, each, opts) => {
  let out
  for (let i = 0; i < Math.round(secs / DT); i++) {
    out = idle.update(DT, typeof opts === 'function' ? opts(i * DT) : opts)
    each?.(out, i)
  }
  return out
}
const gaps = (times) => times.slice(1).map((t, i) => t - times[i])
// a busy script: speech, states, arousal, an inhale now and then, calm mode on and off
const busy = (idle, secs, each) =>
  run(
    idle,
    secs,
    (o, i) => {
      if (i % 700 === 350) idle.inhale()
      if (i % 3000 === 1500) idle.setCalm(true)
      if (i % 3000 === 1800) idle.setCalm(false)
      each?.(o, i)
    },
    (t) => ({ speaking: t % 40 > 20, arousal: (Math.floor(t / 13) % 3) / 2, state: ['idle', 'listening', 'thinking', 'speaking'][Math.floor(t / 7) % 4] }),
  )

test('never drives hips, legs or feet; only the bones it names', () => {
  const idle = createIdle({ rand: seeded() })
  const out = busy(idle, 60)
  expect(Object.keys(out).sort()).toEqual([...IDLE_BONES].sort())
  for (const name of Object.keys(out)) expect(name).not.toMatch(/Hips|Leg|Foot|Toe/)
  expect(Object.keys(LIMITS).sort()).toEqual([...IDLE_BONES].sort())
})

test('every value is finite and inside the stated limit for its bone', () => {
  for (const seed of [1, 9, 77]) {
    const idle = createIdle({ rand: seeded(seed) })
    const peak = {}
    busy(idle, 400, (o) => {
      for (const [name, v] of Object.entries(o)) {
        for (const a of v) {
          if (!Number.isFinite(a)) throw new Error(`${name} is not finite`)
          if (Math.abs(a) > (peak[name] ?? 0)) peak[name] = Math.abs(a)
        }
      }
    })
    for (const name of IDLE_BONES) expect(peak[name], name).toBeLessThanOrEqual(LIMITS[name] + 1e-9)
    expect(peak.Spine).toBeLessThan(2 * DEG) // the spine stays within a few degrees
  }
  for (const name of IDLE_BONES) expect(LIMITS[name]).toBeLessThanOrEqual(2 * DEG)
})

test('sway is slow: mean frequency between 0.12 and 0.6 Hz, and it really moves', () => {
  const idle = createIdle({ rand: seeded() })
  let crossings = 0
  let last = 0
  let peak = 0
  run(idle, 120, () => {
    const z = idle.swayZ // Spine z without the weight shift
    if (last !== 0 && z !== 0 && Math.sign(z) !== Math.sign(last)) crossings++
    if (z !== 0) last = z
    peak = Math.max(peak, Math.abs(z))
  })
  const hz = crossings / 2 / 120
  expect(hz).toBeGreaterThan(0.12)
  expect(hz).toBeLessThan(0.6)
  expect(peak).toBeGreaterThan(0.2 * DEG)
  expect(peak).toBeLessThanOrEqual(0.4 * DEG + 1e-9)
})

test('the head turns against the spine, so it stays nearly level', () => {
  const idle = createIdle({ rand: seeded() })
  let checked = 0
  let bad = 0
  run(idle, 120, (o) => {
    const z = o.Spine[2] + o.Spine1[2] + o.Spine2[2]
    if (Math.abs(z) > 1e-5) {
      if (Math.sign(o.Head[2]) !== -Math.sign(z) || Math.abs(o.Head[2]) >= Math.abs(z)) bad++
      checked++
    }
    if (Math.abs(o.Spine[0]) > 1e-5 && Math.sign(o.Head[0]) !== -Math.sign(o.Spine[0])) bad++
  })
  expect(bad).toBe(0)
  expect(checked).toBeGreaterThan(6000)
})

test('the sway does not repeat: the first 30 s and the next 30 s are not alike', () => {
  for (const seed of [1, 9, 77]) {
    const idle = createIdle({ rand: seeded(seed) })
    const a = []
    const b = []
    run(idle, 60, (o, i) => (i < 1800 ? a : b).push(o.Spine[2]))
    const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length
    const ma = mean(a)
    const mb = mean(b)
    let ab = 0
    let aa = 0
    let bb = 0
    for (let i = 0; i < a.length; i++) {
      ab += (a[i] - ma) * (b[i] - mb)
      aa += (a[i] - ma) ** 2
      bb += (b[i] - mb) ** 2
    }
    expect(ab / Math.sqrt(aa * bb)).toBeLessThan(0.9)
  }
})

test('breathing: 12 to 18 a minute by arousal, faster and deeper after 10 s of speech, then back', () => {
  const rates = [0, 0.4, 1].map((arousal) => {
    const idle = createIdle({ rand: seeded() })
    run(idle, 10, null, { arousal }) // let the rate settle
    let breaths = 0
    let prev = idle.breathPhase
    run(idle, 60, () => {
      if (!(idle.breathPhase >= 0 && idle.breathPhase < 1)) throw new Error('breathPhase outside 0..1')
      if (idle.breathPhase < prev) breaths++
      prev = idle.breathPhase
    }, { arousal })
    expect(idle.rate).toBeGreaterThanOrEqual(12)
    expect(idle.rate).toBeLessThanOrEqual(18)
    expect(Math.abs(breaths - idle.rate)).toBeLessThanOrEqual(1) // the getter tells the truth
    return idle.rate
  })
  expect(rates[0]).toBeLessThan(rates[1])
  expect(rates[1]).toBeLessThan(rates[2])

  const idle = createIdle({ rand: seeded() })
  idle.setCalm(true) // breathing only, so the chest shows the depth alone
  let rest = 0
  run(idle, 20, (o) => (rest = Math.max(rest, Math.abs(o.Spine2[0]))))
  const before = idle.rate
  run(idle, 5, null, { speaking: true })
  expect(idle.rate).toBeCloseTo(before, 6) // not yet: under 6 s of speech
  let deep = 0
  run(idle, 5, null, { speaking: true })
  expect(idle.rate).toBeGreaterThan(before * 1.2)
  expect(idle.rate).toBeLessThanOrEqual(before * 1.3 + 1e-9)
  run(idle, 4, (o) => (deep = Math.max(deep, Math.abs(o.Spine2[0])))) // speech stopped: still up for about 5 s
  expect(idle.rate).toBeGreaterThan(before * 1.2)
  expect(deep).toBeGreaterThan(rest * 1.15)
  run(idle, 12)
  expect(idle.rate).toBeLessThan(before * 1.01)
})

test('the inhale is shorter than the exhale, with a short rest after it', () => {
  const idle = createIdle({ rand: seeded() })
  idle.setCalm(true)
  run(idle, 5)
  let up = 0
  let down = 0
  let still = 0
  let prev = Math.abs(idle.update(DT).Spine2[0])
  run(idle, 60, (o) => {
    const v = Math.abs(o.Spine2[0])
    if (v > prev + 1e-12) up++
    else if (v < prev - 1e-12) down++
    else still++
    prev = v
  })
  expect(up).toBeLessThan(down)
  expect(up / (up + down + still)).toBeGreaterThan(0.35)
  expect(up / (up + down + still)).toBeLessThan(0.45)
  expect(still).toBeGreaterThan(0)
  // the shape itself: empty at both ends, full at the end of the inhale, smooth
  expect(breathShape(0)).toBeCloseTo(0, 9)
  expect(breathShape(0.4)).toBeCloseTo(1, 9)
  expect(breathShape(0.999)).toBe(0)
  let step = 0
  for (let p = 0; p < 1; p += 0.001) step = Math.max(step, Math.abs(breathShape(p + 0.001) - breathShape(p)))
  expect(step).toBeLessThan(0.005)
  // chest and shoulders go together
  const o = idle.update(DT)
  expect(Math.sign(o.Spine1[0])).toBe(Math.sign(o.Spine2[0]))
  expect(o.LeftShoulder[2]).toBeCloseTo(-o.RightShoulder[2], 12)
})

test('inhale(): the chest lifts within 300 ms and the lift is gone after 1 s; a second call inside 1 s is ignored', () => {
  const plain = createIdle({ rand: seeded() })
  const idle = createIdle({ rand: seeded() })
  run(plain, 7)
  run(idle, 7)
  expect(idle.inhale()).toBe(true)
  const extra = () => Math.abs(idle.update(DT).Spine2[0] - plain.update(DT).Spine2[0])
  let at300 = 0
  for (let i = 0; i < 18; i++) at300 = extra()
  expect(at300).toBeGreaterThan(ACCENT_AMP * 0.9)
  expect(idle.inhale()).toBe(false) // too soon
  let at1000 = 0
  for (let i = 0; i < 42; i++) at1000 = extra()
  expect(at1000).toBeLessThan(1e-9)
  // the lift goes the same way as a normal breath in
  const a = createIdle({ rand: seeded() })
  a.setCalm(true)
  let breathSign = 0
  run(a, 5, (o) => (breathSign ||= Math.sign(o.Spine2[0])))
  expect(idle.inhale()).toBe(true)
  let lift = 0
  for (let i = 0; i < 15; i++) lift = idle.update(DT).Spine2[0] - plain.update(DT).Spine2[0]
  expect(Math.sign(lift)).toBe(breathSign)
})

test('weight shifts come 15 to 40 s apart, take 2 to 3 s, and Spine2 leans back against them', () => {
  const idle = createIdle({ rand: seeded() })
  let moving = 0
  let prev = 0
  let peak = 0
  let bad = 0
  run(idle, 1200, (o) => {
    if (idle.lean !== prev) moving++
    prev = idle.lean
    peak = Math.max(peak, Math.abs(idle.lean))
    if (Math.abs(idle.lean) > 1e-6 && Math.sign(o.Spine2[2]) !== -Math.sign(idle.lean)) bad++
  })
  expect(bad).toBe(0)
  const times = idle.events.shifts
  expect(times.length).toBeGreaterThanOrEqual(1200 / 40 - 1)
  expect(times[0]).toBeGreaterThanOrEqual(SHIFT_EVERY[0])
  for (const g of gaps(times)) {
    expect(g).toBeGreaterThanOrEqual(SHIFT_EVERY[0] - DT)
    expect(g).toBeLessThanOrEqual(SHIFT_EVERY[1] + DT)
  }
  const each = (moving * DT) / times.length
  expect(each).toBeGreaterThanOrEqual(2 - 2 * DT)
  expect(each).toBeLessThanOrEqual(3 + 2 * DT)
  expect(peak).toBeGreaterThan(0.6 * DEG)
  expect(peak).toBeLessThanOrEqual(1.2 * DEG + 1e-9)
})

test('fingers: one hand changes every 3 to 8 s, then holds still', () => {
  const idle = createIdle({ rand: seeded() })
  const moved = { Left: 0, Right: 0 }
  let both = 0
  let offAxis = 0
  let prev = null
  run(idle, 300, (o) => {
    const now = FINGER_BONES.map((b) => o[b][2])
    if (prev) {
      const l = now.slice(0, 4).some((v, i) => v !== prev[i])
      const r = now.slice(4).some((v, i) => v !== prev[i + 4])
      if (l) moved.Left++
      if (r) moved.Right++
      if (l && r) both++
    }
    prev = now
    for (const b of FINGER_BONES) if (o[b][0] !== 0 || o[b][1] !== 0) offAxis++
  })
  expect(offAxis).toBe(0)
  const times = idle.events.fingers
  expect(times.length).toBeGreaterThanOrEqual(300 / 8 - 1)
  for (const g of gaps(times)) {
    expect(g).toBeGreaterThanOrEqual(FINGER_EVERY[0] - DT)
    expect(g).toBeLessThanOrEqual(FINGER_EVERY[1] + DT)
  }
  expect(moved.Left).toBeGreaterThan(0)
  expect(moved.Right).toBeGreaterThan(0)
  // each change lasts at most 1.2 s, so the fingers are still most of the time
  expect((moved.Left + moved.Right) * DT).toBeLessThanOrEqual(times.length * 1.2 + 1)
  expect(both * DT).toBeLessThan(times.length * 0.3)
})

test('calm mode: only the breathing bones move, and inhale() does nothing', () => {
  const idle = createIdle({ rand: seeded() })
  run(idle, 50) // long enough for a weight shift and some finger changes
  idle.setCalm(true)
  run(idle, 1)
  expect(idle.inhale()).toBe(false)
  const range = {}
  let stray = 0
  run(idle, 60, (o) => {
    for (const name of IDLE_BONES) {
      if (BREATH_BONES.includes(name)) {
        const v = name.endsWith('Shoulder') ? o[name][2] : o[name][0]
        const r = (range[name] ??= [v, v])
        r[0] = Math.min(r[0], v)
        r[1] = Math.max(r[1], v)
        if ((name === 'Spine1' || name === 'Spine2') && o[name][2] !== 0) stray++
      } else for (const a of o[name]) if (a !== 0) stray++
    }
  })
  expect(stray).toBe(0)
  for (const name of BREATH_BONES) expect(range[name][1] - range[name][0], name).toBeGreaterThan(0.25 * DEG)
  // and it comes back
  idle.setCalm(false)
  let sway = 0
  run(idle, 5, (o) => (sway = Math.max(sway, Math.abs(o.Spine[0]))))
  expect(sway).toBeGreaterThan(0)
})

test('no pops: no bone changes by 0.2 degrees or more in one frame, even across inhale, state and calm changes', () => {
  for (const seed of [1, 9, 77]) {
    const idle = createIdle({ rand: seeded(seed) })
    const prev = {}
    let worst = 0
    busy(idle, 400, (o) => {
      for (const name of IDLE_BONES) {
        const p = (prev[name] ??= [0, 0, 0])
        for (let a = 0; a < 3; a++) {
          worst = Math.max(worst, Math.abs(o[name][a] - p[a]))
          p[a] = o[name][a]
        }
      }
    })
    expect(worst).toBeLessThan(0.2 * DEG)
  }
})

test('same seed, same output; a long frame counts as 50 ms; bad input does no harm', () => {
  const snap = (seed) => {
    const idle = createIdle({ rand: seeded(seed) })
    const rows = []
    busy(idle, 90, (o, i) => i % 30 === 0 && rows.push(JSON.stringify(o)))
    return rows
  }
  expect(snap(5)).toEqual(snap(5))
  expect(snap(5)).not.toEqual(snap(6))
  const a = createIdle({ rand: seeded() })
  const b = createIdle({ rand: seeded() })
  expect(JSON.stringify(a.update(3))).toBe(JSON.stringify(b.update(0.05)))
  const c = createIdle({ rand: seeded() })
  for (const dt of [NaN, -1, undefined]) c.update(dt, { arousal: NaN, state: 'nonsense' })
  for (const v of Object.values(c.update(DT))) for (const x of v) expect(Number.isFinite(x)).toBe(true)
})

test('the same object and the same arrays come back every frame', () => {
  const idle = createIdle({ rand: seeded() })
  const first = idle.update(DT)
  const arrays = IDLE_BONES.map((b) => first[b])
  const last = run(idle, 20)
  expect(last).toBe(first)
  IDLE_BONES.forEach((b, i) => expect(last[b]).toBe(arrays[i]))
})
