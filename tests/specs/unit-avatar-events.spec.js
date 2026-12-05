// The doorway every avatar message passes through (lib/avatarEvents.js):
// old clip names become emotion + size, unknown values are dropped and noted,
// and no ordinary answer can start a full-body clip. Pure JS, runs in Node.
import { expect, test } from '@playwright/test'
import { EMOTIONS, SIZES, createNormaliser } from '../../Frontend/src/lib/avatarEvents.js'
import { GESTURES } from '../../Frontend/src/lib/gestures.js'
import { facialExpressions } from '../../Frontend/src/lib/expressions.js'
import { ACTIONS, GREETING, poke } from '../../Frontend/src/lib/local.js'

test.describe.configure({ mode: 'parallel' })
const fresh = () => {
  let t = 0
  const n = createNormaliser({ now: () => t })
  return { ...n, wait: (ms) => (t += ms) }
}

test('every emotion the doorway allows has a face; angry and crazy are not allowed', () => {
  for (const e of EMOTIONS) if (e !== 'default') expect(facialExpressions[e], e).toBeTruthy()
  expect(EMOTIONS).not.toContain('angry')
  expect(EMOTIONS).not.toContain('crazy')
  const { normalise, notes } = fresh()
  expect(normalise({ facialExpression: 'angry' }).emotion).toBe('default')
  expect(notes.join()).toContain('unknown emotion "angry"')
})

// what the servers used to send (and old cached clients may still send)
const LEGACY = [
  ['achievement', { facialExpression: 'proud', animation: 'happy', gesture: 'nod' }, { emotion: 'proud', size: 'small', gesture: 'nodSmall' }],
  ['hobby', { facialExpression: 'laugh', animation: 'happy', gesture: 'laugh' }, { emotion: 'laugh', size: 'small', gesture: 'laugh', gestureScale: 0.5, laughSound: false }],
  ['greeting fallback', { facialExpression: 'smile', animation: 'happy' }, { emotion: 'smile', size: 'small', gesture: null }],
  ['brain offline', { facialExpression: 'sad', animation: 'loser' }, { emotion: 'apologetic', size: 'small', gesture: 'dip' }],
  ['agent sad beat', { facialExpression: 'sad', animation: 'sad' }, { emotion: 'sad', size: 'small', gesture: null }],
  ['happy clip, no face', { animation: 'happy' }, { emotion: 'smile', size: 'small' }],
  ['dont know', { facialExpression: 'embarrassed', animation: 'idle', gesture: 'shrug' }, { emotion: 'embarrassed', gesture: 'shrug', gestureScale: 0.7 }],
  ['technical', { facialExpression: 'confident', animation: 'idle', gesture: 'lean' }, { emotion: 'confident', gesture: 'lean', gestureScale: 1 }],
]
for (const [name, msg, want] of LEGACY) {
  test(`old server message "${name}" → no clip, ${want.emotion} ${want.size || ''}`, () => {
    const got = fresh().normalise(msg)
    expect(got.clip).toBeNull()
    expect(got).toMatchObject(want)
  })
}

test('full-body clips: jump only from a button; dance, kiss and unknown names never', () => {
  const { normalise, notes } = fresh()
  expect(normalise({ animation: 'jump', source: 'button' }).clip).toBe('jump')
  expect(normalise({ animation: 'jump' }).clip).toBeNull()
  for (const a of ['dance', 'kiss', 'backflip', 'happy', 'sad', 'loser']) {
    expect(normalise({ animation: a }).clip, a).toBeNull()
    expect(normalise({ animation: a, source: 'button' }).clip, `${a} button`).toBeNull()
  }
  expect(notes.join()).toContain('button-only')
  expect(notes.join()).toContain('"backflip" ignored')
})

test('sizes: small by default, strength follows size, unknown size falls back', () => {
  const { normalise } = fresh()
  expect(normalise({ facialExpression: 'smile' })).toMatchObject({ size: 'small', strength: SIZES.small })
  expect(normalise({ facialExpression: 'smile', size: 'medium' })).toMatchObject({ size: 'medium', strength: SIZES.medium, gesture: 'nodSmall' })
  expect(normalise({ facialExpression: 'smile', size: 'huge' }).size).toBe('small')
  expect(normalise({ facialExpression: 'sad', size: 'medium' }).gesture).toBe('tilt')
})

