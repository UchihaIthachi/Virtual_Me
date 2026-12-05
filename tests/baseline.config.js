// Avatar baseline recorder (docs/AVATAR-PLAN.md, Phase 0). Not part of `npm test`.
//   cd tests && LABEL=before npm run baseline
// Writes frame strips, measurements and a manifest to docs/avatar/baseline/<LABEL>/.
import { defineConfig, devices } from '@playwright/test'
import base from './playwright.config.js'

// BASELINE_URL=http://127.0.0.1:4180 records a site that is already running (no build)
const url = process.env.BASELINE_URL

export default defineConfig({
  ...base,
  ...(url ? { webServer: undefined, use: { ...base.use, baseURL: url } } : {}),
  testDir: './baseline',
  timeout: 20 * 60_000,
  workers: 1,
  retries: 0,
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } }],
})
