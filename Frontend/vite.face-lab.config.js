// Stage 4 face lab only: `npm run face-lab`, then open /face-lab.html.
// The LAM renderer needs three >= ~0.160; the site stays on 0.153 (R3F 8 / drei 9),
// so this config points `three` at a second, newer copy (three-lab) for this page.
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const three = fileURLToPath(new URL('./node_modules/three-lab', import.meta.url))

export default defineConfig({
  resolve: { alias: [{ find: /^three(\/.*)?$/, replacement: `${three}$1` }] },
  optimizeDeps: { entries: ['face-lab.html'] },
  server: { open: '/face-lab.html' },
})
