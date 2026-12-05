// Run: cd tests && npm install && npx playwright install chromium && npm test
// Builds Frontend/ and serves it with `vite preview`; /api/ask is not available
// there, so tests only use answers the browser makes on its own (lib/local.js).
import { defineConfig, devices } from '@playwright/test'

// not 4173: a `vite preview` you started by hand would be reused and test an old build
const PORT = 4179

export default defineConfig({
  testDir: './specs',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  // one retry: with 5 parallel browsers rendering 3D in software, a page can stall once;
  // Playwright reports such a test as "flaky" (not hidden), so real failures still show
  retries: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // software WebGL so the 3D scene renders on machines without a GPU (CI)
    launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // installs Frontend deps the first time (vite lives there), then builds and serves
    command: `(test -d ../Frontend/node_modules || npm --prefix ../Frontend ci --no-audit --no-fund) && npm --prefix ../Frontend run build && npm --prefix ../Frontend run preview -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: false, // always test a fresh build of the current code
  },
})
