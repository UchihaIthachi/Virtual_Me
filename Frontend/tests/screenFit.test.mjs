import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fit, GLASS, lay, screenFor } from '../src/lib/screenFit.js'

test('the monitor fits the page, with room to step back, and keeps its shape', () => {
  for (const [vw, vh] of [[1440, 860], [1920, 1080], [820, 1180], [844, 390], [390, 844], [360, 640]])
    for (const which of ['centre', 'portrait', 'wall']) {
      const screen = screenFor(which, vw, vh)
      const f = fit(screen, vw, vh, 40)
      assert.ok(f.w <= vw && f.h <= vh - 90, `${which} ${vw}x${vh}`)
      assert.ok(Math.abs(f.w / f.h - GLASS[screen].w / GLASS[screen].h) < 0.02)
      assert.ok(f.distance > 1)
    }
})
test('a phone held upright uses the tall monitor for every computer', () => {
  assert.equal(screenFor('centre', 390, 844), 'portrait')
  assert.equal(screenFor('wall', 1440, 860), 'wall')
  assert.equal(screenFor(null, 390, 844), null)
})
test('at rest the desktop is only moved by whole pixels; seen at an angle its corners meet the monitor', () => {
  assert.equal(lay(800, 450, [[100.3, 50.2], [900.4, 50.1], [900.2, 500.3], [100.1, 500.4]]), 'translate(100px, 50px)')
  const p = [[100, 50], [700, 90], [690, 400], [110, 480]]
  const m = lay(800, 450, p).slice(9, -1).split(',').map(Number)
  const put = (x, y) => {
    const w = m[3] * x + m[7] * y + m[15]
    return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w]
  }
  ;[[0, 0], [800, 0], [800, 450], [0, 450]].forEach((c, i) => put(...c).forEach((v, k) => assert.ok(Math.abs(v - p[i][k]) < 0.1)))
})
