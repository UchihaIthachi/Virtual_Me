// Lip sync (lib/lipsync.js; docs/AVATAR-PLAN.md Phase 5). Pure JS.
import { expect, test } from '@playwright/test'
import { CLASSES, EXACT_AHEAD_MS, VISEME_NAMES, createLipSync, outputDelayMs, pickBeats, timelineInfo } from '../../Frontend/src/lib/lipsync.js'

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

// ---- exact class, JALI rules (Edwards et al., SIGGRAPH 2016) ----

const seg = (visemes, vtimes, vdurations) => [{ offsetMs: 0, data: { visemes, vtimes, vdurations } }]
// Play like the app does for Kokoro: shapes are looked up EXACT_AHEAD_MS early.
// Returns at(ms, name): the weight on screen at that moment (the last frame drawn),
// and peak(name, from, to).
function run(tl, ms, { dt = DT, phase = 0, strip = false, klass = 'exact' } = {}) {
  const lips = createLipSync()
  const rows = []
  for (let t = phase; t < ms; t += 1000 * dt) {
    const full = { ...timelineInfo(tl, t + EXACT_AHEAD_MS), klass }
    const info = strip ? { klass, now: full.now, next: full.next, toNext: full.toNext } : full
    rows.push([t, { ...lips.update(dt, info) }])
  }
  const at = (when, name) => rows.reduce((last, r) => (r[0] <= when ? r : last), rows[0])[1][name]
  const peak = (name, from, to) => Math.max(...rows.filter((r) => r[0] >= from && r[0] <= to).map((r) => r[1][name]))
  return { at, peak, rows }
}

test('timelineInfo: repeats of one shape count as one longer shape', () => {
  // "aa" three times back to back (the last after a 20 ms gap), then "E"
  const tl = seg(['aa', 'aa', 'aa', 'E', 'aa', 'aa'], [100, 200, 320, 400, 500, 640], [100, 100, 80, 100, 100, 60])
  const a = timelineInfo(tl, 150)
  expect(a).toMatchObject({ now: 'viseme_aa', next: 'viseme_E', nowMs: 300 })
  expect(a.toNext).toBeCloseTo(0.25, 5)
  expect(timelineInfo(tl, 310)).toMatchObject({ now: 'viseme_aa', next: 'viseme_E' }) // inside the 20 ms gap
  // a gap of 30 ms or more is a real pause, not a repeat
  expect(timelineInfo(tl, 550)).toMatchObject({ now: 'viseme_aa', next: 'viseme_sil', nowMs: 100 })
  expect(timelineInfo(tl, 620)).toMatchObject({ now: 'viseme_sil', next: 'viseme_aa', prev: 'viseme_aa', pauseMs: 40 })
  // repeats also join across two pieces of audio
  const two = [
    { offsetMs: 0, data: { visemes: ['O'], vtimes: [0], vdurations: [200] } },
    { offsetMs: 200, data: { visemes: ['O', 'SS'], vtimes: [0, 100], vdurations: [100, 50] } },
  ]
  expect(timelineInfo(two, 50)).toMatchObject({ now: 'viseme_O', next: 'viseme_SS', nowMs: 300 })
})

test('timelineInfo: prev, frac, nowMs, pauseMs and more', () => {
  expect(timelineInfo(TL, 50)).toMatchObject({ now: 'viseme_sil', prev: null, next: 'viseme_PP', more: true })
  const aa = timelineInfo(TL, 255) // "aa" is 180..330
  expect(aa).toMatchObject({ now: 'viseme_aa', prev: 'viseme_PP', next: 'viseme_PP', nowMs: 150, pauseMs: 0, more: true })
  expect(aa.frac).toBeCloseTo(0.5, 5)
  const pause = timelineInfo(TL, 450) // 'sil' is 400..600
  expect(pause).toMatchObject({ now: 'viseme_sil', prev: 'viseme_PP', next: 'viseme_O', nowMs: 200, pauseMs: 200, more: true })
  expect(pause.frac).toBeCloseTo(0.25, 5)
  expect(timelineInfo(TL, 700)).toMatchObject({ now: 'viseme_O', prev: 'viseme_sil', next: null, toNext: null, more: false })
  expect(timelineInfo(TL, 5000)).toMatchObject({ now: 'viseme_sil', prev: 'viseme_O', more: false, pauseMs: 0 })
  expect(timelineInfo([], 100)).toMatchObject({ now: 'viseme_sil', prev: null, next: null, toNext: null, more: false })
  // a trailing 'sil' is not "more"
  expect(timelineInfo(seg(['aa', 'sil'], [0, 100], [100, 300]), 50).more).toBe(false)
})

