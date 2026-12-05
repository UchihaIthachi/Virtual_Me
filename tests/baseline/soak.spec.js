// Long-session check (docs/AVATAR-PLAN.md, Phase 6). Not part of `npm test`.
//   cd tests && SOAK_MIN=30 LABEL=laptop npm run soak
// Keeps the avatar busy (gestures, questions, interruptions) and samples memory
// once a minute after a forced garbage collection. Then remounts the avatar 20
// times. Writes docs/avatar/baseline/soak-<LABEL>.json.
//
// Pass rules: the number of geometries, textures and animation actions must be
// the same at the end as after the warm-up; after 20 remounts they must be back
// where they started; with 15+ minutes, the JS heap may not grow by more than
// 2 MB per 10 minutes once the first 5 minutes are over.
import { expect, test } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const MIN = Number(process.env.SOAK_MIN || 30)
const LABEL = process.env.LABEL || 'run'
const OUT = fileURLToPath(new URL('../../docs/avatar/baseline/', import.meta.url))
mkdirSync(OUT, { recursive: true })
test.use({ launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'] } })
test.setTimeout((MIN + 15) * 60_000)

const nd = (l) => l.map((x) => JSON.stringify(x)).join('\n') + '\n'
const sample = (page) =>
  page.evaluate(() => {
    window.gc?.()
    const p = window.__vmPerf
    return { heapMb: performance.memory ? +(performance.memory.usedJSHeapSize / 1e6).toFixed(1) : null, geometries: p.geometries, textures: p.textures, ...window.__vm.mixerStats(), active: window.__vm.compositor.snapshot().active.length, tier: p.tier, fps: p.fps }
  })

test('long session and remounts leave nothing behind', async ({ page }) => {
  await page.route('**/api/track', (r) => r.fulfill({ status: 204, body: '' }))
  await page.route('**/api/ask', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'application/x-ndjson' }, body: nd([{ t: 'say', text: 'The gateway routes orders and journals every one of them first.', facialExpression: 'confident', animation: 'idle', gesture: 'lean' }, { t: 'say', text: 'Twelve pull requests are merged.', facialExpression: 'proud', animation: 'idle', size: 'medium' }, { t: 'done' }]) }))
  await page.addInitScript(() => {
    sessionStorage.setItem('vm.intro', '1')
    let s = 20261205
    Math.random = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  })
  await page.goto('/?debug')
  await page.waitForFunction(() => window.__vm?.nodes?.Hips && window.__vmPerf?.geometries > 0, null, { timeout: 90_000 })
  const box = page.getByRole('textbox').first()
  const actions = ['wave', 'nod', 'shrug', 'bow', 'lookAround', 'shake', 'point', 'yes', 'tilt']
  const samples = []
  const busy = async (i) => {
    await page.evaluate((a) => window.__vm.play(a), actions[i % actions.length])
    await page.waitForTimeout(1500)
    await page.evaluate((a) => window.__vm.play(a), actions[(i * 7 + 3) % actions.length]) // interrupts or overlaps
    await box.fill(`question ${i}`)
    await box.press('Enter')
    await page.waitForTimeout(i % 3 === 0 ? 1200 : 6000) // sometimes ask again before the answer has finished
  }
  // warm-up: everything has been used once before the first sample
  for (let i = 0; i < 4; i++) await busy(i)
  await page.waitForTimeout(8000)
  samples.push({ minute: 0, ...(await sample(page)) })
  for (let m = 1; m <= MIN; m++) {
    const until = Date.now() + 52_000
    let i = m * 10
    while (Date.now() < until) await busy(i++)
    await page.waitForTimeout(8000)
    samples.push({ minute: m, ...(await sample(page)) })
  }

  // 20 remounts of the avatar
  const beforeRemount = await sample(page)
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => window.__vmRemount())
    await page.waitForTimeout(700)
  }
  await page.waitForFunction(() => window.__vm?.nodes?.Hips, null, { timeout: 30_000 })
  await page.waitForTimeout(6000)
  const afterRemount = await sample(page)

  const first = samples[0]
  const last = samples.at(-1)
  const late = samples.filter((s) => s.minute >= 5 && s.heapMb != null)
  let heapPer10Min = null
  if (late.length >= 10) {
    // least-squares slope of heap over time
    const n = late.length
    const mx = late.reduce((a, s) => a + s.minute, 0) / n
    const my = late.reduce((a, s) => a + s.heapMb, 0) / n
    heapPer10Min = +((late.reduce((a, s) => a + (s.minute - mx) * (s.heapMb - my), 0) / late.reduce((a, s) => a + (s.minute - mx) ** 2, 0)) * 10).toFixed(2)
  }
  const report = { label: LABEL, minutes: MIN, recorded: new Date().toISOString(), userAgent: await page.evaluate(() => navigator.userAgent), first, last, heapPer10Min, beforeRemount, afterRemount, samples }
  writeFileSync(`${OUT}soak-${LABEL}.json`, JSON.stringify(report, null, 2))

  for (const k of ['geometries', 'textures', 'actions', 'bindings']) expect(last[k], `${k} after ${MIN} min`).toBe(first[k])
  for (const k of ['geometries', 'textures']) expect(afterRemount[k], `${k} after 20 remounts`).toBe(beforeRemount[k])
  expect(afterRemount.actions, 'animation actions after 20 remounts').toBeLessThanOrEqual(beforeRemount.actions)
  expect(last.active, 'gestures still running at the end').toBeLessThanOrEqual(2)
  if (heapPer10Min != null) expect(heapPer10Min, 'heap growth per 10 minutes').toBeLessThan(2)
})
