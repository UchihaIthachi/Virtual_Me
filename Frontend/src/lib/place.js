// Where the visitor is: the studio (the original Virtual Me) or the room, and
// what the room looks like right now. One store; every light, screen and button
// reads from it. Nothing here touches three.js or React, so it can be unit-tested.
//
// The assistant never changes the scene directly. A sentence is matched to one
// of a few approved actions (roomCommand), and apply() checks the action and its
// value again before anything changes. Anything else is refused.

import { bookById, PARTS, sheetsOf } from './books.js'
import { TOUR } from './tour.js'

export const ACTIONS = Object.freeze({
  setLighting: ['on', 'off'],
  setEnvironment: ['day', 'night'],
  setCentre: ['journey', 'projects'],
  setWall: ['openSource'],
  goPlace: ['studio', 'room'],
})

/** how long the camera takes to fly into the studio, and to pull back out to the room (seconds) */
export const GLIDE_IN = 1.7
export const GLIDE_OUT = 2.4
// everything a visitor can be close to; opening one leaves the others
const AWAY = { tour: null, board: false, desk: null, deskUrl: null, shelf: false, book: null, leaf: 0, pc: false }

const KEY = 'vm.place'
const readStart = () => {
  if (typeof window === 'undefined') return 'studio'
  try {
    const q = new URLSearchParams(window.location.search).get('place')
    if (q === 'room' || q === 'studio') return q
    return localStorage.getItem(KEY) === 'room' ? 'room' : 'studio'
  } catch {
    return 'studio'
  }
}
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function createPlace(start = 'studio', { wait = (fn, ms) => setTimeout(fn, ms), calm = reducedMotion, save = true } = {}) {
  let state = {
    place: start, // what is drawn: studio | room
    cam: start, // where the camera is heading: studio | room
    busy: false, // a move between the two is running: more clicks are ignored
    veil: false, // the soft cover over the picture while the scene is swapped
    to: start, // the place being opened: the cover shows its loading art
    lighting: 'on',
    environment: 'day',
    centre: 'journey',
    wall: 'openSource',
    focus: null, // the screen a command just changed (it glows for a moment)
    failed: false, // the room could not load
    board: false, // the visitor is drawing on the whiteboard (the camera is close to it)
    ink: '#111827',
    pen: 8, // line width on the board, in its own pixels
    tool: 'pen', // pen | eraser
    wipe: 0, // goes up each time the board is cleared
    tour: null, // the stop of the guided tour the visitor is at (lib/tour.js), or null
    shelf: false, // the camera is at the bookshelf
    book: null, // the book that is open in the visitor's hands (lib/books.js)
    leaf: 0, // how many of its sheets are turned (0 = still closed)
    pc: false, // looking into the PC
    part: 'cpu', // the part of the PC that is explained (lib/books.js)
    glow: null, // a colour picked for the PC's lights (a hue from 0 to 1), or their own slow drift
    deskUrl: null, // a page to open on the computer's browser when it starts
    desk: null, // which screen's computer window is open: centre | portrait | wall
  }
  const listeners = new Set()
  const set = (patch) => {
    state = { ...state, ...patch }
    for (const l of listeners) l()
  }
  const remember = (place) => {
    if (!save || typeof window === 'undefined') return
    try {
      localStorage.setItem(KEY, place)
    } catch {
      /* private mode */
    }
  }
  let focusTimer = 0
  const flash = (focus) => {
    set({ focus })
    clearTimeout(focusTimer)
    focusTimer = wait(() => set({ focus: null }), 2600)
  }

  // Room → studio: the camera flies into the projector, the veil covers the swap.
  // Studio → room: the veil first, then the camera pulls back out.
  // Under the veil the new place builds itself as a drawing (components/PlaceLoader.jsx). The veil
  // opens when that drawing is finished AND the real place has been drawn, whichever is later.
  let ready = false
  let holding = false
  let trip = 0
  const lift = () => {
    if (!holding) return
    holding = false
    set({ veil: false })
  }
  const openVeil = (ms, late) => {
    const mine = ++trip
    wait(() => {
      if (mine !== trip) return
      holding = true
      if (ready) lift()
    }, ms)
    wait(() => mine === trip && lift(), late) // never keep anyone waiting behind the veil
  }
  const go = (to) => {
    if (state.busy || state.place === to) return false
    holding = false
    ready = false
    if (state.board || state.desk || state.shelf || state.pc || state.tour !== null) set(AWAY)
    const quick = calm()
    remember(to)
    if (to === 'studio') {
      // the camera glides in for GLIDE_IN seconds; the veil closes over the last part of it,
      // and the swap happens exactly as the camera arrives, so nothing moves under the veil
      const arrive = GLIDE_IN * 1000
      set({ busy: true, to, cam: quick ? state.cam : 'studio' })
      wait(() => set({ veil: true }), quick ? 0 : arrive - 520)
      wait(() => set({ place: 'studio', cam: 'studio' }), quick ? 260 : arrive)
      openVeil(quick ? 500 : arrive + 420, 7000)
      wait(() => set({ busy: false }), quick ? 700 : arrive + 900)
    } else {
      // One backward move, start to end: the camera eases back from the avatar in the studio, the
      // veil closes while it is already moving, the room takes the studio's place, and the same
      // move carries on out to the whole room. (The avatar stands at the same spot in both.)
      set({ busy: true, to, cam: quick ? state.cam : 'room' })
      wait(() => set({ veil: true }), quick ? 0 : 380)
      wait(() => set({ place: 'room', cam: 'room' }), quick ? 420 : 920)
      openVeil(quick ? 600 : 1350, 7000)
      wait(() => set({ busy: false }), quick ? 800 : GLIDE_OUT * 1000 + 100)
    }
    return true
  }

  /** Run one approved action. Returns true when something was accepted. */
  const apply = (action, value) => {
    const allowed = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null
    if (!allowed || !allowed.includes(value)) return false
    if (action === 'goPlace') return go(value) || state.place === value
    if (state.place !== 'room') return false // room controls only work in the room
    if (action === 'setLighting') set({ lighting: value })
    else if (action === 'setEnvironment') set({ environment: value })
    else if (action === 'setCentre') {
      set({ centre: value })
      flash('centre')
    } else if (action === 'setWall') {
      set({ wall: value })
      flash('wall')
    }
    return true
  }

  return {
    get state() {
      return state
    },
    subscribe: (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    apply,
    go,
    // the computer: clicking one of the three screens opens its window
    desk: {
      open: (which, url = null) => state.place === 'room' && !state.busy && ['centre', 'portrait', 'wall'].includes(which) && set({ ...AWAY, desk: which, deskUrl: url }),
      close: () => set({ desk: null, deskUrl: null }),
    },
    // the guided tour: the camera visits each thing in turn
    tour: {
      start: () => state.place === 'room' && !state.busy && set({ ...AWAY, tour: 0 }),
      go: (n) => state.tour !== null && set({ tour: Math.min(TOUR.length - 1, Math.max(0, Math.round(n) || 0)) }),
      stop: () => set({ tour: null }),
    },
    // the bookshelf: pick a book, turn its pages, put it back
    shelf: {
      open: () => state.place === 'room' && !state.busy && set({ ...AWAY, shelf: true }),
      close: () => set({ shelf: false, book: null, leaf: 0 }),
      pick: (id) => state.shelf && !!bookById(id) && set({ book: id, leaf: 1 }),
      turn: (leaf) => {
        const book = bookById(state.book)
        if (book) set({ leaf: Math.min(sheetsOf(book) - 1, Math.max(1, Math.round(leaf) || 1)) })
      },
      back: () => set({ book: null, leaf: 0 }),
    },
    // the PC: its parts explain the tools
    pc: {
      open: () => state.place === 'room' && !state.busy && set({ ...AWAY, pc: true }),
      close: () => set({ pc: false }),
      part: (id) => PARTS.some((p) => p.id === id) && set({ part: id }),
      glow: (hue) => (hue === null || (hue >= 0 && hue <= 1)) && set({ glow: hue }),
    },
    // the whiteboard is the visitor's own: these are plain controls, not assistant actions
    board: {
      open: () => state.place === 'room' && !state.busy && set({ ...AWAY, board: true }),
      close: () => set({ board: false }),
      ink: (ink) => /^#[0-9a-f]{6}$/i.test(ink) && set({ ink, tool: 'pen' }),
      pen: (pen) => [4, 8, 16].includes(pen) && set({ pen, tool: 'pen' }),
      tool: (tool) => ['pen', 'eraser'].includes(tool) && set({ tool }),
      wipe: () => set({ wipe: state.wipe + 1 }),
    },
    /** a place has really been drawn (Bedroom.jsx and the Studio in Experience.jsx) */
    ready: (which) => {
      if (which !== state.place) return
      ready = true
      lift()
    },
    fail: () => {
      holding = false
      trip++
      // the room did not load: back to the studio, and say so
      remember('studio')
      set({ place: 'studio', cam: 'studio', busy: false, veil: false, failed: true })
    },
  }
}

export const place = createPlace(readStart())

const SAY = {
  'setLighting:off': 'Lights off. The screens and the hologram keep the room lit.',
  'setLighting:on': 'Lights on.',
  'setEnvironment:night': "It's night outside now.",
  'setEnvironment:day': 'Back to daytime.',
  'setCentre:projects': 'My projects are on the centre monitor. Click it to open them.',
  'setCentre:journey': 'The centre monitor is back on the career log.',
  'setWall:openSource': 'The merged pull requests are on the wall monitor. Click it for the full stories.',
  'goPlace:studio': 'Stepping into the studio.',
  'goPlace:room': 'Welcome to my room. Click the screens, or the projector to come back and talk.',
}
export const ROOM_HELP = 'In this room I can switch the lights on or off, change day and night, show projects or open source on the screens, and take you back to the studio.'

/**
 * A typed or spoken sentence → an approved action, or null when it is ordinary
 * conversation. Only short sentences are read as commands, so a question that
 * happens to mention "lights" still goes to the assistant.
 */
export function roomCommand(text, where = 'room') {
  const t = String(text || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t || t.length > 60) return null
  const has = (re) => re.test(t)
  if (has(/\b(my|your|the) room\b/) && has(/\b(go|open|show|enter|take|visit|see|switch|back)\b/)) return ['goPlace', 'room']
  if (has(/\b(studio|virtual world|virtual me)\b/) && has(/\b(go|back|enter|return|take|open|switch)\b/)) return where === 'room' ? ['goPlace', 'studio'] : null
  if (where !== 'room') return null
  if (has(/\blights? (off|out)\b|\b(turn|switch) off the lights?\b|\bdark mode\b|\bmake it dark\b/)) return ['setLighting', 'off']
  if (has(/\blights? on\b|\b(turn|switch) on the lights?\b|\bmake it bright\b/)) return ['setLighting', 'on']
  if (has(/\bnight( ?time| mode)?\b/) && !has(/\bgood night\b/)) return ['setEnvironment', 'night']
  if (has(/\b(day( ?time| mode)?|morning|sunrise)\b/) && has(/\b(make|mode|set|switch|turn|back|day ?time|its|it s)\b/)) return ['setEnvironment', 'day']
  if (has(/\b(show|open|see|display)\b.*\bprojects?\b/)) return ['setCentre', 'projects']
  if (has(/\b(show|open|see|display)\b.*\b(journey|career|git log)\b/)) return ['setCentre', 'journey']
  if (has(/\b(show|open|see|display)\b.*\b(open ?source|pull requests?|prs?|contributions?)\b/)) return ['setWall', 'openSource']
  // sounds like an order for the room, but not one it knows
  if (has(/\b(lights?|lamp|window|curtains?|monitors?|screens?|bed|door|room)\b/) && has(/^(turn|switch|make|set|change|open|close|move|paint|break|delete|run|execute)\b/)) return ['help', null]
  return null
}

/** What the assistant says after a command (or the list of what it can do). */
export function runRoomCommand(text, store = place) {
  const cmd = roomCommand(text, store.state.place)
  if (!cmd) return null
  const [action, value] = cmd
  if (action === 'help') return { ok: false, text: ROOM_HELP }
  const ok = store.apply(action, value)
  return { ok, action, value, text: ok ? SAY[`${action}:${value}`] : ROOM_HELP }
}
