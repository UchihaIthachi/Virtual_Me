import { expect, test } from '@playwright/test'

// No analytics from test runs, and no speech (the lips still move silently).
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('track.off', '1') // also off on localhost anyway
    } catch {
      /* ignore */
    }
  })
  await page.route('**/api/track', (r) => r.fulfill({ status: 204, body: '' }))
})

test('page loads without errors and the chat box is usable', async ({ page }) => {
  const errors = []
  const thirdParty = []
  page.on('pageerror', (e) => errors.push(e.message))
  // fonts and models come from this site: no Google Fonts or other CDN on page load
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !u.protocol.startsWith('data')) thirdParty.push(u.hostname)
  })
  await page.goto('/')
  await expect(page).toHaveTitle(/Harshana/)
  await expect(page.locator('canvas').first()).toBeVisible()
  const box = page.getByRole('textbox').first()
  await expect(box).toBeVisible()
  expect(errors, errors.join('\n')).toEqual([])
  expect(thirdParty, thirdParty.join(', ')).toEqual([])
  expect(await page.evaluate(() => document.fonts.check('600 16px Poppins'))).toBe(true)
})

test('a local answer is shown without calling the server', async ({ page }) => {
  let asked = false
  await page.route('**/api/ask', (r) => {
    asked = true
    return r.fulfill({ status: 500, body: '{}' })
  })
  await page.goto('/')
  const box = page.getByRole('textbox').first()
  await box.fill('hi')
  await box.press('Enter')
  await expect(page.getByText(/Hey there!/).first()).toBeVisible()
  expect(asked).toBe(false)
})

test('server failure gives a friendly reply, not a crash', async ({ page }) => {
  await page.route('**/api/ask', (r) => r.abort())
  await page.goto('/')
  const box = page.getByRole('textbox').first()
  await box.fill('What does he work on these days?')
  await box.press('Enter')
  await expect(page.getByText(/can't reach my brain/i).first()).toBeVisible()
})
