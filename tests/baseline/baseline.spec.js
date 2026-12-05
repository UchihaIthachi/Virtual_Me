// Records what the avatar does today, so later changes can be compared honestly.
// For every action: a strip of frames (full-body view, and face view for emotions)
// plus numbers read from the skeleton: hips travel, fastest head turn, frame rate.
// Idle: blink and breathing rate over 60 s. Also a report on the 67 face shapes.
//
// Runs in the test browser (software WebGL, no GPU): frame rates here say nothing
// about real devices; shapes, timings and poses do.
import { expect, test } from '@playwright/test'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const LABEL = process.env.LABEL || 'before'
const OUT = fileURLToPath(new URL(`../../docs/avatar/baseline/${LABEL}/`, import.meta.url))
const MODELS = fileURLToPath(new URL('../../Frontend/public/models/', import.meta.url))
mkdirSync(OUT, { recursive: true })

const nd = (l) => l.map((x) => JSON.stringify(x)).join('\n') + '\n'
const say = (text, facialExpression, animation, gesture, extra = {}) => nd([{ t: 'say', text, facialExpression, animation, ...(gesture ? { gesture } : {}), ...extra }, { t: 'done' }])

// what each producer sends today for typical moments (copied from ask.mjs mood() and its error paths)
const SERVER = [
  { id: 'server-greeting', q: 'baseline greeting', body: say('Hi! Ask me about his work.', 'smile', 'idle', 'wave') },
  { id: 'server-achievement', q: 'baseline achievement', body: say('Twelve of his pull requests are merged.', 'proud', 'happy', 'nod') },
  { id: 'server-hobby', q: 'baseline hobby', body: say('He enjoys hiking and photography.', 'laugh', 'happy', 'laugh') },
  { id: 'server-technical', q: 'baseline technical', body: say('The gateway routes FIX orders with low latency.', 'confident', 'idle', 'lean') },
  { id: 'server-why', q: 'baseline why', body: say('Because every order is journaled first.', 'thinking', 'idle', 'think') },
  { id: 'server-dont-know', q: 'baseline unknown', body: say("Sorry, I don't know that one.", 'embarrassed', 'idle', 'shrug') },
  { id: 'server-error-offline', q: 'baseline offline', body: say('Sorry, my brain is offline for a moment.', 'sad', 'loser') },
]
const BUTTONS = ['Wave', 'Nod', 'No', 'Think', 'Shrug', 'Laugh', 'Bow', 'Wink', 'Jump', 'Look', 'Sad', 'Proud', 'Dance', 'Kiss']
const FACE_TOO = new Set(['Laugh', 'Sad', 'Proud', 'Think', 'Shrug', 'server-achievement', 'server-hobby', 'server-error-offline', 'server-dont-know'])

const FRAMES = 8
const GAP = 450 // ms between frames: 8 frames cover 3.6 s

