// What the room's three monitors show while nobody is using them: the same desktop that
// opens when you click one (components/Desk.jsx): its wallpaper, icons, taskbar and the window
// each monitor starts with. Drawn on a canvas, so the picture on the glass and the real desktop
// that fades in over it are one and the same thing, not two.
import { PROJECTS } from './roomData.js'

const SANS = '"Work Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
// the apps in the order of the desktop's icons, with the colours of their tiles (DeskIcons.jsx)
const APPS = [
  ['Browser', '#38bdf8', '#0369a1'],
  ['Files', '#fcd34d', '#d97706'],
  ['Projects', '#60a5fa', '#1d4ed8'],
  ['Open source', '#4ade80', '#15803d'],
  ['Resume', '#fb7185', '#be123c'],
  ['Terminal', '#3b4252', '#0f131b'],
  ['Monitor', '#a78bfa', '#5b21b6'],
]
const box = (c, x, y, w, h, r) => {
  c.beginPath()
  c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h)
}
const tile = (c, i, x, y, s) => {
  const g = c.createLinearGradient(0, y, 0, y + s)
  g.addColorStop(0, APPS[i][1])
  g.addColorStop(1, APPS[i][2])
  c.fillStyle = g
  box(c, x, y, s, s, s * 0.23)
  c.fill()
  // a plain white mark stands for each app's drawing
  c.fillStyle = 'rgba(255,255,255,.92)'
  box(c, x + s * 0.28, y + s * 0.34, s * 0.44, s * 0.32, s * 0.06)
  c.fill()
}

function wallpaper(c, w, h, night) {
  const k = night
    ? { a: '#0b1030', b: '#2b2f6b', d: '#7a4b86', sun: '#f5f0d8', hills: ['#2b2a5c', '#1f2350', '#151a3e', '#0c1029'], sea: '#232a5e' }
    : { a: '#2f7fc1', b: '#8cc8ea', d: '#ffe2b8', sun: '#fff6d8', hills: ['#8fb8c9', '#5c97a8', '#2f7480', '#174f5c'], sea: '#6fb3cf' }
  const sky = c.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, k.a)
  sky.addColorStop(0.5, k.b)
  sky.addColorStop(0.78, k.d)
  c.fillStyle = sky
  c.fillRect(0, 0, w, h)
  // the same picture as the real wallpaper: 1600 x 900, cropped to fill from the bottom
  const s = Math.max(w / 1600, h / 900)
  c.save()
  c.translate((w - 1600 * s) / 2, h - 900 * s)
  c.scale(s, s)
  const glow = c.createRadialGradient(1140, 430, 0, 1140, 430, 290)
  glow.addColorStop(0, night ? 'rgba(245,240,216,.75)' : 'rgba(255,246,216,.75)')
  glow.addColorStop(1, 'rgba(255,246,216,0)')
  c.fillStyle = glow
  c.fillRect(850, 140, 580, 580)
  c.fillStyle = k.sun
  c.beginPath()
  c.arc(1140, 430, 58, 0, 7)
  c.fill()
  const fill = (colour, d) => {
    c.fillStyle = colour
    c.fill(new Path2D(d))
  }
  fill(k.hills[0], 'M0 610 170 520 330 580 520 450 700 570 880 500 1060 590 1240 510 1420 585 1600 520V900H0z')
  c.fillStyle = k.sea
  c.fillRect(0, 625, 1600, 275)
  fill(k.hills[1], 'M0 660c180-70 330-40 480 20s330 60 500 40 330 30 620 90V900H0z')
  fill(k.hills[2], 'M0 760c220-60 420-20 640 30s520 10 960-70V900H0z')
  fill(k.hills[3], 'M0 840c320-50 620-10 860 10s480-30 740-20V900H0z')
  c.restore()
}