// "s a s e": two 240 ms vowels between short consonants, after 300 ms of silence
const HOLD_TL = seg(['SS', 'aa', 'SS', 'E', 'SS'], [300, 400, 640, 740, 980], [100, 240, 100, 240, 100])

test('lead: a shape starts to form about 120 ms before its sound and is there when it starts', () => {
  for (const dt of [1 / 60, 1 / 120]) {
    for (const phase of [0, 5, 11]) {
      const { at, peak, rows } = run(HOLD_TL, 1100, { dt, phase })
      const note = `dt ${dt} phase ${phase}`
      // from silence: first movement 90..125 ms before the sound at 300 ms
      const first = rows.find((r) => r[1].viseme_SS > 0.01)[0]
      expect(first, note).toBeGreaterThanOrEqual(175)
      expect(first, note).toBeLessThanOrEqual(210)
      expect(at(300, 'viseme_SS'), note).toBeGreaterThanOrEqual(0.85 * peak('viseme_SS', 300, 400))
      // vowels: at least 85% of their peak at the moment the sound starts
      expect(at(400, 'viseme_aa'), note).toBeGreaterThanOrEqual(0.85 * peak('viseme_aa', 400, 640))
      expect(at(740, 'viseme_E'), note).toBeGreaterThanOrEqual(0.85 * peak('viseme_E', 740, 980))
      expect(peak('viseme_aa', 400, 640), note).toBeGreaterThan(0.65)
    }
  }
})

test('hold and release: a vowel keeps its peak to 70% of its sound, then makes room for the next', () => {
  for (const dt of [1 / 60, 1 / 120]) {
    for (const phase of [0, 5, 11]) {
      const { at, peak } = run(HOLD_TL, 1100, { dt, phase })
      const note = `dt ${dt} phase ${phase}`
      const top = peak('viseme_aa', 400, 640)
      expect(at(400 + 0.7 * 240, 'viseme_aa'), note).toBeGreaterThanOrEqual(0.8 * top)
      expect(at(740 + 0.7 * 240, 'viseme_E'), note).toBeGreaterThanOrEqual(0.8 * peak('viseme_E', 740, 980))
      // not still high once the next sound has started
      expect(at(640, 'viseme_aa'), note).toBeLessThan(0.3 * top)
      expect(at(700, 'viseme_aa'), note).toBeLessThan(0.05 * top)
    }
  }
})

test('release into a pause is slower than making room for another shape (about 120 ms)', () => {
  const { at } = run(seg(['aa'], [200], [300]), 800)
  // the sound ends at 500 ms; the look-ahead starts the release 60 ms earlier
  expect(at(430, 'viseme_aa')).toBeGreaterThan(0.6)
  expect(at(500, 'viseme_aa')).toBeGreaterThan(0.1) // still letting go
  expect(at(620, 'viseme_aa')).toBeLessThan(0.05)
})

test('tongue sounds (DD, nn, kk) are weaker and keep the vowel beside them', () => {
  for (const tongue of ['DD', 'nn', 'kk']) {
    // vowel, tongue sound, vowel: "a d e"
    const between = run(seg(['aa', tongue, 'E'], [100, 340, 480], [240, 140, 240]), 800)
    const w = `viseme_${tongue}`
    const top = between.peak(w, 0, 800)
    expect(top, tongue).toBeGreaterThan(0.25)
    expect(top, tongue).toBeLessThan(0.5 * 0.7 + 0.02) // about half strength
    expect(between.at(400, 'viseme_aa'), tongue).toBeGreaterThan(0.2) // 35% of 0.7 is 0.245
    expect(between.at(400, 'viseme_aa'), tongue).toBeLessThan(0.3)
    // no vowel before it: it keeps the vowel that follows ("s d e")
    const after = run(seg(['SS', tongue, 'E'], [100, 340, 480], [240, 140, 240]), 800)
    expect(after.at(400, 'viseme_E'), tongue).toBeGreaterThan(0.2)
    expect(after.at(400, 'viseme_SS'), tongue).toBeLessThan(0.05)
    // no vowel on either side: just the weaker consonant
    const alone = run(seg(['SS', tongue, 'FF'], [100, 340, 480], [240, 140, 240]), 800)
    expect(alone.peak(w, 0, 800), tongue).toBeLessThan(0.5 * 0.7 + 0.02)
    for (const v of ['viseme_aa', 'viseme_E', 'viseme_I', 'viseme_O', 'viseme_U']) expect(alone.peak(v, 0, 800)).toBe(0)
  }
  // a lip sound in the same place takes over fully
  const lip = run(seg(['aa', 'FF', 'E'], [100, 340, 480], [240, 140, 240]), 800)
  expect(lip.peak('viseme_FF', 0, 800)).toBeGreaterThan(0.6)
  expect(lip.at(420, 'viseme_aa')).toBeLessThan(0.05)
})

