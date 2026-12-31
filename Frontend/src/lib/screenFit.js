// The room's computer is ordinary page content laid exactly over a monitor in the
// 3D picture, so it looks and behaves as if it runs on that monitor. This is the
// arithmetic for it: how large the monitor should appear, how far the camera must
// stand for that, and the CSS transform that puts a flat box on the monitor while
// the camera is still moving. No three.js or React, so it can be unit-tested.
import { S, SCREENS } from './roomSpace.js'

/** the glass of each monitor, in model units (the pictures in Bedroom.jsx use the same sizes) */
export const GLASS = { centre: { w: 2.3, h: 1.3, out: 0 }, portrait: { w: 0.8, h: 1.45, out: 0.045 }, wall: { w: 2.3, h: 1.0, out: 0.045 } }

/** On an upright phone a wide monitor would be a thin strip, so the tall one is used for all three. */
export const screenFor = (which, vw, vh) => (which && vw / vh < 0.8 ? 'portrait' : which)

/**
 * The size of the monitor on the page (whole pixels) and the camera's distance from it (world units).
 * Room is left for the bezel, and above and below for the way back.
 */
export function fit(screen, vw, vh, fov) {
  const g = GLASS[screen]
  const maxW = vw * (vw < 640 ? 0.93 : 0.9)
  const maxH = vh - 2 * Math.max(46, vh * 0.085)
  const scale = Math.min(maxW / g.w, maxH / g.h)
  const w = Math.round(g.w * scale)
  const h = Math.round(g.h * scale)
  const perUnit = h / (g.h * S) // pixels per world unit at the monitor
  // the camera looks at the middle of the monitor; its glass is a little in front of that
  return { w, h, distance: vh / (2 * Math.tan((fov * Math.PI) / 360)) / perUnit + g.out * S }
}

/** the four corners of a monitor's glass in model units: top left, top right, bottom right, bottom left */
export function corners(screen) {
  const { w, h, out } = GLASS[screen]
  const [x, y, z] = SCREENS[screen]
  // the monitors face +x, and seen from there +z is on the left
  return [
    [x + out, y + h / 2, z + w / 2],
    [x + out, y + h / 2, z - w / 2],
    [x + out, y - h / 2, z - w / 2],
    [x + out, y - h / 2, z + w / 2],
  ]
}

/**
 * CSS transform that lays a w × h box (transform-origin 0 0) on four page points. When the points
 * already are that box to within a pixel or so, it is only moved by whole pixels: text stays sharp.
 */
export function lay(w, h, p) {
  const flat = [[0, 0], [w, 0], [w, h], [0, h]]
  const ox = Math.round(p.reduce((n, q, i) => n + q[0] - flat[i][0], 0) / 4)
  const oy = Math.round(p.reduce((n, q, i) => n + q[1] - flat[i][1], 0) / 4)
  if (p.every((q, i) => Math.abs(q[0] - flat[i][0] - ox) < 1.6 && Math.abs(q[1] - flat[i][1] - oy) < 1.6)) return `translate(${ox}px, ${oy}px)`
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p
  const dx1 = x1 - x2
  const dx2 = x3 - x2
  const sx = x0 - x1 + x2 - x3
  const dy1 = y1 - y2
  const dy2 = y3 - y2
  const sy = y0 - y1 + y2 - y3
  const det = dx1 * dy2 - dx2 * dy1
  if (Math.abs(det) < 1e-6) return null // seen from its edge
  const g = (sx * dy2 - dx2 * sy) / det
  const k = (dx1 * sy - sx * dy1) / det
  const m = [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1]
  return `matrix3d(${m.map((v) => +v.toFixed(9)).join(',')})`
}

/** The page element that is laid on the monitor (components/Desk.jsx sets it, Bedroom.jsx moves it). */
export const surface = { el: null, tall: false } // tall: the camera is close to the tall monitor, so what stands in front of it is hidden
