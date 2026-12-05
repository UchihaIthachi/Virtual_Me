// Unit tests for the face's emotion engine (pure JS, runs in Node).
import { expect, test } from '@playwright/test'
import { breath, createEmotionEngine } from '../../Frontend/src/lib/emotion.js'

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