/** a window that fills the desktop, with its title bar, and `body` drawn inside */
function windowOn(c, w, h, u, title, app, body) {
  const bar = 36 * u
  c.fillStyle = '#10141c'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#262d3a'
  c.fillRect(0, 0, w, bar)
  tile(c, app, 10 * u, 9 * u, 18 * u)
  c.fillStyle = '#ffffff'
  c.font = `500 ${12 * u}px ${SANS}`
  c.textBaseline = 'middle'
  c.fillText(title, 36 * u, bar / 2)
  c.strokeStyle = '#cbd5e1'
  c.lineWidth = Math.max(1, u)
  ;[0, 1, 2].forEach((i) => {
    const x = w - (22 + i * 44) * u
    if (i === 0) {
      c.beginPath()
      c.moveTo(x - 5 * u, bar / 2 - 5 * u)
      c.lineTo(x + 5 * u, bar / 2 + 5 * u)
      c.moveTo(x + 5 * u, bar / 2 - 5 * u)
      c.lineTo(x - 5 * u, bar / 2 + 5 * u)
      c.stroke()
    } else if (i === 1) c.strokeRect(x - 5 * u, bar / 2 - 5 * u, 10 * u, 10 * u)
    else {
      c.beginPath()
      c.moveTo(x - 5 * u, bar / 2)
      c.lineTo(x + 5 * u, bar / 2)
      c.stroke()
    }
  })
  c.save()
  c.translate(0, bar)
  body(c, w, h - bar, u)
  c.restore()
}
const files = (c, w, h, u) => {
  // folders along the top, as on a narrow screen
  c.fillStyle = 'rgba(255,255,255,.04)'
  c.fillRect(0, 0, w, 48 * u)
  c.font = `600 ${13 * u}px ${SANS}`
  let x = 8 * u
  ;['Projects', 'Open source', 'Resume', 'Links'].forEach((name, i) => {
    const wide = c.measureText(name).width + 20 * u
    if (i === 0) {
      c.fillStyle = 'rgba(255,255,255,.15)'
      box(c, x, 6 * u, wide, 36 * u, 6 * u)
      c.fill()
    }
    c.fillStyle = i === 0 ? '#ffffff' : '#cbd5e1'
    c.fillText(name, x + 10 * u, 24 * u)
    x += wide + 2 * u
  })
  c.font = `400 ${13 * u}px ${SANS}`
  PROJECTS.forEach((name, i) => {
    const y = (48 + 8 + i * 42) * u
    c.fillStyle = ['#F89820', '#6DB33F', '#00ADD8', '#5FA04E', '#ffffff', '#5B9BD5', '#61DAFB'][i % 7]
    c.beginPath()
    c.arc(22 * u, y + 21 * u, 7 * u, 0, 7)
    c.fill()
    c.fillStyle = '#f1f5f9'
    let text = name
    while (c.measureText(text).width > w - 112 * u && text.length > 4) text = `${text.slice(0, -2).trimEnd()}…`
    c.fillText(text, 44 * u, y + 21 * u)
    c.fillStyle = '#64748b'
    c.fillText('Project', w - 58 * u, y + 21 * u)
  })
}
const status = (c, w, h, u) => {
  c.fillStyle = '#0f172a'
  c.fillRect(0, 0, w, h)
  const names = ['Frames per second', 'Draw calls', 'Triangles', 'Quality']
  const gap = 8 * u
  const wide = (w - gap * 5) / 4
  names.forEach((name, i) => {
    const x = gap + i * (wide + gap)
    c.fillStyle = 'rgba(255,255,255,.05)'
    box(c, x, gap, wide, 84 * u, 8 * u)
    c.fill()
    c.fillStyle = '#94a3b8'
    c.font = `500 ${11 * u}px ${SANS}`
    c.fillText(name, x + 10 * u, gap + 18 * u)
    c.fillStyle = ['#4ade80', '#67e8f9', '#c4b5fd', '#fcd34d'][i]
    box(c, x + 10 * u, gap + 38 * u, wide * (0.35 + 0.12 * i), 22 * u, 4 * u)
    c.fill()
  })
  // a line that looks like a measurement over time
  c.strokeStyle = '#4ade80'
  c.lineWidth = 2 * u
  c.beginPath()
  for (let i = 0; i <= 60; i++) {
    const x = gap + (i / 60) * (w - gap * 2)
    const y = h * 0.72 + Math.sin(i * 0.5) * h * 0.06 + Math.sin(i * 1.7) * h * 0.03
    i ? c.lineTo(x, y) : c.moveTo(x, y)
  }
  c.stroke()
}
const projects = (c, w, h, u) => {
  const cols = 3
  const gap = 10 * u
  const wide = (w - gap * (cols + 1)) / cols
  c.font = `600 ${12 * u}px ${SANS}`
  PROJECTS.forEach((name, i) => {
    const x = gap + (i % cols) * (wide + gap)
    const y = gap + Math.floor(i / cols) * (92 * u + gap)
    c.fillStyle = 'rgba(255,255,255,.05)'
    box(c, x, y, wide, 92 * u, 8 * u)
    c.fill()
    c.fillStyle = '#ffffff'
    let text = name
    while (c.measureText(text).width > wide - 20 * u && text.length > 4) text = `${text.slice(0, -2).trimEnd()}…`
    c.fillText(text, x + 10 * u, y + 22 * u)
    ;['#F89820', '#00ADD8', '#61DAFB'].forEach((colour, n) => {
      c.fillStyle = colour
      box(c, x + (10 + n * 24) * u, y + 60 * u, 18 * u, 18 * u, 4 * u)
      c.fill()
    })
  })
}

