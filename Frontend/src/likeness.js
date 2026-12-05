// Avatar plan Phase 7: compare avatar models with photos of the person, from the
// same three angles, under the same light and lens, and rate them (also blind).
// Loads any GLB (the current RPM model, a MetaPerson or MPFB2 export…). Pure
// three.js, no app code: a candidate does not need the app's bone or mesh names.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const VIEWS = [
  { id: 'front', label: 'Front', yaw: 0 },
  { id: 'three-quarter', label: 'Three-quarter', yaw: 35 },
  { id: 'side', label: 'Side', yaw: 90 },
]
const FEATURES = ['Face outline', 'Eye shape and spacing', 'Nose', 'Mouth', 'Hairline', 'Skin tone', 'Proportions', 'Overall']
const W = 600
const H = 800
const FOV = 25
const KEY = 'vm.likeness.v1'

const $ = (id) => document.getElementById(id)
const store = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { ratings: {}, blind: [] }
  } catch {
    return { ratings: {}, blind: [] }
  }
})()
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(store))
  } catch {
    /* private window: results live only in this tab */
  }
}

// ---- one offscreen renderer, neutral studio ----
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(W, H)
renderer.setPixelRatio(1)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
const scene = new THREE.Scene()
scene.background = new THREE.Color('#5b6270') // mid grey: shows skin tone honestly
scene.add(new THREE.HemisphereLight('#f8fafc', '#334155', 0.9))
const key = new THREE.DirectionalLight('#fff4e6', 2.2)
key.position.set(1.5, 2.5, 3)
scene.add(key)
const fill = new THREE.DirectionalLight('#e0ecff', 0.7)
fill.position.set(-2.5, 1.5, 2)
scene.add(fill)
const camera = new THREE.PerspectiveCamera(FOV, W / H, 0.01, 50)

const loader = new GLTFLoader()
const draco = new DRACOLoader()
draco.setDecoderPath('/draco/')
loader.setDRACOLoader(draco)
loader.setMeshoptDecoder(MeshoptDecoder)

const models = { A: null, B: null } // { name, root, head: Box3 }
const photos = []
let blind = false
let order = {} // view id → ['A','B'] or ['B','A'] in blind mode

// the head: a bone named like "Head", else the top 13% of the model
function headBox(root) {
  root.updateWorldMatrix(true, true)
  const all = new THREE.Box3().setFromObject(root)
  let head = null
  root.traverse((o) => {
    if (!head && o.isBone && /^(mixamorig:?)?head$/i.test(o.name)) head = o
  })
  const size = all.getSize(new THREE.Vector3())
  if (head) {
    const c = head.getWorldPosition(new THREE.Vector3())
    const h = size.y * 0.13
    return new THREE.Box3(new THREE.Vector3(c.x - h * 0.55, c.y - h * 0.25, c.z - h * 0.6), new THREE.Vector3(c.x + h * 0.55, c.y + h * 0.95, c.z + h * 0.6))
  }
  return new THREE.Box3(new THREE.Vector3(all.min.x, all.max.y - size.y * 0.13, all.min.z), all.max.clone())
}

async function load(slot, url, name) {
  const gltf = await loader.loadAsync(url)
  const root = gltf.scene
  // face the camera (+z), standing on the floor
  root.traverse((o) => {
    if (o.isMesh) {
      o.frustumCulled = false
      if (o.morphTargetInfluences) o.morphTargetInfluences.fill(0) // neutral face
    }
  })
  models[slot] = { name, root, head: headBox(root) }
  draw()
}

function render(slot, view) {
  const m = models[slot]
  if (!m) return null
  scene.add(m.root)
  const box = m.head
  const c = box.getCenter(new THREE.Vector3())
  const size = box.getSize(new THREE.Vector3())
  // head plus a little shoulder fills about 70% of the picture height
  const dist = (size.y * 1.45) / (2 * Math.tan((FOV * Math.PI) / 360))
  const a = (view.yaw * Math.PI) / 180
  camera.position.set(c.x + Math.sin(a) * dist, c.y, c.z + Math.cos(a) * dist)
  camera.lookAt(c.x, c.y - size.y * 0.08, c.z)
  renderer.render(scene, camera)
  scene.remove(m.root)
  return renderer.domElement.toDataURL('image/jpeg', 0.9)
}

function cell(tag, src, empty) {
  const d = document.createElement('div')
  d.className = 'cell'
  if (src) {
    const img = document.createElement('img')
    img.src = src
    d.appendChild(img)
  } else {
    const e = document.createElement('div')
    e.className = 'empty'
    e.textContent = empty
    d.appendChild(e)
  }
  const t = document.createElement('span')
  t.className = 'tag'
  t.textContent = tag
  d.appendChild(t)
  return d
}

