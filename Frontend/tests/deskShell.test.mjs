// node --test tests/deskShell.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { runShell, ghostFor, typoDistance, COMMANDS } from '../src/lib/deskShell.js'

const text = (r) => r.lines.map((l) => l.t).join('\n')

test('every listed command answers', () => {
  for (const c of COMMANDS) assert.ok(Array.isArray(runShell(c).lines), c)
})
test('projects, oss and contact have clickable lines', () => {
  assert.ok(runShell('projects').lines.some((l) => l.href))
  assert.ok(runShell('oss').lines.some((l) => l.href))
  assert.match(text(runShell('contact')), /github\.com\/UchihaIthachi/)
})
test('room orders become approved actions only', () => {
  assert.deepEqual(runShell('lights off').action, { room: ['setLighting', 'off'] })
  assert.deepEqual(runShell('night').action, { room: ['setEnvironment', 'night'] })
  assert.equal(runShell('lights purple').action, undefined)
})
test('resume opens the viewer, with or without a version', () => {
  assert.deepEqual(runShell('resume').action, { app: 'resume' })
  assert.deepEqual(runShell('resume backend').action, { app: 'resume', arg: 'backend' })
  assert.equal(runShell('resume nope').action, undefined)
})
test('open only goes to known places', () => {
  assert.match(runShell('open github').action.open, /^https:\/\/github\.com\//)
  assert.equal(runShell('open https://evil.example').action, undefined)
  assert.equal(runShell('open constructor').action, undefined)
})
test('a typo gets a suggestion that can be clicked', () => {
  const r = runShell('porjects')
  assert.match(text(r), /command not found/)
  assert.equal(r.lines[1].cmd, 'projects')
  assert.equal(typoDistance('gti', 'git'), 1)
})
test('ghost completion', () => {
  assert.equal(ghostFor('proj'), 'ects')
  assert.equal(ghostFor('lights o'), 'ff')
  assert.equal(ghostFor(''), '')
  assert.equal(ghostFor('zzz'), '')
})
test('clear, exit and history', () => {
  assert.deepEqual(runShell('clear').action, { clear: true })
  assert.deepEqual(runShell('exit').action, { exit: true })
  assert.equal(runShell('history', { history: ['help', 'oss'] }).lines.length, 2)
})
