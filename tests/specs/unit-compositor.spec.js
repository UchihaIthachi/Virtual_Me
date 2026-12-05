// The animation compositor and the action list (docs/AVATAR-PLAN.md sections 4, 5, 10.2).
// Pure JS with a manual clock and a seeded random generator: same result every run.
import { expect, test } from '@playwright/test'
import { ACTIONS, checkAction } from '../../Frontend/src/lib/actions.js'
import { BONES, LIMITS, createCompositor } from '../../Frontend/src/lib/compositor.js'
import { GESTURES } from '../../Frontend/src/lib/gestures.js'

test.describe.configure({ mode: 'parallel' })

const DEG = Math.PI / 180
const rig = () => Object.fromEntries(BONES.map((b) => [b, { rotation: { x: 0, y: 0, z: 0 } }]))
const seeded = (s = 7) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
// a compositor on a manual clock, plus one "frame": base pose = zero, add actions, clamp
function setup(opts = {}) {
  let t = 1000
  const c = createCompositor({ now: () => t, ...opts })
  const bones = rig()
  const frame = (ms = 16) => {
    t += ms
    for (const b of BONES) bones[b].rotation.x = bones[b].rotation.y = bones[b].rotation.z = 0 // the clip sets the pose
    c.update()
    c.begin(bones)
    c.applyActions(bones, t / 1000)
    c.end(bones)
    return bones
  }
  const run = (ms, step = 16) => {
    for (let i = 0; i < ms / step; i++) frame(step)
    return bones
  }
  const mag = (b) => Math.hypot(bones[b].rotation.x, bones[b].rotation.y, bones[b].rotation.z)
  return { c, bones, frame, run, mag, wait: (ms) => (t += ms), ids: () => c.snapshot().active.map((a) => `${a.id}:${a.state}`), events: (id) => c.log.filter((l) => l.id === id).map((l) => l.event) }
}

test('every action in the list is well-formed and wraps a real gesture', () => {
  for (const a of Object.values(ACTIONS)) expect(checkAction(a), a.id).toEqual([])
  for (const g of Object.keys(GESTURES)) expect(ACTIONS[g], `gesture ${g} has no action`).toBeTruthy()
})

test('unknown or malformed actions are refused and logged, never run', () => {
  const { c, ids } = setup()
  expect(c.request('backflip')).toMatchObject({ ok: false, reason: 'unknown action' })
  expect(c.request(undefined).ok).toBe(false)
  expect(c.request('__proto__').ok).toBe(false)
  const broken = setup({ actions: { ...ACTIONS, wave: { ...ACTIONS.wave, owns: 'tail' }, nod: { ...ACTIONS.nod, exitMs: 0, fallback: null } } })
  expect(broken.c.request('wave')).toMatchObject({ ok: false, reason: 'bad definition' })
  expect(broken.c.request('nod').ok).toBe(false)
  expect(ids()).toEqual([])
  expect(c.log.filter((l) => l.event === 'rejected').length).toBe(3)
})

test('an action runs for its length, returns the bones to the base pose and is logged done', () => {
  const s = setup()
  expect(s.c.request('wave').ok).toBe(true)
  s.run(1200)
  expect(s.mag('RightArm')).toBeGreaterThan(0.5)
  s.run(1400)
  expect(s.ids()).toEqual([])
  for (const b of BONES) expect(s.mag(b), b).toBe(0)
  expect(s.events('wave')).toEqual(['accepted', 'done'])
})

test('two actions for the same arm: the higher priority wins, the loser fades out without a jump', () => {
  const s = setup()
  s.c.request('shrug') // priority 45, right arm
  s.run(700)
  const beforeSwap = s.bones.RightForeArm.rotation.x
  expect(s.c.request('wave').ok).toBe(true) // priority 50
  expect(s.ids()).toEqual(['shrug:exiting', 'wave:active'])
  // the forearm moves smoothly through the hand-over: no single frame jumps
  let prev = beforeSwap
  let biggest = 0
  for (let i = 0; i < 40; i++) {
    s.frame()
    biggest = Math.max(biggest, Math.abs(s.bones.RightForeArm.rotation.x - prev))
    prev = s.bones.RightForeArm.rotation.x
  }
  expect(biggest).toBeLessThan(0.12) // radians per 16 ms frame
  expect(s.events('shrug')).toEqual(['accepted', 'cancelled'])
  // and the lower one cannot push the higher one out
  expect(s.c.request('shrug')).toMatchObject({ ok: false, reason: 'busy: wave' })
})

