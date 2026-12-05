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
