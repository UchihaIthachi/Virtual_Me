import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BOOKS, bookById, facing, PARTS, readAloud, sheetsOf } from '../src/lib/books.js'
import { BRANDS } from '../src/lib/brands.js'
import { createPlace } from '../src/lib/place.js'

test('every book opens on two facing pages all the way through, and every logo exists', () => {
  assert.equal(new Set(BOOKS.map((b) => b.id)).size, BOOKS.length)
  for (const b of BOOKS) {
    assert.equal(b.sides.length % 2, 0, b.id)
    for (let i = 1; i < sheetsOf(b); i++) facing(b, i).forEach((side) => assert.ok(readAloud(side).length > 10, `${b.id} ${i}`))
    for (const s of b.sides) for (const l of s.logos || []) assert.ok(BRANDS[l], l)
  }
  for (const p of PARTS) for (const l of p.logos) assert.ok(BRANDS[l], l)
})
test('a book is taken only from the open shelf, its pages stop at the covers, and one thing is used at a time', () => {
  const s = createPlace('room', { wait: () => 0, calm: () => true, save: false })
  s.shelf.pick('oss')
  assert.equal(s.state.book, null)
  s.shelf.open()
  s.shelf.pick('no-such-book')
  assert.equal(s.state.book, null)
  s.shelf.pick('oss')
  s.shelf.turn(99)
  assert.equal(s.state.leaf, sheetsOf(bookById('oss')) - 1)
  s.shelf.turn(-5)
  assert.equal(s.state.leaf, 1)
  s.desk.open('centre', 'https://harshanalf.netlify.app/open-source')
  assert.deepEqual([s.state.shelf, s.state.book, s.state.desk], [false, null, 'centre'])
  s.pc.open()
  assert.deepEqual([s.state.desk, s.state.deskUrl, s.state.pc], [null, null, true])
  s.pc.part('toaster')
  assert.equal(s.state.part, 'cpu')
  s.shelf.open()
  assert.equal(s.state.pc, false)
  s.go('studio')
  assert.equal(s.state.shelf, false)
})

test('the tour starts only in the room, stays within its stops, and ends when something is opened', async () => {
  const { TOUR } = await import('../src/lib/tour.js')
  const s = createPlace('studio', { wait: () => 0, calm: () => true, save: false })
  s.tour.start()
  assert.equal(s.state.tour, null)
  const r = createPlace('room', { wait: () => 0, calm: () => true, save: false })
  r.tour.go(2) // not started: nothing happens
  assert.equal(r.state.tour, null)
  r.tour.start()
  r.tour.go(99)
  assert.equal(r.state.tour, TOUR.length - 1)
  r.tour.go(-3)
  assert.equal(r.state.tour, 0)
  r.shelf.open()
  assert.deepEqual([r.state.tour, r.state.shelf], [null, true])
  r.tour.start()
  assert.deepEqual([r.state.tour, r.state.shelf], [0, false])
  r.go('studio')
  assert.equal(r.state.tour, null)
})
