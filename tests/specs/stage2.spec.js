import { expect, test } from '@playwright/test'

const ndjson = (lines) => lines.map((l) => JSON.stringify(l)).join('\n') + '\n'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/track', (r) => r.fulfill({ status: 204, body: '' }))
  await page.addInitScript(() => sessionStorage.setItem('vm.intro', '1'))
})

const withPanel = (show, provenance = 'portfolio_fact') =>
  ndjson([
    { t: 'say', text: 'Here is how an order moves through the gateway.', facialExpression: 'confident', animation: 'idle', gesture: 'lean', show, provenance, sources: ['role-cal'] },
    { t: 'say', text: 'Every step is checked before it reaches the exchange.', facialExpression: 'proud', animation: 'idle', provenance, sources: ['role-cal'] },
    { t: 'done', agent: true },
  ])

test('an agent panel appears with its sentence, labelled with where it came from', async ({ page }) => {
  await page.route('**/api/ask', (r) =>
    r.fulfill({ status: 200, headers: { 'content-type': 'application/x-ndjson' }, body: withPanel({ schemaVersion: 1, type: 'steps', title: 'Order path', items: ['Client sends a FIX order', 'Risk checks', 'Exchange'] }) })
  )
  await page.goto('/')
  const box = page.getByRole('textbox').first()
  await box.fill('How does the gateway work?')
  await box.press('Enter')
  const panel = page.getByRole('region', { name: /Order path/ })
  await expect(panel).toBeVisible()
  await expect(panel.getByText('From his portfolio')).toBeVisible()
  await expect(panel.getByText('Risk checks')).toBeVisible()
  await panel.getByRole('button', { name: /close panel/i }).click()
  await expect(panel).toHaveCount(0)
})

test('diagram, timeline and stat panels render; a new question clears the panel', async ({ page }) => {
  let n = 0
  const shows = [
    { schemaVersion: 1, type: 'diagram', title: 'How it connects', nodes: ['Client', 'Gateway', 'Exchange'], edges: [{ from: 'Client', to: 'Gateway', label: 'FIX' }, { from: 'Gateway', to: 'Exchange', label: '' }] },
    { schemaVersion: 1, type: 'timeline', title: 'Career', items: [{ when: '2024', what: 'Intern at ISA' }, { when: '2026', what: 'CAL' }] },
    { schemaVersion: 1, type: 'stat', title: 'Peak load', value: '25/s', label: 'PNRs per second' },
  ]
  await page.route('**/api/ask', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'application/x-ndjson' }, body: withPanel(shows[n++ % 3]) }))
  await page.goto('/')
  const box = page.getByRole('textbox').first()
  for (const [q, name, inside] of [
    ['How does it connect?', /How it connects/, 'Gateway'],
    ['His career?', /Career/, 'Intern at ISA'],
    ['Peak load?', /Peak load/, '25/s'],
  ]) {
    await box.fill(q)
    await box.press('Enter')
    const panel = page.getByRole('region', { name })
    await expect(panel).toBeVisible()
    await expect(panel.getByText(inside)).toBeVisible()
  }
  await box.fill('hi')
  await box.press('Enter')
  await expect(page.getByRole('region', { name: /Peak load/ })).toHaveCount(0)
})

test('a panel sent on its own (server-built timeline) is shown', async ({ page }) => {
  await page.route('**/api/ask', (r) =>
    r.fulfill({
      status: 200,
      headers: { 'content-type': 'application/x-ndjson' },
      body: ndjson([
        { t: 'say', text: "Here is Harshana's career timeline.", facialExpression: 'smile', animation: 'idle', provenance: 'explanation' },
        { t: 'show', show: { schemaVersion: 1, type: 'timeline', title: 'Career timeline', items: [{ when: 'Dec 2024 – May 2026', what: 'ISA: Software Engineer (Internship)' }, { when: 'Sep 2026 – Present', what: 'CAL: Software Engineer' }] }, provenance: 'portfolio_fact' },
        { t: 'done', agent: true },
      ]),
    })
  )
  await page.goto('/')
  const box = page.getByRole('textbox').first()
  await box.fill('Show me his career timeline')
  await box.press('Enter')
  const panel = page.getByRole('region', { name: /Career timeline/ })
  await expect(panel).toBeVisible()
  await expect(panel.getByText('Sep 2026 – Present')).toBeVisible()
})

test("a panel keeps its own provenance even when the sentence is small talk", async ({ page }) => {
  await page.route('**/api/ask', (r) =>
    r.fulfill({
      status: 200,
      headers: { 'content-type': 'application/x-ndjson' },
      body: ndjson([
        { t: 'say', text: "Here's a quick timeline of his roles.", facialExpression: 'smile', animation: 'idle', provenance: 'explanation', show: { schemaVersion: 1, type: 'timeline', title: 'Career timeline', provenance: 'portfolio_fact', items: [{ when: '2024', what: 'ISA' }, { when: '2026', what: 'CAL' }] } },
        { t: 'done', agent: true },
      ]),
    })
  )
  await page.goto('/')
  const box = page.getByRole('textbox').first()
  await box.fill('timeline please')
  await box.press('Enter')
  const panel = page.getByRole('region', { name: /Career timeline/ })
  await expect(panel.getByText('From his portfolio')).toBeVisible()
})
