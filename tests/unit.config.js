// Unit specs only (pure JavaScript in Frontend/src/lib): no build, no browser page.
// Run: npx playwright test --config unit.config.js
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './specs',
  testMatch: /unit-.*\.spec\.js/,
  timeout: 30_000,
  reporter: [['list']],
})
