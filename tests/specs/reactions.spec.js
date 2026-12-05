// Phase 1 of docs/AVATAR-PLAN.md in the real app: ordinary answers never start a
// full-body clip, errors look apologetic, and only the Jump button still jumps.
import { expect, test } from '@playwright/test'

const nd = (l) => l.map((x) => JSON.stringify(x)).join('\n') + '\n'
const reaction = (page) => page.evaluate(() => window.__vm?.reaction?.())

test.beforeEach(async ({ page }) => {
  await page.route('**/api/track', (r) => r.fulfill({ status: 204, body: '' }))
  await page.addInitScript(() => sessionStorage.setItem('vm.intro', '1'))
})

async function ask(page, body, q = 'Tell me something') {
  await page.route('**/api/ask', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'application/x-ndjson' }, body }))
  await page.goto('/?debug')
  await page.waitForFunction(() => window.__vm?.nodes?.Hips, null, { timeout: 60_000 })
  const box = page.getByRole('textbox').first()
  await box.fill(q)
  await box.press('Enter')
}

test('an old-style "happy" answer smiles and nods; it does not play the celebration clip', async ({ page }) => {
  await ask(page, nd([{ t: 'say', text: 'Twelve of his pull requests are merged.', facialExpression: 'proud', animation: 'happy', gesture: 'nod' }, { t: 'done' }]))
  await expect.poll(() => reaction(page)).toMatchObject({ emotion: 'proud', size: 'small', gesture: 'nodSmall', clipPlaying: 'idle' })
})

test('a server error looks apologetic, not like the "loser" clip', async ({ page }) => {
  await ask(page, nd([{ t: 'say', text: 'Sorry, my brain is offline for a moment.', facialExpression: 'sad', animation: 'loser' }, { t: 'done' }]))
  await expect.poll(() => reaction(page)).toMatchObject({ emotion: 'apologetic', gesture: 'dip', clipPlaying: 'idle' })
})

test('a clip name from the server is ignored and noted, even a real one', async ({ page }) => {
  await ask(page, nd([{ t: 'say', text: 'Whee.', facialExpression: 'surprised', animation: 'jump' }, { t: 'done' }]))
  await expect.poll(() => reaction(page)).toMatchObject({ emotion: 'surprised', clipPlaying: 'idle' })
  expect(await page.evaluate(() => window.__vm.notes.join('|'))).toContain('button-only')
})

test('buttons: Laugh and Proud stay in place; Jump is the only one that plays a clip', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'same code path; the rail is desktop-only')
  await page.goto('/?debug')
  await page.waitForFunction(() => window.__vm?.nodes?.Hips, null, { timeout: 60_000 })
  const rail = page.getByLabel('Actions and emotions').last()
  await rail.locator('button[title="Laugh"]').click()
  await expect.poll(() => reaction(page)).toMatchObject({ emotion: 'laugh', size: 'medium', clipPlaying: 'idle', source: 'button' })
  await page.waitForTimeout(2500)
  await rail.locator('button[title="Proud"]').click()
  await expect.poll(() => reaction(page)).toMatchObject({ emotion: 'proud', size: 'medium', clipPlaying: 'idle' })
  await page.waitForTimeout(2500)
  await rail.locator('button[title="Jump"]').click()
  await expect.poll(() => reaction(page)).toMatchObject({ clipPlaying: 'jump', source: 'button' })
})

// Phase 2: gestures go through the compositor (lib/compositor.js)
const comp = (page) => page.evaluate(() => window.__vm.compositor.snapshot())

test('a gesture really moves the arm, ends by itself and leaves nothing running', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'same code path; the rail is desktop-only')
  await page.goto('/?debug')
  await page.waitForFunction(() => window.__vm?.nodes?.Hips, null, { timeout: 60_000 })
  const arm = () => page.evaluate(() => window.__vm.nodes.RightArm.rotation.x)
  const rest = await arm()
  await page.getByLabel('Actions and emotions').last().locator('button[title="Wave"]').click()
  await expect.poll(async () => (await comp(page)).active.map((a) => a.id)).toContain('wave')
  await expect.poll(async () => Math.abs((await arm()) - rest)).toBeGreaterThan(0.5)
  await expect.poll(async () => (await comp(page)).active.length, { timeout: 15_000 }).toBe(0)
  expect((await comp(page)).log.filter((l) => l.id === 'wave').map((l) => l.event)).toEqual(['accepted', 'done'])
})

