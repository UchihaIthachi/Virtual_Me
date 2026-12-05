import { expect, test } from '@playwright/test'

const ndjson = (lines) => lines.map((l) => JSON.stringify(l)).join('\n') + '\n'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/track', (r) => r.fulfill({ status: 204, body: '' }))
  await page.addInitScript(() => sessionStorage.setItem('vm.intro', '1')) // skip the welcome card
})

test('streamed answer: every sentence is shown, in order', async ({ page }) => {
  await page.route('**/api/ask', (r) =>
    r.fulfill({
      status: 200,
      headers: { 'content-type': 'application/x-ndjson' },
      body: ndjson([
        { t: 'sources', v: [] },
        { t: 'say', text: 'First sentence from the stream.', facialExpression: 'smile', animation: 'idle', gesture: 'nod' },
        { t: 'say', text: 'Second sentence arrives next.', facialExpression: 'smile', animation: 'idle' },
        { t: 'done' },
      ]),
    })
  )
  await page.goto('/')
  const box = page.getByRole('textbox').first()
  await box.fill('Tell me about his work')
  await box.press('Enter')
  await expect(page.getByText('First sentence from the stream.').first()).toBeVisible()
  await expect(page.getByText('Second sentence arrives next.').first()).toBeVisible({ timeout: 30_000 })
})

test('asking again interrupts: the old answer never finishes', async ({ page }) => {
  await page.route('**/api/ask', (r) =>
    r.fulfill({
      status: 200,
      headers: { 'content-type': 'application/x-ndjson' },
      body: ndjson([
        { t: 'say', text: 'This is a long first sentence that keeps the avatar talking for quite a few seconds so we can interrupt it.', facialExpression: 'smile', animation: 'idle' },
        { t: 'say', text: 'OLD SECOND SENTENCE', facialExpression: 'smile', animation: 'idle' },
        { t: 'done' },
      ]),
    })
  )
  await page.goto('/')
  const box = page.getByRole('textbox').first()
  await box.fill('Tell me something long')
  await box.press('Enter')
  await expect(page.getByText(/long first sentence/).first()).toBeVisible()
  await box.fill('hi')
  await box.press('Enter')
  await expect(page.getByText(/Hey there!/).first()).toBeVisible()
  await page.waitForTimeout(9000)
  await expect(page.getByText('OLD SECOND SENTENCE')).toHaveCount(0)
  // the transcript keeps only what was actually said
  await page.getByRole('button', { name: /^conversation$/i }).first().click()
  await expect(page.getByText(/long first sentence/).first()).toBeVisible()
  await expect(page.getByText(/OLD SECOND SENTENCE/)).toHaveCount(0)
})

test('old JSON server reply still works', async ({ page }) => {
  await page.route('**/api/ask', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ messages: [{ text: 'Plain JSON reply.', facialExpression: 'smile', animation: 'idle' }] }) })
  )
  await page.goto('/')
  const box = page.getByRole('textbox').first()
  await box.fill('Anything about Kafka?')
  await box.press('Enter')
  await expect(page.getByText('Plain JSON reply.').first()).toBeVisible()
})