test('rounded shapes (O, U, CH, RR) ease in and out slower than the others', () => {
  // the same step in for every shape, straight into the smoother
  const curve = (name) => {
    const lips = createLipSync()
    const out = { in50: 0, in150: 0 }
    for (let i = 1; i <= 30; i++) {
      const w = lips.update(DT, { klass: 'exact', now: name, next: null, toNext: null })
      if (i === 3) out.in50 = w[name]
      if (i === 9) out.in150 = w[name]
    }
    return out
  }
  const plain = curve('viseme_aa')
  for (const k of ['viseme_O', 'viseme_U', 'viseme_CH', 'viseme_RR']) {
    const r = curve(k)
    expect(r.in50, k).toBeLessThan(plain.in50 - 0.05)
    expect(r.in150, k).toBeGreaterThan(0.9 * 0.7) // there after about 150 ms
  }
  for (const k of ['viseme_E', 'viseme_I', 'viseme_SS', 'viseme_FF']) expect(curve(k).in50, k).toBeCloseTo(plain.in50, 9)
  // on a real timeline a rounded vowel is slower to leave than a plain one
  const left = (v) => run(seg([v, 'SS'], [100, 340], [240, 200]), 600).at(340, `viseme_${v}`)
  expect(left('O')).toBeGreaterThan(left('aa'))
  // and it starts earlier, so it is still mostly there when its sound starts
  const o = run(seg(['SS', 'O'], [100, 340], [240, 240]), 600)
  expect(o.at(340, 'viseme_O')).toBeGreaterThan(0.7 * o.peak('viseme_O', 340, 580))
})

test('a short pause keeps 15% of the last shape; a long pause and the end close fully', () => {
  const tl = (pause) => seg(['aa', 'sil', 'E'], [100, 400, 400 + pause], [300, pause, 200])
  // 250 ms pause: 150 ms in, "aa" rests at about 15% of 0.7
  const short = run(tl(250), 700)
  expect(short.at(550, 'viseme_aa')).toBeGreaterThan(0.08)
  expect(short.at(550, 'viseme_aa')).toBeLessThan(0.14)
  // the same with a plain gap instead of a 'sil' entry
  const gap = run(seg(['aa', 'E'], [100, 650], [300, 200]), 700)
  expect(gap.at(550, 'viseme_aa')).toBeCloseTo(short.at(550, 'viseme_aa'), 6)
  // 600 ms pause: closed
  const long = run(tl(600), 1100)
  expect(sum(long.rows.find((r) => r[0] >= 650)[1])).toBeLessThan(0.02)
  // end of the speech (nothing more to say): closed, even though the pause is short
  const end = run(seg(['aa', 'sil'], [100, 400], [300, 200]), 700)
  expect(sum(end.rows.find((r) => r[0] >= 580)[1])).toBeLessThan(0.02)
  const last = run(seg(['aa'], [100], [300]), 700)
  expect(sum(last.rows.find((r) => r[0] >= 580)[1])).toBeLessThan(0.02)
})

test('P/B/M still shuts the mouth with the look-ahead, also next to tongue sounds and pauses', () => {
  for (const before of ['aa', 'O', 'nn']) {
    for (const phase of [0, 5, 11]) {
      const { at, rows } = run(seg(['E', before, 'PP', 'aa'], [100, 300, 500, 580], [200, 200, 80, 200]), 900, { phase })
      const note = `${before} phase ${phase}`
      // at the start of the "p" sound the lips are shut and everything else has let go
      expect(at(500, 'viseme_PP'), note).toBeGreaterThan(0.55)
      const shut = rows.find((r) => r[0] >= 500)[1] // the first frame of the sound
      expect(sum(shut) - shut.viseme_PP, note).toBeLessThan(0.1)
    }
  }
  // "p" after a short pause: the 15% that was kept is gone
  const p = run(seg(['aa', 'sil', 'PP'], [100, 300, 500], [200, 200, 80]), 700)
  expect(p.at(500, 'viseme_PP')).toBeGreaterThan(0.55)
  expect(p.at(500, 'viseme_aa')).toBeLessThan(0.03)
})