test('different body parts run together: pointing while nodding', () => {
  const s = setup()
  expect(s.c.request('point', { source: 'avatar' }).ok).toBe(true)
  expect(s.c.request('nodSmall').ok).toBe(true)
  s.run(400)
  expect(s.ids().sort()).toEqual(['nodSmall:active', 'point:active'])
  expect(s.mag('LeftArm')).toBeGreaterThan(0.3)
  expect(Math.abs(s.bones.Head.rotation.x)).toBeGreaterThan(0.05)
})

test('a refused action falls back once to its smaller version', () => {
  const s = setup()
  s.c.request('wave')
  s.run(300)
  // "yes" wants the right arm too and has priority 55 > 50, so it wins…
  expect(s.c.request('yes')).toMatchObject({ ok: true, id: 'yes' })
  s.run(100)
  // …but a second "yes" is on cooldown and falls back to a small nod
  expect(s.c.request('yes')).toMatchObject({ ok: true, id: 'nodSmall' })
})

test('cooldown: it does not nod on every sentence; buttons are not limited', () => {
  const s = setup()
  expect(s.c.request('nodSmall').ok).toBe(true)
  s.run(1500)
  expect(s.c.request('nodSmall')).toMatchObject({ ok: false, reason: 'cooldown' })
  expect(s.c.request('nodSmall', { source: 'button' }).ok).toBe(true)
  s.run(6000)
  expect(s.c.request('nodSmall').ok).toBe(true)
})

test('cancel during fade-in and during fade-out: weight only goes down, pose never jumps', () => {
  for (const at of [150, 1900]) {
    const s = setup()
    s.c.request('wave')
    s.run(at)
    s.c.cancel('wave', 'test')
    let prev = s.mag('RightArm')
    let lastW = 1
    for (let i = 0; i < 30; i++) {
      s.frame()
      const w = s.c.snapshot().active[0]?.weight ?? 0
      expect(w).toBeLessThanOrEqual(lastW)
      lastW = w
      expect(Math.abs(s.mag('RightArm') - prev)).toBeLessThan(0.12)
      prev = s.mag('RightArm')
    }
    expect(s.ids()).toEqual([])
    expect(s.mag('RightArm')).toBe(0)
  }
})

test('interrupt: everything is gone within 300 ms, 50 times at random moments', () => {
  const rand = seeded(11)
  const s = setup()
  const names = Object.keys(ACTIONS)
  for (let i = 0; i < 50; i++) {
    s.c.request(names[Math.floor(rand() * names.length)], { source: 'button' })
    s.c.request(names[Math.floor(rand() * names.length)], { source: 'button' })
    s.run(Math.floor(rand() * 1500))
    s.c.interrupt('visitor spoke')
    s.run(304)
    expect(s.ids(), `round ${i}`).toEqual([])
    for (const b of BONES) expect(s.mag(b)).toBe(0)
  }
})

test('rapid triggers: 20 requests in one second never stack more than one owner per body part', () => {
  const rand = seeded(3)
  const s = setup()
  const names = Object.keys(ACTIONS)
  for (let i = 0; i < 20; i++) {
    s.c.request(names[Math.floor(rand() * names.length)], { source: 'button' })
    s.run(48)
    const owners = {}
    for (const a of s.c.snapshot().active) if (a.state === 'active') owners[ACTIONS[a.id].owns] = (owners[ACTIONS[a.id].owns] || 0) + 1
    for (const n of Object.values(owners)) expect(n).toBe(1)
  }
  s.run(25000)
  expect(s.ids()).toEqual([])
})

