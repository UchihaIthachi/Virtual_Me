// node --test tests/place.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlace, roomCommand, runRoomCommand, ACTIONS } from '../src/lib/place.js'

const now = () => createPlace('room', { wait: (fn) => (fn(), 0), calm: () => false, save: false })

test('commands map to approved actions', () => {
  const cases = {
    'lights off': ['setLighting', 'off'],
    'Turn off the lights!': ['setLighting', 'off'],
    'lights on': ['setLighting', 'on'],
    'night mode': ['setEnvironment', 'night'],
    'make it night': ['setEnvironment', 'night'],
    'day mode': ['setEnvironment', 'day'],
    'show my projects': ['setCentre', 'projects'],
    'show open source': ['setWall', 'openSource'],
    'show me your pull requests': ['setWall', 'openSource'],
    'back to the studio': ['goPlace', 'studio'],
  }
  for (const [say, want] of Object.entries(cases)) assert.deepEqual(roomCommand(say, 'room'), want, say)
})

test('ordinary questions are not commands', () => {
  for (const q of ['what projects has he built?', 'tell me about his open source work', 'good night', 'what does he do during the day at work?', 'who are you', 'a very long sentence that mentions lights off somewhere in the middle of a much longer question about something else entirely'])
    assert.equal(roomCommand(q, 'room'), null, q)
})

test('room controls do nothing from the studio; "my room" goes there', () => {
  assert.equal(roomCommand('lights off', 'studio'), null)
  assert.deepEqual(roomCommand('show me your room', 'studio'), ['goPlace', 'room'])
})

test('unknown orders for the room get the help line and change nothing', () => {
  const s = now()
  const before = JSON.stringify(s.state)
  const r = runRoomCommand('paint the room red', s)
  assert.equal(r.ok, false)
  assert.match(r.text, /lights/)
  assert.equal(JSON.stringify(s.state), before)
})

test('apply refuses anything off the list', () => {
  const s = now()
  assert.equal(s.apply('setLighting', 'purple'), false)
  assert.equal(s.apply('runScript', 'alert(1)'), false)
  assert.equal(s.apply('constructor', 'x'), false)
  assert.equal(s.state.lighting, 'on')
  for (const [a, vals] of Object.entries(ACTIONS)) assert.ok(Array.isArray(vals) && vals.length, a)
})

test('night mode and lights are separate', () => {
  const s = now()
  s.apply('setLighting', 'off')
  s.apply('setEnvironment', 'night')
  s.apply('setLighting', 'on')
  assert.equal(s.state.environment, 'night')
  assert.equal(s.state.lighting, 'on')
})

test('going to the studio and back keeps the room as it was', () => {
  const s = now()
  s.apply('setLighting', 'off')
  s.apply('setCentre', 'projects')
  assert.equal(s.go('studio'), true)
  assert.equal(s.state.place, 'studio')
  assert.equal(s.apply('setLighting', 'on'), false) // not in the room
  s.go('room')
  assert.equal(s.state.place, 'room')
  assert.equal(s.state.lighting, 'off')
  assert.equal(s.state.centre, 'projects')
})

test('a second click during a move is ignored', () => {
  const pending = []
  const s = createPlace('room', { wait: (fn) => pending.push(fn), calm: () => false, save: false })
  assert.equal(s.go('studio'), true)
  assert.equal(s.go('room'), false)
  assert.equal(s.go('studio'), false)
  pending.splice(0).forEach((fn) => fn())
  assert.equal(s.state.place, 'studio')
  assert.equal(s.state.busy, false)
})

test('the whiteboard opens only in the room, and leaving the room closes it', () => {
  const s = now()
  s.board.open()
  assert.equal(s.state.board, true)
  s.board.ink('#ef4444')
  s.board.ink('red; drop table') // not a colour: ignored
  s.board.pen(99) // not a size: ignored
  assert.equal(s.state.ink, '#ef4444')
  assert.equal(s.state.pen, 8)
  s.board.tool('eraser')
  s.board.ink('#2563eb') // picking a colour goes back to the pen
  assert.equal(s.state.tool, 'pen')
  s.go('studio')
  assert.equal(s.state.board, false)
  s.board.open() // in the studio: nothing happens
  assert.equal(s.state.board, false)
})

test('the computer opens on a known screen only, and closes when leaving the room', () => {
  const s = now()
  s.desk.open('fridge')
  assert.equal(s.state.desk, null)
  s.desk.open('wall')
  assert.equal(s.state.desk, 'wall')
  s.board.open() // the whiteboard takes over
  assert.equal(s.state.desk, null)
  s.desk.open('centre')
  assert.equal(s.state.board, false)
  s.go('studio')
  assert.equal(s.state.desk, null)
})

test('studio → room: the camera starts back before the swap, and the veil waits for the room', () => {
  const jobs = []
  const s = createPlace('studio', { wait: (fn, ms) => jobs.push([ms, fn]), calm: () => false, save: false })
  const upTo = (ms) => {
    jobs.sort((a, b) => a[0] - b[0])
    while (jobs.length && jobs[0][0] <= ms) jobs.shift()[1]()
  }
  s.go('room')
  assert.equal(s.state.cam, 'room') // already moving back
  assert.equal(s.state.place, 'studio') // while the studio is still shown
  assert.equal(s.state.veil, false)
  upTo(950)
  assert.equal(s.state.place, 'room')
  upTo(3000)
  assert.equal(s.state.veil, true) // the room has not been drawn yet
  s.ready('studio') // a late word from the place just left does not count
  assert.equal(s.state.veil, true)
  s.ready('room')
  assert.equal(s.state.veil, false)
  assert.equal(s.state.busy, false)
})

test('the veil opens by itself if the room never reports in', () => {
  const s = now()
  s.go('studio')
  s.go('room')
  assert.equal(s.state.veil, false)
})

test('room → studio: the cover shows the studio art and waits for the studio', () => {
  const jobs = []
  let clock = 0
  const s = createPlace('room', { wait: (fn, ms) => jobs.push([clock + ms, fn]), calm: () => false, save: false })
  const upTo = (ms) => {
    clock = ms
    jobs.sort((a, b) => a[0] - b[0])
    while (jobs.length && jobs[0][0] <= ms) jobs.shift()[1]()
  }
  s.go('studio')
  assert.equal(s.state.to, 'studio')
  upTo(1750)
  assert.equal(s.state.place, 'studio')
  s.ready('studio') // drawn quickly: the cover still waits for its own drawing to finish
  assert.equal(s.state.veil, true)
  upTo(2700)
  assert.equal(s.state.veil, false)
  assert.equal(s.state.busy, false)
  // straight back: the first trip's safety timer (7 s) must not open the second trip's cover
  upTo(6300)
  s.go('room')
  upTo(7900)
  assert.equal(s.state.veil, true)
  s.ready('room')
  assert.equal(s.state.veil, false)
})
