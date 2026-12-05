// Adaptive picture quality (lib/quality.js; docs/AVATAR-PLAN.md Phase 6). Pure JS.
import { expect, test } from '@playwright/test'
import { TIERS, createQuality, startTier } from '../../Frontend/src/lib/quality.js'

test('phones and small machines start on medium, others on high', () => {
  expect(startTier({ touch: true, memoryGb: 8, cores: 8 })).toBe(1)
  expect(startTier({ touch: false, memoryGb: 4, cores: 8 })).toBe(1)
  expect(startTier({ touch: false, memoryGb: 8, cores: 4 })).toBe(1)
  expect(startTier({ touch: false, memoryGb: 8, cores: 10 })).toBe(2)
  expect(startTier({})).toBe(2)
})

test('the mirror goes first, then the shadows; pixel ratio falls with each step', () => {
  expect(TIERS.map((t) => t.name)).toEqual(['low', 'medium', 'high'])
  expect(TIERS[2]).toMatchObject({ mirror: true, shadows: true, dpr: 2 })
  expect(TIERS[1]).toMatchObject({ mirror: false, shadows: true, dpr: 1.5 })
  expect(TIERS[0]).toMatchObject({ mirror: false, shadows: false, dpr: 1 })
})

test('steps down one at a time, never below low; steps up never above where it started', () => {
  const q = createQuality(1)
  let calls = 0
  q.subscribe(() => calls++)
  q.incline()
  expect(q.settings.name).toBe('medium') // a phone never gets the mirror
  q.decline()
  q.decline()
  q.decline()
  expect(q.settings.name).toBe('low')
  q.incline()
  expect(q.settings.name).toBe('medium')
  expect(calls).toBe(2) // only real changes notify
})

test('after flipping too often it stays on the lower step', () => {
  const q = createQuality(2)
  q.decline()
  q.fallback()
  q.incline()
  expect(q.settings.name).toBe('medium')
  expect(q.locked).toBe(true)
  q.decline()
  expect(q.settings.name).toBe('low') // it can still go down
})
