// Downloads LAM_WebRender's sample head for the Stage 4 face lab.
// It is CC-BY-NC sample data: kept out of git (face-lab-assets/ is ignored) and never deployed.
//   npm run face-lab:sample && npm run face-lab
import { mkdir, writeFile } from 'node:fs/promises'

const SAMPLE = 'https://raw.githubusercontent.com/aigc3d/LAM_WebRender/12174e944957fc6445f235c5e0ff7e3e16ba209a/asset/arkit/p2-1.zip'
const res = await fetch(SAMPLE)
if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`)
const buf = Buffer.from(await res.arrayBuffer())
await mkdir(new URL('../face-lab-assets/', import.meta.url), { recursive: true })
await writeFile(new URL('../face-lab-assets/p2-1.zip', import.meta.url), buf)
console.log(`saved face-lab-assets/p2-1.zip (${(buf.length / 1e6).toFixed(1)} MB). Now: npm run face-lab`)