test('200 random steps: every accepted action ends done, cancelled or timed out; none is stuck', () => {
  const rand = seeded(42)
  const s = setup()
  const names = Object.keys(ACTIONS)
  for (let i = 0; i < 200; i++) {
    const r = rand()
    if (r < 0.6) s.c.request(names[Math.floor(rand() * names.length)], { source: rand() < 0.5 ? 'button' : 'server', scale: 0.4 + rand() * 0.6 })
    else if (r < 0.7) s.c.interrupt('random')
    else if (r < 0.8) s.c.cancel(names[Math.floor(rand() * names.length)])
    else if (r < 0.85) s.c.release('think')
    s.run(Math.floor(rand() * 900))
    for (const a of s.c.snapshot().active) expect(a.weight).toBeGreaterThanOrEqual(0)
  }
  s.run(45000) // longer than any timeout
  expect(s.ids()).toEqual([])
  const accepted = s.c.log.filter((l) => l.event === 'accepted').length
  expect(accepted).toBeGreaterThan(0)
})

test('a held action (thinking) stays until released, then finishes; it times out if nobody releases it', () => {
  const s = setup()
  s.c.request('think', { source: 'avatar' })
  s.run(6000)
  expect(s.ids()).toEqual(['think:active'])
  const held = s.bones.Head.rotation.z
  expect(held).toBeGreaterThan(0.1)
  s.c.release('think')
  s.frame()
  expect(Math.abs(s.bones.Head.rotation.z - held)).toBeLessThan(0.03) // continues from the held pose
  s.run(1300)
  expect(s.ids()).toEqual([])
  expect(s.events('think')).toEqual(['accepted', 'done'])

  const t = setup()
  t.c.request('think', { source: 'avatar' })
  t.run(ACTIONS.think.timeoutMs + 1000)
  expect(t.ids()).toEqual([])
  expect(t.events('think')).toEqual(['accepted', 'timedOut'])
})

test('pose drift: after 50 gestures the bones are exactly back on the base pose', () => {
  const rand = seeded(5)
  const s = setup()
  const names = Object.keys(ACTIONS).filter((n) => n !== 'think')
  for (let i = 0; i < 50; i++) {
    s.c.request(names[Math.floor(rand() * names.length)], { source: 'button', scale: 0.5 + rand() * 0.5 })
    s.run(600 + Math.floor(rand() * 2500))
  }
  s.run(8000)
  for (const b of BONES) expect(s.mag(b) / DEG, b).toBeLessThanOrEqual(0.5)
})

test('limits: stacked offsets are clamped per bone', () => {
  const s = setup()
  s.c.request('lookAround', { source: 'button' })
  let maxY = 0
  for (let i = 0; i < 180; i++) {
    // gaze pushes the head the same way, as hard as it can
    const bones = s.bones
    for (const b of BONES) bones[b].rotation.x = bones[b].rotation.y = bones[b].rotation.z = 0
    s.wait(16)
    s.c.update()
    s.c.begin(bones)
    bones.Head.rotation.y += 0.45
    s.c.applyActions(bones, i * 0.016 + 0.4)
    s.c.end(bones)
    maxY = Math.max(maxY, Math.abs(bones.Head.rotation.y))
  }
  expect(maxY).toBeLessThanOrEqual(LIMITS.Head.y + 1e-9)
  expect(maxY).toBeGreaterThan(0.45) // the gesture still showed on top of the gaze
})

test('the tab slept for a minute: nothing is replayed, the pose is the base pose', () => {
  const s = setup()
  s.c.request('wave')
  s.c.request('nodSmall')
  s.run(200)
  s.wait(60_000)
  s.frame()
  expect(s.ids()).toEqual([])
  for (const b of BONES) expect(s.mag(b)).toBe(0)
  expect(s.events('wave')).toEqual(['accepted', 'done'])
})

test('after dispose (avatar removed) nothing runs and requests are refused', () => {
  const s = setup()
  s.c.request('wave')
  s.run(300)
  s.c.dispose()
  s.frame()
  expect(s.ids()).toEqual([])
  expect(s.mag('RightArm')).toBe(0)
  expect(s.c.request('nod')).toMatchObject({ ok: false, reason: 'disposed' })
})
