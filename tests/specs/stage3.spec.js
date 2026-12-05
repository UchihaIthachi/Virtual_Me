import { expect, test } from '@playwright/test'

const ndjson = (lines) => lines.map((l) => JSON.stringify(l)).join('\n') + '\n'
const panelReply = (title, items) =>
  ndjson([
    { t: 'say', text: `Here is ${title}.`, facialExpression: 'confident', animation: 'idle', provenance: 'portfolio_fact', show: { schemaVersion: 1, type: 'steps', title, items, provenance: 'portfolio_fact' } },
    { t: 'done', agent: true },
  ])

test.beforeEach(async ({ page }) => {
  await page.route('**/api/track', (r) => r.fulfill({ status: 204, body: '' }))
  await page.addInitScript(() => sessionStorage.setItem('vm.intro', '1'))
})

test('history tray keeps earlier panels; full screen shrinks the avatar to a bubble', async ({ page }) => {
  let n = 0
  await page.route('**/api/ask', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'application/x-ndjson' }, body: n++ === 0 ? panelReply('Order path', ['Client', 'Gateway', 'Exchange']) : panelReply('Testing approach', ['Simulator', 'Certification', 'CI']) }))
  await page.goto('/')
  const box = page.getByRole('textbox').first()
  await box.fill('How does an order flow?')
  await box.press('Enter')
  await expect(page.getByRole('region', { name: /Order path/ })).toBeVisible()
  await box.fill('How does he test it?')
  await box.press('Enter')
  const stage = page.getByRole('region', { name: /Testing approach/ })
  await expect(stage).toBeVisible()
  // the first panel is in the tray and comes back on click
  await stage.getByRole('button', { name: 'Order path' }).click()
  await expect(page.getByRole('region', { name: /Order path/ })).toBeVisible()
  // full screen: avatar becomes a bubble, and back
  await page.getByRole('button', { name: 'Full screen' }).click()
  await expect(page.getByTestId('avatar-stage')).toHaveClass(/rounded-full/)
  await page.getByRole('button', { name: 'Exit full screen' }).click()
  await expect(page.getByTestId('avatar-stage')).not.toHaveClass(/rounded-full/)
})

test('modes: Explain shows explain questions; Learn is marked as coming soon', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('tab', { name: /Explain/ }).click()
  await expect(page.getByRole('button', { name: /How does an order flow through his trading gateway/ })).toBeVisible()
  await expect(page.getByRole('tab', { name: /Learn/ })).toBeDisabled()
})

test('Lab: outage scenario runs to the end with the exchange down on the way', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('tab', { name: /Lab/ }).click()
  const lab = page.getByRole('region', { name: /FIX order lifecycle simulation/ })
  await expect(lab).toBeVisible()
  await lab.getByLabel('Narrate').uncheck() // timer mode, no speech
  await lab.getByRole('radio', { name: 'Exchange outage' }).click()
  await lab.getByRole('button', { name: 'Play' }).click()
  await expect(lab.getByText('Not responding')).toBeVisible({ timeout: 20_000 })
  await expect(lab.getByText(/ResendRequest/)).toBeVisible({ timeout: 30_000 })
  await expect(lab.getByText('Filled 500/500')).toBeVisible({ timeout: 30_000 })
  await expect(lab.getByRole('button', { name: 'Replay' })).toBeVisible()
})

test('Lab: an outage can be injected while the order is on its way', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('tab', { name: /Lab/ }).click()
  const lab = page.getByRole('region', { name: /FIX order lifecycle simulation/ })
  await lab.getByLabel('Narrate').uncheck()
  await lab.getByRole('button', { name: 'Step' }).click()
  await lab.getByRole('button', { name: 'Inject outage now' }).click()
  for (let i = 0; i < 6; i++) await lab.getByRole('button', { name: 'Step' }).click()
  await expect(lab.getByText(/TestRequest/)).toBeVisible()
})

