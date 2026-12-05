// Lip sync (lib/lipsync.js; docs/AVATAR-PLAN.md Phase 5). Pure JS.
import { expect, test } from '@playwright/test'
import { CLASSES, VISEME_NAMES, createLipSync, pickBeats, timelineInfo } from '../../Frontend/src/lib/lipsync.js'

test.describe.configure({ mode: 'parallel' })
const DT = 1 / 60
const sum = (w) => VISEME_NAMES.reduce((a, k) => a + w[k], 0)
// a small Kokoro-style timeline: "map" then "oh", shapes in ms
const TL = [
  { offsetMs: 0, data: { visemes: ['PP', 'aa', 'PP', 'sil', 'O'], vtimes: [100, 180, 330, 400, 600], vdurations: [80, 150, 70, 200, 250], words: ['map', 'oh'], wtimes: [100, 600] } },
]
// play a timeline through the smoother like the app does
function play(klass, tl = TL, ms = 1100, each) {
  const lips = createLipSync()
  for (let t = 0; t < ms; t += 1000 * DT) {
    const info = t < 900 ? { ...timelineInfo(tl, t), klass } : null // audio ends at 900 ms
    each?.(lips.update(DT, info), t)
  }
  return lips
}

test('timelineInfo: the shape now, the next one and how soon', () => {
  expect(timelineInfo(TL, 200)).toMatchObject({ klass: 'exact', now: 'viseme_aa', next: 'viseme_PP' })
  expect(timelineInfo(TL, 200).toNext).toBeCloseTo(0.13, 2)
  expect(timelineInfo(TL, 450)).toMatchObject({ now: 'viseme_sil', next: 'viseme_O' })
  expect(timelineInfo(TL, 5000)).toMatchObject({ now: 'viseme_sil', next: null, toNext: null })
})

test('shapes overlap: the next one starts before the current one has ended', () => {
  let overlap = false
  play('exact', TL, 400, (w, t) => {
    if (t > 290 && t < 330 && w.viseme_PP > 0.03 && w.viseme_aa > 0.2) overlap = true
  })
  expect(overlap).toBe(true)
})

test('no one-frame flicker: no weight jumps more than a third of full strength in one frame', () => {
  for (const klass of Object.keys(CLASSES)) {
    const prev = Object.fromEntries(VISEME_NAMES.map((k) => [k, 0]))
    let biggest = 0
    play(klass, TL, 1100, (w) => {
      for (const k of VISEME_NAMES) {
        biggest = Math.max(biggest, Math.abs(w[k] - prev[k]))
        prev[k] = w[k]
      }
    })
    expect(biggest, klass).toBeLessThan(0.34 * 0.7 + 0.11)
    expect(biggest, klass).toBeGreaterThan(0)
  }
})

test('lips close for P/B/M: at the second "p" the open shape has let go', () => {
  let atClose = null
  play('exact', TL, 420, (w, t) => {
    if (t >= 345 && !atClose) atClose = { ...w } // 15 ms into the 70 ms closure
  })
  expect(atClose.viseme_PP).toBeGreaterThan(0.45)
  expect(atClose.viseme_aa).toBeLessThan(0.1)
})

test('the total opening is capped at the class strength', () => {
  for (const klass of Object.keys(CLASSES)) play(klass, TL, 1100, (w) => expect(sum(w), klass).toBeLessThanOrEqual(CLASSES[klass].strength + 1e-9))
})

test('less exact timing means a quieter, smoother mouth', () => {
  const peak = (klass) => {
    let m = 0
    play(klass, TL, 900, (w) => (m = Math.max(m, w.viseme_aa)))
    return m
  }
  expect(peak('exact')).toBeGreaterThan(peak('words'))
  expect(peak('words')).toBeGreaterThan(peak('guessed'))
  expect(peak('guessed')).toBeGreaterThan(0.05)
})

test('the mouth is at rest 150 ms after the audio ends', () => {
  for (const klass of Object.keys(CLASSES)) {
    let after = null
    // "oh" is still sounding at 850 ms; audio ends at 900
    play(klass, TL, 1100, (w, t) => {
      if (t >= 1045 && after === null) after = sum(w)
    })
    expect(after, klass).toBeLessThan(0.05)
  }
})

test('unknown shape names and silence never break it', () => {
  const lips = createLipSync()
  expect(() => lips.update(DT, { klass: 'exact', now: 'viseme_zz', next: 'banana', toNext: 0.01 })).not.toThrow()
  expect(() => lips.update(DT, { klass: 'nope', now: 'viseme_aa' })).not.toThrow()
  expect(() => lips.update(DT, null)).not.toThrow()
  expect(sum(lips.weights)).toBe(0)
})

test('emphasis beats: numbers and longer content words, at least 1.5 s apart, never the first instant', () => {
  const tl = [
    { offsetMs: 0, data: { words: ['The', 'gateway', 'handles', 'orders', 'in', '40', 'microseconds'], wtimes: [0, 200, 700, 1100, 1500, 1800, 2100] } },
    { offsetMs: 3000, data: { words: ['and', 'it', 'is', 'reliable'], wtimes: [0, 150, 300, 500] } },
  ]
  const beats = pickBeats(tl)
  expect(beats[0]).toBe(700) // "handles" (the first strong word, "gateway" at 200 ms, is too early)
  for (let i = 1; i < beats.length; i++) expect(beats[i] - beats[i - 1]).toBeGreaterThanOrEqual(1500)
  expect(beats).toContain(3500) // "reliable"
  expect(pickBeats([{ offsetMs: 0, data: { words: ['it', 'is', 'so'], wtimes: [0, 400, 900] } }])).toEqual([])
})