test('a big happy reaction is contained and at most once per 3 minutes', () => {
  const n = fresh()
  expect(n.normalise({ facialExpression: 'smile', size: 'big' })).toMatchObject({ size: 'big', gesture: 'yes', clip: null })
  n.wait(60_000)
  expect(n.normalise({ facialExpression: 'smile', size: 'big' }).size).toBe('medium')
  n.wait(180_000)
  expect(n.normalise({ facialExpression: 'proud', size: 'big' }).size).toBe('big')
})

test('it does not nod on every sentence', () => {
  const n = fresh()
  expect(n.normalise({ facialExpression: 'confident', gesture: 'nod' }).gesture).toBe('nodSmall')
  n.wait(1500)
  expect(n.normalise({ facialExpression: 'confident', gesture: 'nod' }).gesture).toBeNull()
  n.wait(6000)
  expect(n.normalise({ facialExpression: 'confident', gesture: 'nod' }).gesture).toBe('nodSmall')
})

test('unknown gestures are dropped, never guessed', () => {
  const { normalise, notes } = fresh()
  expect(normalise({ gesture: 'backflip' }).gesture).toBeNull()
  expect(notes.join()).toContain('unknown gesture "backflip"')
})

test('every action button gives a known reaction; only Jump plays a clip', () => {
  for (const a of ACTIONS) {
    const got = fresh().normalise({ ...a.m, source: 'button' })
    expect(EMOTIONS, a.id).toContain(got.emotion)
    if (got.gesture) expect(GESTURES[got.gesture], `${a.id} gesture`).toBeTruthy()
    expect(got.clip, a.id).toBe(a.id === 'jump' ? 'jump' : null)
  }
  const by = (id) => fresh().normalise({ ...ACTIONS.find((a) => a.id === id).m, source: 'button' })
  expect(by('laugh')).toMatchObject({ emotion: 'laugh', size: 'medium', gesture: 'laugh', gestureScale: 1, laughSound: true })
  expect(by('proud')).toMatchObject({ emotion: 'proud', size: 'medium', gesture: 'nod' })
  expect(by('sad')).toMatchObject({ emotion: 'sad', size: 'medium', gesture: 'tilt' })
  expect(by('nod').gesture).toBe('nod') // the button keeps the full nod
})

test('greeting and pokes are small and known', () => {
  expect(fresh().normalise(GREETING)).toMatchObject({ emotion: 'smile', size: 'small', gesture: 'wave', clip: null })
  for (let i = 0; i < 40; i++) {
    const p = poke()
    expect(p.source).toBe('button')
    const got = fresh().normalise(p)
    expect(EMOTIONS).toContain(got.emotion)
  }
})

test('new small gestures stay small (radians added to the head)', () => {
  const peak = (name, bone = 'Head') => {
    let max = 0
    for (let p = 0; p <= 1; p += 0.02) {
      const b = Object.fromEntries(['Head', 'Spine2', 'RightArm', 'RightForeArm'].map((k) => [k, { rotation: { x: 0, y: 0, z: 0 } }]))
      GESTURES[name].apply(b, p, p * GESTURES[name].dur)
      max = Math.max(max, Math.hypot(b[bone].rotation.x, b[bone].rotation.y, b[bone].rotation.z))
    }
    return max
  }
  expect(peak('nodSmall')).toBeLessThan(0.16) // about 9 degrees
  expect(peak('dip')).toBeLessThan(0.16)
  expect(peak('tilt')).toBeLessThan(0.14)
  expect(peak('yes', 'RightArm')).toBeLessThan(0.5) // upper arm barely lifts: the hand stays at chest height
  for (const g of ['nodSmall', 'dip', 'tilt', 'yes']) {
    const b = { Head: { rotation: { x: 0, y: 0, z: 0 } }, Spine2: { rotation: { x: 0, y: 0, z: 0 } }, RightArm: { rotation: { x: 0, y: 0, z: 0 } }, RightForeArm: { rotation: { x: 0, y: 0, z: 0 } } }
    GESTURES[g].apply(b, 1, GESTURES[g].dur)
    expect(Math.abs(b.Head.rotation.x) + Math.abs(b.RightForeArm.rotation.z) + Math.abs(b.RightArm.rotation.z), `${g} ends at rest`).toBeLessThan(0.001)
  }
})