/**
 * One monitor's picture. `px`: how many real pixels the desktop is wide when it is used on this
 * monitor (icons and the taskbar keep their real size, as they do there); `opened`: the window
 * this monitor shows, if any ('files', 'status' or 'projects').
 */
export function paintDesktop(c, w, h, { px, opened = null, night = false, now = new Date() }) {
  const u = w / px
  const bar = 48 * u
  const narrow = px < 620
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  wallpaper(c, w, h - bar, night)
  if (opened) {
    c.save()
    c.beginPath()
    c.rect(0, 0, w, h - bar)
    c.clip()
    windowOn(c, w, h - bar, u, { files: 'Files', status: 'Monitor', projects: 'Projects' }[opened], { files: 1, projects: 2, status: 6 }[opened], { files, status, projects }[opened])
    c.restore()
  } else {
    // the icons: one column, wrapping to the next, as the desktop lays them out
    const cell = 86 * u
    const rows = Math.max(1, Math.floor((h - bar - 10 * u) / cell))
    c.textAlign = 'center'
    c.font = `600 ${12 * u}px ${SANS}`
    APPS.forEach(([name], i) => {
      const x = 10 * u + Math.floor(i / rows) * 92 * u
      const y = 18 * u + (i % rows) * cell
      tile(c, i, x + 21 * u, y, 46 * u)
      c.fillStyle = 'rgba(0,0,0,.55)'
      c.fillText(name, x + 44 * u + u, y + 58 * u + u)
      c.fillStyle = '#ffffff'
      c.fillText(name, x + 44 * u, y + 58 * u)
    })
    if (px > 760) {
      // the clock on the wallpaper: the time in Colombo
      c.textAlign = 'right'
      c.fillStyle = night ? '#ffffff' : '#0b2a40'
      const zone = { timeZone: 'Asia/Colombo' }
      c.font = `600 ${60 * u}px ${SANS}`
      c.fillText(now.toLocaleTimeString('en-GB', { ...zone, hour: '2-digit', minute: '2-digit' }), w - 32 * u, 60 * u)
      c.font = `500 ${14 * u}px ${SANS}`
      c.fillText(`${now.toLocaleDateString('en-GB', { ...zone, weekday: 'long', day: 'numeric', month: 'long' })}, Colombo`, w - 32 * u, 104 * u)
    }
  }
  // the taskbar: start, the apps (a line under the open one), the clock
  c.textAlign = 'left'
  c.fillStyle = '#121823'
  c.fillRect(0, h - bar, w, bar)
  const shown = narrow ? (opened ? [{ files: 1, projects: 2, status: 6 }[opened]] : []) : APPS.map((_, i) => i)
  const each = 42 * u
  let x = narrow ? 5 * u : (w - (shown.length + 1) * each) / 2
  const mid = h - bar / 2
  c.fillStyle = '#ffffff'
  c.beginPath()
  c.arc(x + each / 2, mid, 13 * u, 0, 7)
  c.fill()
  c.fillStyle = '#0f172a'
  c.font = `800 ${11 * u}px ${SANS}`
  c.textAlign = 'center'
  c.fillText('HF', x + each / 2, mid + u * 0.5)
  x += each
  const on = opened ? { files: 1, projects: 2, status: 6 }[opened] : -1
  shown.forEach((i) => {
    if (i === on) {
      c.fillStyle = 'rgba(255,255,255,.15)'
      box(c, x + u, mid - 20 * u, each - 2 * u, 40 * u, 8 * u)
      c.fill()
      c.fillStyle = '#67e8f9'
      box(c, x + each / 2 - 10 * u, h - 4 * u, 20 * u, 3 * u, 2 * u)
      c.fill()
    }
    tile(c, i, x + each / 2 - 13 * u, mid - 13 * u, 26 * u)
    x += each
  })
  c.textAlign = 'right'
  c.fillStyle = '#ffffff'
  c.font = `500 ${11 * u}px ${SANS}`
  c.fillText(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), w - 10 * u, mid - 7 * u)
  c.fillStyle = '#cbd5e1'
  c.fillText(now.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }), w - 10 * u, mid + 8 * u)
}