test('pressing buttons quickly never leaves a stuck or doubled gesture', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'same code path; the rail is desktop-only')
  await page.goto('/?debug')
  await page.waitForFunction(() => window.__vm?.nodes?.Hips, null, { timeout: 60_000 })
  const rail = page.getByLabel('Actions and emotions').last()
  for (const b of ['Wave', 'Shrug', 'Nod', 'Bow', 'Wave', 'No', 'Look', 'Shrug']) {
    await rail.locator(`button[title="${b}"]`).click()
    await page.waitForTimeout(250)
    const act = (await comp(page)).active.filter((a) => a.state === 'active').map((a) => a.id)
    expect(new Set(act).size).toBe(act.length)
  }
  await expect.poll(async () => (await comp(page)).active.length, { timeout: 20_000 }).toBe(0)
  const log = (await comp(page)).log
  expect(log.some((l) => l.event === 'interrupt')).toBe(true) // each press starts a new turn and fades the old gesture
})

test('an unknown gesture from the server is refused; the answer is still shown', async ({ page }) => {
  await ask(page, nd([{ t: 'say', text: 'Here you go.', facialExpression: 'smile', animation: 'idle', gesture: 'backflip' }, { t: 'done' }]))
  await expect(page.getByText('Here you go.').first()).toBeVisible()
  await expect.poll(() => reaction(page)).toMatchObject({ emotion: 'smile', gesture: null })
  expect((await comp(page)).active.length).toBe(0)
})

// Phase 3: reduced motion and gaze
test('reduced motion: gestures are refused and Jump stays in place; the answer is still shown', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await ask(page, nd([{ t: 'say', text: 'Hello there.', facialExpression: 'smile', animation: 'idle', gesture: 'wave' }, { t: 'done' }]))
  await expect(page.getByText('Hello there.').first()).toBeVisible()
  await expect.poll(() => reaction(page)).toMatchObject({ emotion: 'smile', gesture: null, clipPlaying: 'idle' })
  expect((await comp(page)).active.length).toBe(0)
  expect((await comp(page)).log.some((l) => l.reason === 'reduced motion')).toBe(true)
  expect(await page.evaluate(() => window.__vm.play('jump'))).toMatchObject({ ok: false })
})

test('while waiting for an answer he looks away; when it arrives he looks back', async ({ page }) => {
  let release
  const gate = new Promise((r) => (release = r))
  await page.route('**/api/ask', async (r) => {
    await gate
    await r.fulfill({ status: 200, headers: { 'content-type': 'application/x-ndjson' }, body: nd([{ t: 'say', text: 'Here is the answer.', facialExpression: 'confident', animation: 'idle' }, { t: 'done' }]) })
  })
  await page.goto('/?debug')
  await page.waitForFunction(() => window.__vm?.nodes?.Hips, null, { timeout: 60_000 })
  const box = page.getByRole('textbox').first()
  await box.fill('A slow question')
  await box.press('Enter')
  await expect.poll(() => page.evaluate(() => window.__vm.state())).toBe('thinking')
  await expect.poll(() => page.evaluate(() => window.__vm.gaze.target), { timeout: 15_000 }).toBe('away')
  release()
  await expect(page.getByText('Here is the answer.').first()).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.__vm.gaze.target), { timeout: 15_000 }).toBe('viewer')
})

// Phase 5: lip sync
test('without real timings the mouth moves gently, and rests when the sentence ends', async ({ page }) => {
  await ask(page, nd([{ t: 'say', text: 'This is a fairly long sentence so the mouth has time to move around a bit.', facialExpression: 'default', animation: 'idle' }, { t: 'done' }]))
  // the test browser has no speech voice, so timing is a pure estimate
  await expect.poll(() => page.evaluate(() => window.__vm.mouthClass())).toBe('guessed')
  let peak = 0
  for (let i = 0; i < 12; i++) {
    const w = await page.evaluate(() => Object.values(window.__vm.lips()).reduce((a, b) => a + b, 0))
    peak = Math.max(peak, w)
    await page.waitForTimeout(150)
  }
  expect(peak).toBeGreaterThan(0.02)
  expect(peak).toBeLessThanOrEqual(0.38 + 1e-6) // the "guessed" cap
  await expect.poll(() => page.evaluate(() => window.__vm.mouthClass()), { timeout: 20_000 }).toBeNull()
  await expect.poll(() => page.evaluate(() => Object.values(window.__vm.lips()).reduce((a, b) => a + b, 0)), { timeout: 5000 }).toBeLessThan(0.02)
})
