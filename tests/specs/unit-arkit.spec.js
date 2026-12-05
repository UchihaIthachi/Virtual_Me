// Unit tests for the Stage 4 face mapping (pure JS, runs in Node): our emotion
// engine + visemes → one frame of the 52 ARKit blendshapes a LAM head takes.
import { expect, test } from '@playwright/test'
import { ARKIT, VISEME_TO_ARKIT, createArkitFace } from '../../Frontend/src/lib/arkitFace.js'
import { facialExpressions } from '../../Frontend/src/lib/expressions.js'

test.describe.configure({ mode: 'parallel' })
const seeded = () => {
  let r = 0.3
  return () => (r = ((r * 9301 + 49297) % 233280) / 233280)
}
const run = (f, secs, opts) => {
  let out
  for (let i = 0; i < secs * 60; i++) out = f.update(1 / 60, opts)
  return out
}

test('a frame has all 52 ARKit keys, each between 0 and 1', () => {
  expect(ARKIT).toHaveLength(52)
  const f = createArkitFace({ rand: seeded() })
  f.set('laugh')
  const out = run(f, 2, { speaking: true, viseme: 'viseme_aa' })
  expect(Object.keys(out).sort()).toEqual([...ARKIT].sort())
  for (const v of Object.values(out)) expect(v >= 0 && v <= 1).toBe(true)
})

test('every viseme and expression only uses real ARKit names', () => {
  const names = new Set(ARKIT)
  expect(Object.keys(VISEME_TO_ARKIT)).toHaveLength(15)
  for (const shape of Object.values(VISEME_TO_ARKIT)) for (const k of Object.keys(shape)) expect(names.has(k), k).toBe(true)
  for (const [name, shape] of Object.entries(facialExpressions)) for (const k of Object.keys(shape)) expect(names.has(k), `${name}.${k}`).toBe(true)
})

test('lips follow the viseme only while speaking', () => {
  const f = createArkitFace({ rand: seeded() })
  expect(run(f, 0.5, { speaking: true, viseme: 'viseme_aa' }).jawOpen).toBeGreaterThan(0.45)
  expect(run(f, 0.5, { speaking: true, viseme: 'viseme_U' }).mouthPucker).toBeGreaterThan(0.45)
  expect(run(f, 1, { speaking: false, viseme: 'viseme_aa' }).jawOpen).toBeLessThan(0.05)
})

test('expressions show on the face, and it blinks', () => {
  const f = createArkitFace({ rand: seeded() })
  f.set('smile')
  const out = run(f, 1.5, {})
  expect(out.mouthSmileLeft).toBeGreaterThan(0.2)
  let blinked = false
  for (let i = 0; i < 60 * 8; i++) if (f.update(1 / 60, {}).eyeBlinkLeft > 0.6) blinked = true
  expect(blinked).toBe(true)
})
