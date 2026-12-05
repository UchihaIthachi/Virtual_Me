// Unit tests for the Lab simulation engine (pure JS, runs in Node).
import { expect, test } from '@playwright/test'
import { canInjectOutage, injectOutage, scenario, stateAfter } from '../../Frontend/src/lib/sim/fixLifecycle.js'

test('normal run: order ends filled, journal cleared', () => {
  const s = scenario('normal')
  const end = stateAfter(s, s.length)
  expect(end.order).toBe('Filled')
  expect(end.filled).toBe(500)
  expect(end.journal).toBe(0)
  expect(s.every((x) => x.narration && x.msg)).toBe(true)
})

test('outage run: order held while the exchange is down, replayed, then filled', () => {
  const s = scenario('outage')
  const ids = s.map((x) => x.id)
  expect(ids.indexOf('down')).toBeLessThan(ids.indexOf('resend'))
  expect(ids.indexOf('resend')).toBeLessThan(ids.indexOf('ack'))
  const atHold = stateAfter(s, ids.indexOf('disconnect') + 1)
  expect(atHold).toMatchObject({ exchange: 'down', session: 'down', order: 'Held', journal: 1 })
  expect(stateAfter(s, s.length)).toMatchObject({ order: 'Filled', exchange: 'up', session: 'up', filled: 500 })
})

test('an outage can be injected mid-run only before the exchange acknowledges', () => {
  const s = scenario('normal')
  expect(canInjectOutage(s, 1)).toBe(true)
  const switched = injectOutage(s, 1)
  expect(switched.slice(0, 2)).toEqual(s.slice(0, 2)) // what already happened stays
  expect(switched.some((x) => x.id === 'down')).toBe(true)
  const ack = s.findIndex((x) => x.id === 'ack')
  expect(canInjectOutage(s, ack)).toBe(false)
  expect(injectOutage(s, ack)).toBe(s)
})
