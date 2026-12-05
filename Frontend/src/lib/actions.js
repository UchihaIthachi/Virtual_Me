// The list of approved avatar actions (docs/AVATAR-PLAN.md, section 5).
// The agent, the servers and the buttons may only ask for ids from this list;
// lib/compositor.js decides whether a request runs, and how actions overlap.
//
// Each action wraps one code gesture from lib/gestures.js and adds the facts the
// compositor needs:
//   category    gesture · attention · reaction
//   priority    higher wins when two actions want the same exclusive part
//   owns        the one body part it needs for itself: head · armR · armL · spine
//               (other bones it touches are simply added and clamped)
//   exitMs      how long it takes to fade out when it is cancelled (min 200)
//   cooldownMs  minimum gap before the same action runs again (buttons skip it)
//   hold        true = stays at its middle pose until released (e.g. thinking)
//   timeoutMs   hard limit; after it the action is faded out
//   fallback    smaller action to try when this one is refused
//   sources     who may ask for it: server · local · button · avatar
// Pure JavaScript, unit-tested.

import { GESTURES } from './gestures.js'

const ALL = ['server', 'local', 'button', 'avatar']
const def = (id, category, priority, owns, extra = {}) => ({
  id,
  category,
  priority,
  owns,
  durationMs: Math.round(GESTURES[id].dur * 1000),
  exitMs: 250,
  cooldownMs: 0,
  hold: false,
  interruptible: true,
  fallback: null,
  sources: ALL,
  ...extra,
})

const LIST = [
  // tiny dip on a stressed word (natural voice only); lowest priority, so it never interrupts a real gesture
  def('beat', 'reaction', 10, 'head', { cooldownMs: 1400, sources: ['avatar'] }),
  def('nodSmall', 'reaction', 30, 'head', { cooldownMs: 5000 }),
  def('nod', 'gesture', 40, 'head', { fallback: 'nodSmall' }),
  def('shake', 'gesture', 40, 'head'),
  def('tilt', 'reaction', 35, 'head'),
  def('dip', 'reaction', 45, 'head'),
  def('laugh', 'reaction', 45, 'head'),
  def('lookAround', 'attention', 30, 'head'),
  def('think', 'attention', 30, 'head', { hold: true, timeoutMs: 20000 }),
  def('lean', 'gesture', 30, 'spine'),
  def('bow', 'gesture', 50, 'spine'),
  def('shrug', 'gesture', 45, 'armR'),
  def('wave', 'gesture', 50, 'armR'),
  def('yes', 'reaction', 55, 'armR', { cooldownMs: 180000, fallback: 'nodSmall' }),
  def('point', 'attention', 60, 'armL'),
]
// every action gets a hard time limit: twice its length unless it said otherwise
for (const a of LIST) a.timeoutMs ??= a.durationMs * 2

export const ACTIONS = Object.freeze(Object.fromEntries(LIST.map((a) => [a.id, Object.freeze(a)])))
export const OWNED_PARTS = ['head', 'armR', 'armL', 'spine']

/** Problems in an action definition, as text. Empty list = fine. */
export function checkAction(a, all = ACTIONS) {
  const bad = []
  if (!a || typeof a !== 'object') return ['not an object']
  if (!a.id || !GESTURES[a.id]) bad.push(`no gesture named "${a.id}"`)
  if (!OWNED_PARTS.includes(a.owns)) bad.push(`owns "${a.owns}" is not a body part`)
  if (!(a.durationMs > 0)) bad.push('durationMs must be positive')
  if (!(a.timeoutMs >= a.durationMs)) bad.push('timeoutMs must be at least durationMs')
  if (!(a.exitMs >= 200)) bad.push('exitMs must be at least 200')
  if (a.fallback && !all[a.fallback]) bad.push(`fallback "${a.fallback}" does not exist`)
  if (a.fallback === a.id) bad.push('fallback points at itself')
  if (!Array.isArray(a.sources) || !a.sources.length) bad.push('no sources')
  return bad
}
