// Draws the covers, spines and pages of the books on the shelf (lib/books.js) on canvases.
// Seven kinds of book: each has its own paper, type and way of setting a page.
import { BRANDS } from './brands.js'

const SERIF = 'Georgia, "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif'
const SANS = '"Work Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const HEAD = 'Poppins, "Work Sans", system-ui, sans-serif'
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace'
const HAND = '"Bradley Hand", "Segoe Print", "Chalkboard SE", "Comic Neue", "Comic Sans MS", cursive'

const KINDS = {
  memoir: { paper: '#f8f3e8', ink: '#1d1812', soft: '#7b6f5f', mark: '#8a3b1f', title: SERIF, text: SERIF, tw: 700 },
  ledger: { paper: '#f4f6ee', ink: '#15241d', soft: '#5d7267', mark: '#0f6b4f', title: SERIF, text: SANS, tw: 700 },
  field: { paper: '#fffaf0', ink: '#241a12', soft: '#80705f', mark: '#c9431c', title: HEAD, text: SANS, tw: 700 },
  blueprint: { paper: '#154a94', ink: '#f0f7ff', soft: '#a9cbf5', mark: '#ffe08a', title: MONO, text: MONO, tw: 700 },
  guide: { paper: '#ffffff', ink: '#1d1a12', soft: '#7a705a', mark: '#b98500', title: HEAD, text: SANS, tw: 700 },
  notebook: { paper: '#fdfdfb', ink: '#26345e', soft: '#7680a0', mark: '#c2314a', title: HAND, text: HAND, tw: 700 },
  manga: { paper: '#ffffff', ink: '#0a0a0a', soft: '#4b4b4b', mark: '#d1121f', title: HEAD, text: SANS, tw: 700 },
}
const make = (w, h) => {
  const c = document.createElement('canvas')
  c.width = Math.round(w)
  c.height = Math.round(h)
  return [c, c.getContext('2d')]
}
const box = (c, x, y, w, h, r) => {
  c.beginPath()
  c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h)
}
const wrap = (c, text, max) => {
  const out = []
  let cur = ''
  for (const word of String(text).split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word
    if (cur && c.measureText(next).width > max) {
      out.push(cur)
      cur = word
    } else cur = next
  }
  return cur ? [...out, cur] : out
}
const logo = (c, name, x, y, size, colour) => {
  const b = BRANDS[name]
  if (!b || typeof Path2D === 'undefined') return
  c.save()
  c.translate(x, y)
  c.scale(size / 24, size / 24)
  c.fillStyle = colour || b.hex
  c.fill(new Path2D(b.path))
  c.restore()
}

