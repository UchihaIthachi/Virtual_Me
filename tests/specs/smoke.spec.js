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
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page).toHaveTitle(/Harshana/)
  await expect(page.locator('canvas').first()).toBeVisible()
  const box = page.getByRole('textbox').first()
  await expect(box).toBeVisible()
  expect(errors, errors.join('\n')).toEqual([])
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
