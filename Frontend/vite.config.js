import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  // Only scan the real site. face-lab.html (Stage 4 experiment) needs a newer three
  // and has its own config (`npm run face-lab`); scanning it here crashes `npm run dev`.
  optimizeDeps: { entries: ['index.html'] },
  plugins: [react()],
})