/** the paper itself: rules, grids and margins of each kind of book */
function paper(c, w, h, kind, k, left) {
  c.fillStyle = k.paper
  c.fillRect(0, 0, w, h)
  const u = w / 100
  c.lineWidth = Math.max(1, u * 0.14)
  if (kind === 'ledger') {
    c.strokeStyle = 'rgba(15,107,79,.13)'
    for (let y = 16 * u; y < h - 8 * u; y += 6 * u) line(c, 0, y, w, y)
    c.strokeStyle = 'rgba(190,60,50,.28)'
    const x = left ? w - 7 * u : 7 * u
    line(c, x, 0, x, h)
  } else if (kind === 'blueprint') {
    c.strokeStyle = 'rgba(255,255,255,.08)'
    for (let x = 0; x < w; x += 4 * u) line(c, x, 0, x, h)
    for (let y = 0; y < h; y += 4 * u) line(c, 0, y, w, y)
    c.strokeStyle = 'rgba(255,255,255,.55)'
    c.strokeRect(4 * u, 4 * u, w - 8 * u, h - 8 * u)
  } else if (kind === 'notebook') {
    c.strokeStyle = 'rgba(70,110,200,.22)'
    for (let y = 18 * u; y < h - 5 * u; y += 6.4 * u) line(c, 0, y, w, y)
    c.strokeStyle = 'rgba(220,60,80,.45)'
    line(c, 13 * u, 0, 13 * u, h)
  } else if (kind === 'field') {
    c.fillStyle = 'rgba(201,67,28,.10)'
    c.fillRect(0, 0, w, 5 * u)
  } else if (kind === 'guide') {
    c.fillStyle = '#f2b705'
    c.fillRect(left ? 0 : w - 5 * u, 0, 5 * u, h)
  } else if (kind === 'manga') {
    // halftone dots, larger toward a corner, and a heavy frame
    c.fillStyle = 'rgba(0,0,0,.16)'
    for (let y = 0; y < h; y += 3.4 * u)
      for (let x = 0; x < w; x += 3.4 * u) {
        const d = (left ? x : w - x) / w + (h - y) / h
        const r = Math.max(0, 0.62 - d) * 2.6 * u
        if (r > 0.1) {
          c.beginPath()
          c.arc(x, y, r, 0, 7)
          c.fill()
        }
      }
    c.lineWidth = u * 0.9
    c.strokeStyle = '#0a0a0a'
    c.strokeRect(4.5 * u, 4.5 * u, w - 9 * u, h - 9 * u)
  }
  // the paper falls into the middle of the book
  const g = c.createLinearGradient(left ? w : 0, 0, left ? w - 12 * u : 12 * u, 0)
  g.addColorStop(0, 'rgba(0,0,0,.26)')
  g.addColorStop(0.35, 'rgba(0,0,0,.08)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = g
  c.fillRect(left ? w - 12 * u : 0, 0, 12 * u, h)
}
const line = (c, a, b, x, y) => {
  c.beginPath()
  c.moveTo(a, b)
  c.lineTo(x, y)
  c.stroke()
}

/** Set one page at a type scale. Returns where the text ended; draws only when `on`. */
function set(c, w, h, side, kind, k, left, s, on) {
  const u = w / 100
  const x = (kind === 'notebook' ? 17 : kind === 'manga' || kind === 'blueprint' ? 11 : left ? 10 : 11) * u
  const max = w - x - (kind === 'notebook' ? 7 : kind === 'guide' && !left ? 13 : 11) * u
  let y = (kind === 'manga' || kind === 'blueprint' ? 13 : 13.5) * u
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  const say = (text, size, weight, family, colour, gap = 1.36, width = max, at = x) => {
    c.font = `${weight} ${size * u * s}px ${family}`
    c.fillStyle = colour
    for (const ln of wrap(c, text, width)) {
      y += size * u * s * gap
      if (on) c.fillText(ln, at, y)
    }
  }
  if (side.kicker) {
    say(side.kicker, 3.5, 700, k.text === MONO ? MONO : kind === 'notebook' ? HAND : SANS, k.mark)
    y += 0.8 * u
  }
  if (side.title) say(side.title, side.flow ? 6.2 : side.metric ? 6.4 : 7.6, k.tw, k.title, k.ink, 1.14)
  if (side.sub) {
    y += 0.7 * u
    say(side.sub, 3.7, 500, kind === 'memoir' ? SERIF : k.text, k.soft)
  }
  if (side.title) {
    y += 3 * u * s
    if (on) {
      c.fillStyle = k.mark
      c.fillRect(x, y, (kind === 'manga' ? 30 : 13) * u, (kind === 'manga' ? 1.2 : 0.55) * u)
    }
    y += 1.6 * u * s
  }
  if (side.metric) {
    y += 1.5 * u * s
    say(side.metric, 15, 700, k.title, k.mark, 1.05)
    say(side.metricLabel, 3.9, 600, k.text, k.soft)
    y += 2 * u * s
  }
  if (side.body) {
    y += 1.2 * u * s
    say(side.body, 4.5, 400, k.text, k.ink, 1.46)
    y += 2 * u * s
  }
  if (side.list) {
    side.list.forEach((item, i) => {
      y += 1.7 * u * s
      const size = 4.4
      const top = y
      if (on) {
        c.fillStyle = k.mark
        const cy = top + size * u * s * 1.02
        if (kind === 'field' || kind === 'blueprint') {
          c.font = `700 ${size * u * s}px ${k.text}`
          c.fillText(String(i + 1), x, top + size * u * s * 1.4)
        } else if (kind === 'manga') c.fillRect(x, cy - 0.9 * u, 2 * u, 2 * u)
        else {
          c.beginPath()
          c.arc(x + 1 * u, cy, 0.85 * u * s, 0, 7)
          c.fill()
        }
      }
      say(item, size, kind === 'manga' ? 600 : 400, k.text, k.ink, 1.4, max - 5.5 * u, x + 5.5 * u)
    })
    y += 2 * u * s
  }
  if (side.flow) {
    // what happened before, and what happens now: two columns of steps
    const col = (max - 5 * u) / 2
    const start = y + 1.5 * u
    let end = start
    ;[
      ['Before', side.flow.before, '#b3261e', '#fde9e6'],
      ['After', side.flow.after, '#1b6e3c', '#e4f5e9'],
    ].forEach(([name, steps, dark, light], i) => {
      const cx = x + i * (col + 5 * u)
      y = start
      say(name, 4, 700, HEAD, dark, 1.3, col, cx)
      y += 1.2 * u
      steps.forEach((step, n) => {
        c.font = `500 ${3.7 * u * s}px ${SANS}`
        const lines = wrap(c, step, col - 4 * u)
        const tall = lines.length * 3.7 * u * s * 1.32 + 3.4 * u
        if (on) {
          c.fillStyle = light
          box(c, cx, y, col, tall, 1.4 * u)
          c.fill()
          if (n === steps.length - 1) {
            c.strokeStyle = dark
            c.lineWidth = 0.4 * u
            c.stroke()
          }
          c.fillStyle = '#241a12'
          lines.forEach((ln, q) => c.fillText(ln, cx + 2 * u, y + 1.3 * u + (q + 1) * 3.7 * u * s * 1.25))
        }
        y += tall
        if (n < steps.length - 1) {
          if (on) {
            c.fillStyle = dark
            c.beginPath()
            c.moveTo(cx + col / 2 - 1.3 * u, y + 0.7 * u)
            c.lineTo(cx + col / 2 + 1.3 * u, y + 0.7 * u)
            c.lineTo(cx + col / 2, y + 2.4 * u)
            c.fill()
          }
          y += 3.2 * u
        }
      })
      end = Math.max(end, y)
    })
    y = end + 2 * u
  }
  if (side.logos?.length) {
    y += 2 * u * s
    const size = 9 * u * s
    if (on)
      side.logos.forEach((name, i) => {
        const bx = x + i * (size + 3 * u)
        c.fillStyle = kind === 'blueprint' ? 'rgba(255,255,255,.12)' : '#1b2230'
        box(c, bx, y, size, size, 2 * u)
        c.fill()
        logo(c, name, bx + size * 0.2, y + size * 0.2, size * 0.6)
      })
    y += size + 1.5 * u
  }
  if (side.note) {
    y += 1.5 * u * s
    c.font = `italic 500 ${4.1 * u * s}px ${kind === 'memoir' ? SERIF : k.text}`
    const top = y
    const was = y
    say(side.note, 4.1, 'italic 500', kind === 'memoir' ? SERIF : k.text, k.mark, 1.4, max - 4 * u, x + 4 * u)
    if (on) {
      c.fillStyle = k.mark
      c.fillRect(x, top + 1 * u, 0.7 * u, y - was)
    }
    y += 1 * u
  }
  return y
}

/** One page of a book, as a canvas. `left`: it is the left-hand page; `folio`: its number. */
export function paintPage(book, side, left, folio, tall = 1400) {
  const h = tall
  const w = (tall * book.size[0]) / book.size[1]
  const [canvas, c] = make(w, h)
  const k = KINDS[book.kind]
  paper(c, w, h, book.kind, k, left)
  if (!side) return canvas
  const floor = h - (w / 100) * 13
  // smaller type only when the page would not fit; larger when there is room to spare
  let s = 1.3
  while (s > 0.6 && set(c, w, h, side, book.kind, k, left, s, false) > floor) s -= 0.04
  set(c, w, h, side, book.kind, k, left, s, true)
  const u = w / 100
  c.font = `500 ${3 * u}px ${k.text}`
  c.fillStyle = k.soft
  c.textAlign = left ? 'left' : 'right'
  c.fillText(String(folio), left ? 11 * u : w - 11 * u, h - 6.8 * u)
  return canvas
}

const shine = (c, w, h) => {
  const g = c.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, 'rgba(255,255,255,.16)')
  g.addColorStop(0.45, 'rgba(255,255,255,0)')
  g.addColorStop(1, 'rgba(0,0,0,.22)')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
}
/** the picture on each kind of cover */
function art(c, w, h, book) {
  const u = w / 100
  c.strokeStyle = c.fillStyle = book.ink
  c.lineWidth = u * 0.7
  const cx = w / 2
  if (book.kind === 'memoir') {
    c.strokeRect(6 * u, 6 * u, w - 12 * u, h - 12 * u)
    c.beginPath()
    c.arc(cx, h * 0.33, 15 * u, 0, 7)
    c.stroke()
    c.font = `700 ${13 * u}px ${SERIF}`
    c.textAlign = 'center'
    c.fillText('HF', cx, h * 0.33 + 4.6 * u)
  } else if (book.kind === 'ledger') {
    c.globalAlpha = 0.9
    c.fillRect(0, h * 0.1, w, 0.7 * u)
    c.fillRect(0, h * 0.9, w, 0.7 * u)
    // four steps up, one for each job
    ;[0, 1, 2, 3].forEach((i) => c.fillRect(22 * u + i * 15 * u, h * 0.46 - (i + 1) * 7.5 * u, 11 * u, (i + 1) * 7.5 * u))
    c.globalAlpha = 1
  } else if (book.kind === 'field') {
    // branches that join: how a change gets in
    c.lineWidth = 2.6 * u
    line(c, 34 * u, h * 0.12, 34 * u, h * 0.5)
    c.beginPath()
    c.moveTo(34 * u, h * 0.18)
    c.bezierCurveTo(34 * u, h * 0.28, 66 * u, h * 0.2, 66 * u, h * 0.3)
    c.bezierCurveTo(66 * u, h * 0.4, 34 * u, h * 0.34, 34 * u, h * 0.44)
    c.stroke()
    ;[[34, 0.13], [66, 0.3], [34, 0.47]].forEach(([x, y]) => {
      c.beginPath()
      c.arc(x * u, y * h, 5 * u, 0, 7)
      c.fillStyle = book.cover
      c.fill()
      c.stroke()
    })
  } else if (book.kind === 'blueprint') {
    c.globalAlpha = 0.22
    c.lineWidth = u * 0.25
    for (let x = 0; x < w; x += 5 * u) line(c, x, 0, x, h)
    for (let y = 0; y < h; y += 5 * u) line(c, 0, y, w, y)
    c.globalAlpha = 1
    c.lineWidth = u * 0.7
    // a cube, drawn with its hidden edges
    const [x, y, a] = [38 * u, h * 0.24, 22 * u]
    c.strokeRect(x, y, a, a)
    c.strokeRect(x + 9 * u, y - 8 * u, a, a)
    ;[[0, 0], [a, 0], [0, a], [a, a]].forEach(([p, q]) => line(c, x + p, y + q, x + p + 9 * u, y + q - 8 * u))
  } else if (book.kind === 'guide') {
    const names = ['Java', 'Go', 'Kafka', 'React', 'PostgreSQL', 'Kubernetes']
    names.forEach((n, i) => logo(c, n, (17 + (i % 3) * 25) * u, h * 0.13 + Math.floor(i / 3) * 24 * u, 16 * u, book.ink))
  } else if (book.kind === 'notebook') {
    c.fillStyle = '#d9dde5'
    for (let y = 7 * u; y < h - 5 * u; y += 7 * u) c.fillRect(1.5 * u, y, 7 * u, 2.2 * u) // the wire
    c.fillStyle = '#fff'
    box(c, 20 * u, h * 0.16, 66 * u, 40 * u, 2 * u)
    c.fill()
  } else {
    // manga: speed lines from the middle
    c.fillStyle = '#fff'
    c.fillRect(0, 0, w, h * 0.56)
    c.fillStyle = '#111'
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2 + ((i * 7) % 5) * 0.01
      const t = 0.004 + ((i * 13) % 5) * 0.005
      c.beginPath()
      c.moveTo(cx + Math.cos(a) * 19 * u, h * 0.28 + Math.sin(a) * 19 * u)
      c.lineTo(cx + Math.cos(a - t) * 120 * u, h * 0.28 + Math.sin(a - t) * 120 * u)
      c.lineTo(cx + Math.cos(a + t) * 120 * u, h * 0.28 + Math.sin(a + t) * 120 * u)
      c.fill()
    }
    c.fillStyle = '#d1121f'
    c.fillRect(0, h * 0.56, w, 1.6 * u)
    c.fillStyle = '#111'
    c.fillRect(0, h * 0.56 + 1.6 * u, w, h * 0.44)
  }
}
/** The front cover (or, plain, the back). */
export function paintCover(book, back = false, tall = 900) {
  const h = tall
  const w = (tall * book.size[0]) / book.size[1]
  const [canvas, c] = make(w, h)
  const u = w / 100
  c.fillStyle = book.cover
  c.fillRect(0, 0, w, h)
  if (!back) {
    art(c, w, h, book)
    const k = KINDS[book.kind]
    const note = book.kind === 'notebook'
    c.textAlign = 'center'
    c.fillStyle = note ? '#26345e' : book.ink
    let size = 12.5
    c.font = `700 ${size * u}px ${k.title}`
    let lines = wrap(c, book.title, (note ? 58 : 84) * u)
    while (lines.length > (note ? 2 : 3) || lines.some((l) => c.measureText(l).width > (note ? 60 : 88) * u)) {
      size -= 0.8
      c.font = `700 ${size * u}px ${k.title}`
      lines = wrap(c, book.title, (note ? 58 : 84) * u)
    }
    const mid = note ? 53 * u : w / 2
    let y = note ? h * 0.16 + 20 * u - ((lines.length - 1) * size * u) / 2 : h * 0.66
    lines.forEach((l) => {
      c.fillText(l, mid, y)
      y += size * u * 1.12
    })
    c.fillStyle = book.ink
    c.font = `500 ${4.6 * u}px ${k.text}`
    if (note) y = h * 0.62
    wrap(c, book.line, 76 * u).forEach((l) => {
      c.fillText(l, note ? 53 * u : w / 2, y)
      y += 6 * u
    })
    c.font = `600 ${3.8 * u}px ${SANS}`
    c.fillText('Harshana Fernando', note ? 53 * u : w / 2, h - 9.5 * u)
  }
  shine(c, w, h)
  // the groove where the cover bends
  c.fillStyle = 'rgba(0,0,0,.22)'
  c.fillRect(back ? w - 5.5 * u : 4 * u, 0, 1.5 * u, h)
  return canvas
}
/** The spine: the name, read from top to bottom, and a small mark at the foot. */
export function paintSpine(book, tall = 640) {
  const h = tall
  const w = (tall * book.size[2]) / book.size[1]
  const [canvas, c] = make(w, h)
  c.fillStyle = book.kind === 'manga' ? '#d1121f' : book.cover
  c.fillRect(0, 0, w, h)
  c.fillStyle = book.ink
  if (book.kind === 'memoir' || book.kind === 'ledger') [0.07, 0.085, 0.84, 0.855].forEach((y) => c.fillRect(0, y * h, w, h * 0.005))
  else if (book.kind === 'field' || book.kind === 'guide') c.fillRect(0, h * 0.86, w, h * 0.02)
  else if (book.kind === 'notebook') {
    c.fillStyle = '#d9dde5'
    for (let y = 0.03; y < 0.98; y += 0.045) c.fillRect(w * 0.1, y * h, w * 0.8, h * 0.014)
  }
  c.save()
  c.translate(w / 2, h * 0.46)
  c.rotate(Math.PI / 2)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  let size = Math.min(w * 0.5, h * 0.1)
  c.font = `700 ${size}px ${KINDS[book.kind].title}`
  while (c.measureText(book.name).width > h * 0.66) c.font = `700 ${--size}px ${KINDS[book.kind].title}`
  if (book.kind === 'notebook') {
    const tw = c.measureText(book.name).width + size
    c.fillStyle = book.cover
    c.fillRect(-tw / 2, -w / 2, tw, w)
  }
  c.fillStyle = book.ink
  c.fillText(book.name, 0, size * 0.05)
  c.restore()
  c.textAlign = 'center'
  c.font = `700 ${Math.min(w * 0.34, h * 0.05)}px ${SERIF}`
  c.fillStyle = book.ink
  if (book.kind !== 'notebook') c.fillText('HF', w / 2, h * 0.95)
  const g = c.createLinearGradient(0, 0, w, 0) // a spine is slightly round
  g.addColorStop(0, 'rgba(0,0,0,.35)')
  g.addColorStop(0.35, 'rgba(255,255,255,.14)')
  g.addColorStop(1, 'rgba(0,0,0,.35)')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  return canvas
}
