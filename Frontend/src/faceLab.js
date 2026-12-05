// Stage 4 face lab: loads a LAM head (Gaussian splats, own WebGL canvas) and
// drives it every frame from the same voice + emotion code as the 3D avatar.
// Measures what the Stage 4 gate asks: load time, download size, FPS, memory.

import { VISEME_TO_ARKIT, createArkitFace } from './lib/arkitFace'
import { facialExpressions } from './lib/expressions'
import { currentViseme, isSpeaking, speak, stopSpeaking, unlockSpeech } from './lib/voice'

const $ = (id) => document.getElementById(id)
const face = createArkitFace()
let frame = face.update(0, {})
let renderer = null
let mouthTest = null
const stats = { loadMs: null, bytes: null, fps: 0, minFps: Infinity, frames: 0 }

// drive the face on our own clock; the renderer pulls the latest frame
let last = performance.now()
let fpsWindow = []
function tick(now) {
  const dt = (now - last) / 1000
  last = now
  // mouth test: step through every viseme without audio (also for headless checks)
  const test = mouthTest ? (now - mouthTest.start) / 1000 : 0
  if (mouthTest && test > mouthTest.dur) mouthTest = null
  const viseme = mouthTest ? mouthTest.order[Math.floor(test / mouthTest.step) % mouthTest.order.length] : currentViseme()
  frame = face.update(dt, { speaking: !!mouthTest || isSpeaking(), viseme })
  window.__faceViseme = viseme
  if (renderer) {
    fpsWindow.push(now)
    while (fpsWindow.length && now - fpsWindow[0] > 1000) fpsWindow.shift()
    stats.fps = fpsWindow.length
    stats.frames += 1
    if (stats.frames > 120) stats.minFps = Math.min(stats.minFps, stats.fps) // ignore warm-up
  }
  if (!$('bs').hidden) $('bs').textContent = Object.entries(frame).filter(([, v]) => v > 0.02).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('\n')
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)

setInterval(() => {
  const mem = performance.memory ? `${Math.round(performance.memory.usedJSHeapSize / 1e6)} MB JS heap` : 'n/a (Chrome only)'
  window.__faceLab = { ...stats, minFps: stats.minFps === Infinity ? null : stats.minFps }
  $('stats').textContent = renderer
    ? `head: ${(stats.bytes / 1e6).toFixed(1)} MB, loaded in ${stats.loadMs} ms\nfps: ${stats.fps} (min ${stats.minFps === Infinity ? '…' : stats.minFps})\nmemory: ${mem}\nspeaking: ${isSpeaking()}  viseme: ${currentViseme() || '-'}`
    : $('stats').textContent
}, 500)

// Any LAM head: the renderer wants one folder with these files. LAM's online demo
// exports a ZIP without animation.glb (the body clips: hello / idle / listen /
// speak, the same rig for every LAM head), so we borrow the sample's.
const NEEDED = ['skin.glb', 'offset.ply', 'vertex_order.json', 'animation.glb']
const OPTIONAL = ['iris_occlusion.json']
const SAMPLE = '/face-lab-assets/p2-1.zip'

const localHeads = new Map()
let localCount = 0
const realFetch = window.fetch.bind(window)
window.fetch = (input, init) => {
  const href = typeof input === 'string' ? input : input?.url
  const hit = href && localHeads.get(new URL(href, location.href).pathname)
  return hit ? Promise.resolve(new Response(hit)) : realFetch(input, init)
}

async function prepareHead(file) {
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(file)
  const pick = (zipFile, name) =>
    Object.values(zipFile.files).find((f) => !f.dir && !f.name.includes('__MACOSX') && f.name.split('/').pop() === name)
  const out = new JSZip()
  const dir = out.folder('head')
  const borrowed = []
  for (const name of [...NEEDED, ...OPTIONAL]) {
    let f = pick(zip, name)
    if (!f && name === 'animation.glb') {
      const sample = await fetch(SAMPLE)
      if (!sample.ok) throw new Error('this ZIP has no animation.glb; run `npm run face-lab:sample` so the sample one can be borrowed')
      f = pick(await JSZip.loadAsync(await sample.arrayBuffer()), name)
      borrowed.push(name)
    }
    if (!f) {
      if (OPTIONAL.includes(name)) continue
      throw new Error(`this ZIP has no ${name}: is it a LAM head export?`)
    }
    dir.file(name, await f.async('uint8array'))
  }
  const blob = await out.generateAsync({ type: 'blob' })
  // the renderer only takes a normal path ending in name.zip and loads it with fetch(),
  // so serve the picked file from a made-up local path (never leaves the browser)
  const url = `/face-lab-local/${++localCount}/head.zip`
  localHeads.clear()
  localHeads.set(url, blob)
  return { url, bytes: file.size, borrowed }
}

let picked = null // { url, bytes, borrowed, name } from the file picker

async function load() {
  const url = picked ? picked.url : $('asset').value
  $('stats').textContent = 'loading…'
  renderer?.dispose?.()
  $('head').replaceChildren()
  const t0 = performance.now()
  try {
    if (picked) stats.bytes = picked.bytes
    else {
      const head = await fetch(url, { method: 'HEAD' })
      stats.bytes = Number(head.headers.get('content-length')) || null
    }
    const R = (await import('@myned-ai/gsplat-flame-avatar-renderer')).GaussianSplatRenderer
    const make = R.create ? R.create.bind(R) : R.getInstance.bind(R)
    renderer = await make($('head'), url, {
      backgroundColor: '0x111827',
      getChatState: () => (isSpeaking() ? 'Responding' : 'Idle'),
      getExpressionData: () => frame,
    })
    stats.loadMs = Math.round(performance.now() - t0)
    stats.frames = 0
    stats.minFps = Infinity
  } catch (e) {
    console.error(e)
    $('stats').textContent = `failed: ${e.message || e}`
  }
}

$('load').onclick = () => {
  picked = null
  load()
}
async function usePicked(file) {
  if (!file) return
  $('stats').textContent = `reading ${file.name}…`
  try {
    picked = { ...(await prepareHead(file)), name: file.name }
    $('picked').textContent = `${file.name}${picked.borrowed.length ? ' (body clips borrowed from the sample)' : ''}`
    await load()
  } catch (e) {
    console.error(e)
    picked = null
    $('stats').textContent = `failed: ${e.message || e}`
  }
}
$('file').onchange = (e) => usePicked(e.target.files[0])
$('head').addEventListener('dragover', (e) => e.preventDefault())
$('head').addEventListener('drop', (e) => {
  e.preventDefault()
  usePicked(e.dataTransfer.files[0])
})
$('speak').onclick = () => {
  unlockSpeech()
  speak($('text').value)
}
$('stop').onclick = () => {
  stopSpeaking()
  mouthTest = null
}
// hold each mouth shape 0.6 s: aa, E, I, O, U, PP, FF, …
$('mouth').onclick = () => {
  const order = Object.keys(VISEME_TO_ARKIT).filter((v) => v !== 'viseme_sil')
  const step = Number(new URLSearchParams(location.search).get('mouthstep')) || 0.6
  mouthTest = { start: performance.now(), step, order, dur: order.length * step }
}
$('mirror').onchange = (e) => ($('bs').hidden = !e.target.checked)
for (const name of Object.keys(facialExpressions)) {
  const b = document.createElement('button')
  b.textContent = name
  b.onclick = () => {
    face.set(name)
    for (const x of $('moods').children) x.classList.toggle('on', x === b)
  }
  $('moods').appendChild(b)
}
if (new URLSearchParams(location.search).has('autoload')) load()