async function open(page, view) {
  await page.route('**/api/track', (r) => r.fulfill({ status: 204, body: '' }))
  await page.route('**/api/ask', async (r) => {
    const q = JSON.parse(r.request().postData() || '{}').message
    const hit = SERVER.find((s) => s.q === q)
    await r.fulfill({ status: 200, headers: { 'content-type': 'application/x-ndjson' }, body: hit ? hit.body : say('Okay.', 'default', 'idle') })
  })
  await page.addInitScript(() => {
    sessionStorage.setItem('vm.intro', '1')
    // same "random" choices on every run
    let s = 20261205
    Math.random = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  })
  await page.goto('/?debug')
  await page.waitForFunction(() => window.__vm?.nodes?.Hips, null, { timeout: 60_000 })
  await page.getByRole('tab', { name: view }).first().click()
  await page.mouse.move(640, 300) // park the cursor: the head follows it
  await page.waitForTimeout(2500)
  // sampler: one row per rendered frame
  await page.evaluate(() => {
    const n = window.__vm.nodes
    const S = (window.__probe = { rows: [], on: false })
    const tick = (t) => {
      if (S.on) {
        const h = n.Head.quaternion
        const head = n.Wolf3D_Head
        S.rows.push([t, n.Hips.position.x, n.Hips.position.y, n.Hips.position.z, h.x, h.y, h.z, h.w, head.morphTargetInfluences[head.morphTargetDictionary.eyeBlinkLeft], n.Spine.rotation.x, n.RightArm.quaternion.w, n.LeftArm.quaternion.w])
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

const probe = (page, on) =>
  page.evaluate((v) => {
    if (v) window.__probe.rows = []
    window.__probe.on = v
    return v ? null : window.__probe.rows
  }, on)

function measure(rows) {
  if (rows.length < 3) return { frames: rows.length }
  const secs = (rows.at(-1)[0] - rows[0][0]) / 1000
  const [, x0, y0, z0] = rows[0]
  let travel = 0
  let fastest = 0
  const speeds = []
  for (let i = 1; i < rows.length; i++) {
    const [t, x, y, z, qx, qy, qz, qw] = rows[i]
    const p = rows[i - 1]
    travel = Math.max(travel, Math.hypot(x - x0, y - y0, z - z0))
    const dot = Math.min(1, Math.abs(qx * p[4] + qy * p[5] + qz * p[6] + qw * p[7]))
    const deg = (2 * Math.acos(dot) * 180) / Math.PI
    const dt = (t - p[0]) / 1000
    if (dt > 0) speeds.push(deg / dt)
  }
  speeds.sort((a, b) => a - b)
  fastest = speeds.at(-1)
  const median = speeds[Math.floor(speeds.length / 2)]
  return {
    seconds: +secs.toFixed(2),
    testBrowserFps: +(rows.length / secs).toFixed(1),
    // model units are metres; the avatar node may be scaled, so read this as "relative to the skeleton"
    hipsTravelCm: +(travel * 100).toFixed(1),
    headFastestDegPerSec: +fastest.toFixed(0),
    headMedianDegPerSec: +median.toFixed(1),
  }
}

async function strip(page, file, shots, caption) {
  const html = `<body style="margin:0;background:#0b0d12;color:#cbd5e1;font:13px system-ui"><div style="padding:6px 10px">${caption}</div><div style="display:flex">${shots
    .map((b, i) => `<div style="position:relative"><img src="data:image/jpeg;base64,${b}" style="height:300px;display:block"><span style="position:absolute;left:4px;top:2px;font-size:11px">${((i * GAP) / 1000).toFixed(1)} s</span></div>`)
    .join('')}</div></body>`
  const p = await page.context().newPage()
  await p.setViewportSize({ width: 240 * FRAMES + 20, height: 340 })
  await p.setContent(html)
  await p.screenshot({ path: `${OUT}${file}`, type: 'jpeg', quality: 80, fullPage: true })
  await p.close()
}

// the middle of the picture, where the avatar stands
const CLIP = { full: { x: 400, y: 60, width: 480, height: 600 }, face: { x: 400, y: 40, width: 480, height: 600 } }

async function capture(page, id, view, trigger) {
  await probe(page, true)
  await trigger()
  const shots = []
  for (let i = 0; i < FRAMES; i++) {
    shots.push((await page.screenshot({ type: 'jpeg', quality: 70, clip: CLIP[view] })).toString('base64'))
    await page.waitForTimeout(Math.max(0, GAP - 120))
  }
  const rows = await probe(page, false)
  await strip(page, `${id}-${view}.jpg`, shots, `${id} · ${view} view · ${LABEL}`)
  await page.waitForTimeout(2500) // settle back to idle before the next one
  return measure(rows)
}

const results = { actions: {}, idle: null, shapes: null }

test('record every action', async ({ page, browserName }, info) => {
  for (const view of ['Full', 'Face']) {
    const v = view.toLowerCase()
    await open(page, view)
    const rail = page.getByLabel('Actions and emotions').last()
    for (const label of BUTTONS) {
      if (v === 'face' && !FACE_TOO.has(label)) continue
      const m = await capture(page, `button-${label.toLowerCase()}`, v, () => rail.locator(`button[title="${label}"]`).click())
      results.actions[`button-${label.toLowerCase()}/${v}`] = m
    }
    const box = page.getByRole('textbox').first()
    for (const s of SERVER) {
      if (v === 'face' && !FACE_TOO.has(s.id)) continue
      const m = await capture(page, s.id, v, async () => {
        await box.fill(s.q)
        await box.press('Enter')
      })
      results.actions[`${s.id}/${v}`] = m
    }
  }

  // idle, 60 s, full view: blink and breathing rate, how far the hips wander
  await open(page, 'Full')
  await probe(page, true)
  await page.waitForTimeout(60_000)
  const rows = await probe(page, false)
  let blinks = 0
  let breaths = 0
  const mean = rows.reduce((a, r) => a + r[9], 0) / rows.length
  for (let i = 1; i < rows.length; i++) {
    if (rows[i - 1][8] < 0.5 && rows[i][8] >= 0.5) blinks++
    if (rows[i - 1][9] < mean && rows[i][9] >= mean) breaths++
  }
  const secs = (rows.at(-1)[0] - rows[0][0]) / 1000
  results.idle = { ...measure(rows), blinksPerMin: +((blinks * 60) / secs).toFixed(1), spineCyclesPerMin: +((breaths * 60) / secs).toFixed(1), note: 'spine cycles include the idle clip own sway plus breathing' }

  // face shapes: which mesh has which shape
  results.shapes = await page.evaluate(() => {
    const n = window.__vm.nodes
    const meshes = ['Wolf3D_Head', 'Wolf3D_Teeth', 'EyeLeft', 'EyeRight']
    const names = [...new Set(meshes.flatMap((m) => Object.keys(n[m].morphTargetDictionary)))]
    return { count: names.length, missing: names.flatMap((k) => meshes.filter((m) => n[m].morphTargetDictionary[k] === undefined).map((m) => `${k} not on ${m}`)), names }
  })

  const sha = (f) => createHash('sha256').update(readFileSync(MODELS + f)).digest('hex')
  const git = (c) => {
    try {
      return execSync(c, { cwd: MODELS }).toString().trim()
    } catch {
      return 'unknown'
    }
  }
  const env = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('webgl')
    const e = c?.getExtension('WEBGL_debug_renderer_info')
    return { userAgent: navigator.userAgent, gpu: e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown', pixelRatio: devicePixelRatio, screen: `${innerWidth}x${innerHeight}` }
  })
  writeFileSync(
    `${OUT}manifest.json`,
    JSON.stringify(
      {
        label: LABEL,
        recorded: new Date().toISOString(),
        commit: git('git rev-parse --short HEAD'),
        uncommittedChanges: git('git status --porcelain') !== '',
        browser: `${browserName} ${info.project.name}`,
        ...env,
        cache: 'cold (fresh browser profile)',
        voice: 'none (test browser has no speech voices; captions only)',
        randomSeed: 20261205,
        frames: `${FRAMES} frames, ${GAP} ms apart, first frame right after the trigger`,
        assets: { 'me.glb': sha('me.glb'), 'animations.glb': sha('animations.glb') },
      },
      null,
      2
    )
  )
  writeFileSync(`${OUT}measurements.json`, JSON.stringify(results, null, 2))
  expect(Object.keys(results.actions).length).toBeGreaterThan(20)
})

// One still per face shape at 100%, in a grid, to spot broken or missing shapes.
test('face shape contact sheet', async ({ page }) => {
  await open(page, 'Face')
  const names = await page.evaluate(() => Object.keys(window.__vm.nodes.Wolf3D_Head.morphTargetDictionary))
  const shots = []
  for (const name of names) {
    await page.evaluate((k) => {
      const n = window.__vm.nodes
      window.__held?.()
      const undo = []
      for (const m of ['Wolf3D_Head', 'Wolf3D_Teeth', 'EyeLeft', 'EyeRight']) {
        const arr = n[m].morphTargetInfluences
        const dict = n[m].morphTargetDictionary
        // hold every shape at 0 and this one at 1, whatever the app writes
        for (const [key, i] of Object.entries(dict)) {
          Object.defineProperty(arr, i, { configurable: true, get: () => (key === k ? 1 : 0), set() {} })
          undo.push(() => {
            delete arr[i]
            arr[i] = 0
          })
        }
      }
      window.__held = () => undo.forEach((f) => f())
    }, name)
    await page.waitForTimeout(350)
    shots.push([name, (await page.screenshot({ type: 'jpeg', quality: 60, clip: { x: 420, y: 60, width: 440, height: 400 } })).toString('base64')])
  }
  const html = `<body style="margin:0;background:#0b0d12;color:#cbd5e1;font:11px system-ui"><div style="padding:6px">Face shapes at 100% · ${LABEL}</div><div style="display:grid;grid-template-columns:repeat(10,140px)">${shots
    .map(([n, b]) => `<div><img src="data:image/jpeg;base64,${b}" style="width:140px;display:block"><div style="padding:1px 3px 5px;overflow:hidden">${n}</div></div>`)
    .join('')}</div></body>`
  const p = await page.context().newPage()
  await p.setViewportSize({ width: 1400, height: 800 })
  await p.setContent(html)
  await p.screenshot({ path: `${OUT}face-shapes.jpg`, type: 'jpeg', quality: 80, fullPage: true })
  await p.close()
  expect(shots.length).toBeGreaterThan(60)
})
