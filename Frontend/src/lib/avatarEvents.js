// The one doorway between "what a producer sent" and "what the avatar does"
// (docs/AVATAR-PLAN.md, sections 6 and 7).
//
// Producers (the answer function, the portfolio agent, local replies, buttons,
// pokes, error paths) send a loose message: { facialExpression, animation,
// gesture, size?, source? }. normalise() turns it into a checked reaction:
//
//   emotion   one known face, or "default"
//   size      small (default) · medium · big      → strength of the face
//   gesture   one known code gesture + scale, or null
//   clip      a full-body clip, only for button easter eggs; otherwise null
//
// Rules: emotion never forces a body clip. Old clip names are translated here
// and nowhere else. Unknown values are dropped and noted, never guessed.
// Pure JavaScript, unit-tested (tests/specs/unit-avatar-events.spec.js).

import { GESTURES } from './gestures.js'

export const EMOTIONS = ['default', 'smile', 'laugh', 'confident', 'proud', 'curious', 'thinking', 'love', 'embarrassed', 'funnyFace', 'sad', 'surprised', 'apologetic']
export const SIZES = { small: 0.6, medium: 0.85, big: 1 }
export const SOURCES = ['server', 'local', 'button', 'avatar']

// full-body clips that may still play, and only when a visitor presses the button
const BUTTON_CLIPS = ['jump']
// old clip names that now mean "an emotion", never a clip
const CLIP_AS_EMOTION = { happy: true, sad: true, loser: true }
// minimum gap before the same gesture may run again (ms)
const COOLDOWN = { nodSmall: 5000, yes: 180000 }
const BIG_GAP_MS = 180000 // a big reaction at most once per 3 minutes

export function createNormaliser({ now = () => performance.now() } = {}) {
  let lastBig = -Infinity
  const lastGesture = new Map()
  const notes = [] // dropped or changed values, newest last (kept short; read by tests and ?debug)
  const note = (text) => {
    notes.push(text)
    if (notes.length > 50) notes.shift()
  }

  function normalise(message = {}) {
    const source = SOURCES.includes(message.source) ? message.source : 'server'
    const button = source === 'button'
    const t = now()

    // --- emotion
    let emotion = message.facialExpression || 'default'
    if (!EMOTIONS.includes(emotion)) {
      note(`unknown emotion "${emotion}" → default`)
      emotion = 'default'
    }

    // --- size
    let size = message.size
    if (size && !SIZES[size]) {
      note(`unknown size "${size}" → small`)
      size = null
    }
    const anim = message.animation
    // old messages: the happy/sad clip meant "make it bigger"; from a button that is medium
    if (!size) size = button && (anim === 'happy' || anim === 'sad') ? 'medium' : 'small'

    // --- old clip names
    let clip = null
    if (anim && anim !== 'idle') {
      if (anim === 'loser') {
        emotion = 'apologetic' // an error must not look like mocking the visitor
        size = 'small'
      } else if (CLIP_AS_EMOTION[anim]) {
        if (emotion === 'default') emotion = anim === 'happy' ? 'smile' : 'sad'
      } else if (BUTTON_CLIPS.includes(anim)) {
        if (button) clip = anim
        else note(`clip "${anim}" is button-only; ignored from ${source}`)
      } else {
        note(`unknown or retired clip "${anim}" ignored`)
      }
    }

    // --- big is rare
    if (size === 'big') {
      if (t - lastBig < BIG_GAP_MS) {
        note('big reaction too soon → medium')
        size = 'medium'
      } else lastBig = t
    }

    // --- gesture
    let gesture = message.gesture || null
    let scale = 1
    if (gesture && !GESTURES[gesture]) {
      note(`unknown gesture "${gesture}" ignored`)
      gesture = null
    }
    if (!button) {
      // ordinary answers get the quiet versions
      if (gesture === 'nod') gesture = 'nodSmall'
      if (gesture === 'shrug') scale = 0.7
      if (gesture === 'laugh' && size === 'small') scale = 0.5
    }
    // what a size adds when the message asked for no gesture
    if (!gesture) {
      if (anim === 'loser' || emotion === 'apologetic') gesture = 'dip'
      else if (size === 'big' && (emotion === 'smile' || emotion === 'proud' || emotion === 'laugh')) gesture = 'yes'
      else if (size === 'medium' && (emotion === 'smile' || emotion === 'proud')) gesture = 'nodSmall'
      else if (size === 'medium' && emotion === 'sad') gesture = 'tilt'
    }
    if (gesture && COOLDOWN[gesture] && !button) {
      if (t - (lastGesture.get(gesture) ?? -Infinity) < COOLDOWN[gesture]) gesture = null
      else lastGesture.set(gesture, t)
    }

    return {
      source,
      emotion,
      size,
      strength: SIZES[size],
      gesture,
      gestureScale: scale,
      clip,
      // the laugh sound belongs to a real laugh, not to every amused sentence
      laughSound: message.gesture === 'laugh' && (button || size !== 'small'),
      wink: !!message.wink,
    }
  }

  return { normalise, notes }
}