test('diagram panels are drawn by Mermaid; chart panels by ECharts (both loaded only when needed)', async ({ page }) => {
  let n = 0
  const replies = [
    ndjson([
      { t: 'say', text: 'Here is the order path.', facialExpression: 'confident', animation: 'idle', provenance: 'portfolio_fact', show: { schemaVersion: 1, type: 'diagram', title: 'Order path', provenance: 'portfolio_fact', nodes: ['Client', 'Gateway', 'Exchange'], edges: [{ from: 'Client', to: 'Gateway', label: 'FIX' }, { from: 'Gateway', to: 'Exchange', label: '' }] } },
      { t: 'done' },
    ]),
    ndjson([
      { t: 'say', text: 'He contributes to CNCF and Apache projects.', facialExpression: 'proud', animation: 'idle', provenance: 'portfolio_fact' },
      { t: 'show', show: { schemaVersion: 1, type: 'chart', chart: 'bar', title: 'Open-source PRs by project', provenance: 'portfolio_fact', categories: ['KEDA', 'Jaeger'], series: [{ name: 'Merged', data: [2, 1] }, { name: 'In review', data: [1, 1] }], note: '3 merged, 2 in review' }, provenance: 'portfolio_fact' },
      { t: 'done' },
    ]),
  ]
  await page.route('**/api/ask', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'application/x-ndjson' }, body: replies[n++] }))
  await page.goto('/')
  const box = page.getByRole('textbox').first()
  await box.fill('How does an order flow?')
  await box.press('Enter')
  const diagram = page.getByRole('region', { name: /Order path/ })
  await expect(diagram.locator('svg').first()).toBeVisible({ timeout: 20_000 })
  await expect(diagram.getByText('Gateway').first()).toBeVisible()
  await box.fill('Tell me about his open source work')
  await box.press('Enter')
  const chart = page.getByRole('region', { name: /Open-source PRs by project/ })
  await expect(chart.getByRole('img', { name: /Open-source PRs by project/ })).toBeVisible({ timeout: 20_000 })
  await expect(chart.getByText('3 merged, 2 in review')).toBeVisible()
})

test('panel buttons: "Explain this" asks about what is on screen and keeps the panel; trading diagrams open the Lab', async ({ page }) => {
  const asked = []
  const diagram = ndjson([
    { t: 'say', text: 'Orders go over FIX to the gateway, then to the exchange.', facialExpression: 'confident', animation: 'idle', provenance: 'portfolio_fact', show: { schemaVersion: 1, type: 'diagram', title: 'Order path', provenance: 'portfolio_fact', nodes: ['Broker client', 'Trading gateway', 'Exchange'], edges: [{ from: 'Broker client', to: 'Trading gateway', label: 'FIX' }, { from: 'Trading gateway', to: 'Exchange' }] } },
    { t: 'done', agent: true },
  ])
  const plain = ndjson([{ t: 'say', text: 'The gateway checks each order first.', facialExpression: 'smile', animation: 'idle', provenance: 'explanation' }, { t: 'done', agent: true }])
  await page.route('**/api/ask', async (r) => {
    asked.push(JSON.parse(r.request().postData() || '{}').message)
    await r.fulfill({ status: 200, headers: { 'content-type': 'application/x-ndjson' }, body: asked.length === 1 ? diagram : plain })
  })
  await page.goto('/')
  const box = page.getByRole('textbox').first()
  await box.fill('How does an order flow?')
  await box.press('Enter')
  const stage = page.getByRole('region', { name: /Order path/ })
  await expect(stage).toBeVisible()
  await stage.getByRole('button', { name: 'Explain this' }).click()
  await expect.poll(() => asked.length).toBe(2)
  expect(asked[1]).toMatch(/^Explain this diagram/)
  expect(asked[1]).toContain('Broker client to Trading gateway (FIX)')
  await expect(page.getByText('The gateway checks each order first.').first()).toBeVisible()
  await expect(page.getByRole('region', { name: /Order path/ })).toBeVisible()
  await page.getByRole('button', { name: 'Simulate an exchange outage' }).click()
  await expect(page.getByRole('region', { name: 'FIX order lifecycle simulation' })).toBeVisible()
})