function rater(viewId, slot) {
  const box = document.createElement('div')
  box.className = 'rate'
  for (const f of FEATURES) {
    const k = `${models[slot].name}|${viewId}|${f}`
    const label = document.createElement('span')
    label.textContent = f
    const s = document.createElement('span')
    s.className = 's'
    for (let v = 1; v <= 5; v++) {
      const b = document.createElement('button')
      b.textContent = v
      if (store.ratings[k] === v) b.classList.add('on')
      b.onclick = () => {
        store.ratings[k] = v
        save()
        for (const x of s.children) x.classList.toggle('on', x === b)
      }
      s.appendChild(b)
    }
    box.append(label, s)
  }
  return box
}

function draw() {
  const root = $('views')
  root.replaceChildren()
  const overlay = $('overlay').value / 100
  VIEWS.forEach((view, i) => {
    const sec = document.createElement('section')
    const h = document.createElement('h2')
    h.textContent = view.label
    sec.appendChild(h)
    const row = document.createElement('div')
    row.className = 'view'
    const photo = photos[i]
    row.appendChild(cell('Photo', photo, 'No photo for this angle'))
    const slots = blind && models.A && models.B ? (order[view.id] ||= Math.random() < 0.5 ? ['A', 'B'] : ['B', 'A']) : ['A', 'B'].filter((s) => models[s])
    slots.forEach((slot, j) => {
      const src = render(slot, view)
      const c = cell(blind ? (j === 0 ? 'Left' : 'Right') : models[slot].name, src, '')
      if (photo && overlay > 0) {
        const o = document.createElement('img')
        o.src = photo
        o.style.opacity = overlay
        c.insertBefore(o, c.querySelector('.tag'))
      }
      if (blind) {
        c.style.cursor = 'pointer'
        c.title = 'This one looks more like the photo'
        c.onclick = () => {
          store.blind.push({ view: view.id, picked: models[slot].name, other: models[slots[1 - j]].name, at: new Date().toISOString() })
          save()
          order[view.id] = null // reshuffle for the next round
          draw()
        }
      }
      row.appendChild(c)
    })
    sec.appendChild(row)
    if (!blind) for (const slot of slots) {
      const wrap = document.createElement('div')
      const t = document.createElement('div')
      t.className = 'note'
      t.textContent = `How close is ${models[slot].name} (${view.label.toLowerCase()})?`
      wrap.append(t, rater(view.id, slot))
      sec.appendChild(wrap)
    }
    root.appendChild(sec)
  })
}

function summary() {
  const by = {}
  for (const [k, v] of Object.entries(store.ratings)) {
    const [model, , feature] = k.split('|')
    ;((by[model] ||= {})[feature] ||= []).push(v)
  }
  const avg = (a) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2)
  const ratings = Object.fromEntries(Object.entries(by).map(([m, f]) => [m, Object.fromEntries(Object.entries(f).map(([k, a]) => [k, avg(a)]))]))
  const wins = {}
  for (const r of store.blind) wins[r.picked] = (wins[r.picked] || 0) + 1
  return { ratings, blind: { rounds: store.blind.length, wins }, raw: store }
}

function pick(slot) {
  $(`file${slot}`).click()
}
for (const slot of ['A', 'B']) {
  $(`pick${slot}`).onclick = () => pick(slot)
  $(`file${slot}`).onchange = async (e) => {
    const f = e.target.files[0]
    if (!f) return
    $(`pick${slot}`).textContent = f.name
    await load(slot, URL.createObjectURL(f), f.name)
  }
}
$('photos').onchange = (e) => {
  photos.length = 0
  for (const f of [...e.target.files].slice(0, 3)) photos.push(URL.createObjectURL(f))
  draw()
}
$('overlay').oninput = draw
$('blind').onclick = () => {
  blind = !blind
  order = {}
  $('blind').textContent = `Blind A/B: ${blind ? 'on' : 'off'}`
  $('blind').classList.toggle('on', blind)
  draw()
}
$('export').onclick = async () => {
  const text = JSON.stringify(summary(), null, 2)
  $('out').hidden = false
  $('out').textContent = text
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    /* clipboard blocked: the text is shown below */
  }
}

window.__likeness = { models, summary, render: (slot, i) => render(slot, VIEWS[i]) }
load('A', '/models/me.glb', 'me.glb (current)')