test('the cap still holds and nothing flickers on a busy timeline with the look-ahead', () => {
  const names = ['aa', 'DD', 'O', 'PP', 'U', 'nn', 'E', 'sil', 'CH', 'kk', 'I', 'RR', 'aa', 'aa', 'FF', 'O', 'PP', 'sil', 'U', 'DD']
  const durs = [120, 60, 150, 70, 90, 50, 200, 120, 80, 40, 110, 90, 60, 80, 70, 160, 60, 400, 130, 70]
  const starts = durs.map((_, i) => 50 + durs.slice(0, i).reduce((a, b) => a + b, 0))
  const tl = seg(names, starts, durs)
  for (const dt of [1 / 60, 1 / 30, 1 / 144]) {
    const { rows } = run(tl, 2400, { dt })
    let biggest = 0
    rows.forEach(([, w], i) => {
      expect(sum(w)).toBeLessThanOrEqual(CLASSES.exact.strength + 1e-9)
      for (const k of VISEME_NAMES) {
        expect(w[k]).toBeGreaterThanOrEqual(0)
        if (i && dt <= 1 / 60) biggest = Math.max(biggest, Math.abs(w[k] - rows[i - 1][1][k]))
      }
    })
    expect(biggest).toBeLessThan(0.34 * 0.7 + 0.11)
  }
})

test('outputDelayMs: speaker delay in ms, 0 when unknown, never more than 400', () => {
  expect(outputDelayMs({ outputLatency: 0.12, baseLatency: 0.01 })).toBeCloseTo(130, 6)
  expect(outputDelayMs({ baseLatency: 0.005 })).toBeCloseTo(5, 6)
  expect(outputDelayMs({ outputLatency: 0.2 })).toBeCloseTo(200, 6)
  expect(outputDelayMs({})).toBe(0)
  expect(outputDelayMs(null)).toBe(0)
  expect(outputDelayMs(undefined)).toBe(0)
  expect(outputDelayMs({ outputLatency: 2, baseLatency: 0.01 })).toBe(400)
  expect(outputDelayMs({ outputLatency: -0.5 })).toBe(0)
  expect(outputDelayMs({ outputLatency: NaN, baseLatency: 0.01 })).toBeCloseTo(10, 6) // NaN counts as "not given"
  expect(outputDelayMs({ outputLatency: Infinity, baseLatency: 0.01 })).toBe(0)
  expect(outputDelayMs({ outputLatency: 0.1, baseLatency: -Infinity })).toBe(0)
  expect(outputDelayMs({ outputLatency: 'soon', baseLatency: 0.01 })).toBe(0)
})

test('info without the new fields behaves as before', () => {
  // words and guessed never look at the new fields: same weights with and without them
  const busy = seg(['aa', 'DD', 'O', 'sil', 'E', 'nn', 'PP'], [100, 300, 400, 600, 800, 1000, 1100], [200, 100, 200, 200, 200, 100, 80])
  for (const klass of ['words', 'guessed']) {
    const a = run(busy, 1400, { klass })
    const b = run(busy, 1400, { klass, strip: true })
    a.rows.forEach(([, w], i) => expect(w, klass).toEqual(b.rows[i][1]))
  }
  // exact with only { klass, now, next, toNext }: a plain hand-over during the last `lead` seconds
  const lips = createLipSync()
  const { lead, strength } = CLASSES.exact
  for (let i = 0; i < 30; i++) lips.update(DT, { klass: 'exact', now: 'viseme_aa', next: 'viseme_E', toNext: lead + 0.01 })
  expect(lips.weights.viseme_aa).toBeCloseTo(strength, 3)
  expect(lips.weights.viseme_E).toBe(0)
  for (let i = 0; i < 30; i++) lips.update(DT, { klass: 'exact', now: 'viseme_aa', next: 'viseme_E', toNext: lead / 2 })
  expect(lips.weights.viseme_aa).toBeCloseTo(strength / 2, 3)
  expect(lips.weights.viseme_E).toBeCloseTo(strength / 2, 3)
  // no `prev`: a tongue sound is a normal shape at full strength, no vowel is kept
  const dd = createLipSync()
  for (let i = 0; i < 30; i++) dd.update(DT, { klass: 'exact', now: 'viseme_DD', next: 'viseme_E', toNext: 1 })
  expect(dd.weights.viseme_DD).toBeCloseTo(strength, 3)
  expect(dd.weights.viseme_E).toBe(0)
  // no `pauseMs` / `more`: silence closes fully
  const quiet = createLipSync()
  for (let i = 0; i < 12; i++) quiet.update(DT, { klass: 'exact', now: 'viseme_aa', next: null, toNext: null })
  for (let i = 0; i < 30; i++) quiet.update(DT, { klass: 'exact', now: 'viseme_sil', next: 'viseme_E', toNext: 1 })
  expect(sum(quiet.weights)).toBe(0)
  // the stripped exact timeline still ends at rest and under the cap
  run(busy, 1400, { strip: true }).rows.forEach(([, w]) => expect(sum(w)).toBeLessThanOrEqual(strength + 1e-9))
})
