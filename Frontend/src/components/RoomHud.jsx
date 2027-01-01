// The room's own controls, as ordinary page buttons: the light switch, day and
// night, and a list of everything that can be clicked in the room. The list is
// the keyboard and screen-reader way in, and the only way on a small screen
// where the objects are too small to tap.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { place } from '../lib/place'
import { preloadRoom } from '../lib/preloadRoom'
import { track } from '../lib/track'
import { Desk } from './Desk'
import { BookMark, Chip, Folder, Monitor, Pen, Play, Pulse } from './DeskIcons'
import { PlaceLoader } from './PlaceLoader'
import { TourCard } from './RoomTour'
import { PcTools, ShelfTools } from './ShelfTools'

const usePlace = () => useSyncExternalStore(place.subscribe, () => place.state, () => place.state)

const Switch = ({ on, label, onClick }) => (
  <button
    type='button'
    role='switch'
    aria-checked={on}
    onClick={onClick}
    className='flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl bg-white/5 px-3 text-left text-xs font-semibold text-white/85 transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300'
  >
    <span>{label}</span>
    <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? 'bg-amber-300' : 'bg-white/20'}`}>
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
    </span>
  </button>
)

// Everything in the room that can be used, in the order of the number keys
const THINGS = [
  ['Computer', 'Desktop, resume, terminal', Monitor, () => place.desk.open('centre')],
  ['Bookshelf', 'Seven books to read', BookMark, () => place.shelf.open()],
  ['Inside the PC', 'The tools I run on', Chip, () => place.pc.open()],
  ['Whiteboard', 'Draw on it', Pen, () => place.board.open()],
  ['Files', 'The tall monitor', Folder, () => place.desk.open('portrait')],
  ['Live status', 'The wall monitor', Pulse, () => place.desk.open('wall')],
]
const use = (i) => {
  track('room', { label: THINGS[i][0], target: 'room' })
  THINGS[i][3]()
}
const startTour = () => {
  track('room', { label: 'Tour started', target: 'tour' })
  place.tour.start()
}

export const RoomHud = () => {
  const s = usePlace()
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024)
  const [hint, setHint] = useState(false)
  // first visit to the room: one line that says what to do, gone after a while or on a click
  useEffect(() => {
    if (s.place !== 'room') return undefined
    let seen = false
    try {
      seen = sessionStorage.getItem('vm.roomHint') === '1'
      sessionStorage.setItem('vm.roomHint', '1')
    } catch {
      /* private mode */
    }
    if (seen) return undefined
    setHint(true)
    const t = setTimeout(() => setHint(false), 9000)
    return () => clearTimeout(t)
  }, [s.place])

  // Keys for the room's overview: 1 to 6 open the things, T starts the tour, L and N switch the light and the time of day.
  // Not while something is open (each has its own keys), and never while someone is typing.
  const free = s.place === 'room' && !s.veil && !s.busy && !s.board && !s.shelf && !s.pc && !s.desk && s.tour === null
  const now = useRef({})
  now.current = { free, s }
  useEffect(() => {
    const key = (e) => {
      const el = e.target
      if (!now.current.free || e.metaKey || e.ctrlKey || e.altKey || el?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName)) return
      const k = e.key.toLowerCase()
      const st = now.current.s
      if (k >= '1' && k <= String(THINGS.length)) use(+k - 1)
      else if (k === 't') startTour()
      else if (k === 'l') place.apply('setLighting', st.lighting === 'on' ? 'off' : 'on')
      else if (k === 'n') place.apply('setEnvironment', st.environment === 'day' ? 'night' : 'day')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  // small screens have no room in the header: the Studio | Room switch sits here
  const picker = (
    <div className='glass fixed right-3 top-[68px] z-30 flex rounded-2xl p-1 text-white lg:hidden' role='tablist' aria-label='Place'>
      {[
        ['studio', 'Studio'],
        ['room', 'Room'],
      ].map(([id, label]) => (
        <button
          key={id}
          type='button'
          role='tab'
          aria-selected={s.place === id}
          disabled={s.busy}
          onPointerEnter={id === 'room' ? preloadRoom : undefined}
          onClick={() => {
            track('vm_action', { label: `Place · ${id}` })
            place.go(id)
          }}
          className={`min-h-[36px] rounded-lg px-3 text-[11px] font-semibold transition ${s.place === id ? 'bg-cyan-300 text-slate-900' : 'text-white/70'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
  if (s.place !== 'room') {
    return (
      <>
        {picker}
        {s.failed && (
          <div role='status' className='glass fixed left-1/2 top-28 z-40 -translate-x-1/2 rounded-xl px-4 py-2 text-xs text-white/80'>
            The room couldn&apos;t load on this device. You&apos;re in the studio.
          </div>
        )}
      </>
    )
  }
  // while the room is still building behind the cover, its controls wait
  if (s.veil) return picker
  const act = (action, value) => {
    track('vm_action', { label: `Room · ${action} ${value}` })
    place.apply(action, value)
  }
  if (s.tour !== null) return <TourCard s={s} />
  if (s.board) return <BoardTools s={s} />
  if (s.shelf) return <ShelfTools s={s} />
  if (s.pc) return <PcTools s={s} />
  if (s.desk) return <Desk key={s.desk} s={s} />
  return (
    <>
      {picker}
      {hint && (
        <div role='status' className='glass room-rise fixed inset-x-0 bottom-[84px] z-40 mx-auto flex lg:bottom-auto lg:top-20 w-fit max-w-[94vw] items-center gap-2 rounded-full py-1.5 pl-4 pr-1.5 text-xs font-medium text-white/90'>
          <span>Click anything with a dot.</span>
          <button
            type='button'
            onClick={() => {
              setHint(false)
              startTour()
            }}
            className='flex min-h-[34px] items-center gap-1.5 rounded-full bg-white px-3 font-semibold text-slate-900 hover:bg-slate-200'
          >
            <Play /> Take the tour
          </button>
          <button type='button' aria-label='Close this tip' onClick={() => setHint(false)} className='flex h-[34px] w-8 items-center justify-center rounded-full text-base text-white/70 hover:bg-white/10 hover:text-white'>
            ×
          </button>
        </div>
      )}
      {/* phones and tablets: the things to use are one tap away, along the bottom */}
      <nav aria-label='Things to use' className='glass room-rise fixed inset-x-0 bottom-3 z-30 mx-auto flex w-fit max-w-[96vw] gap-0.5 rounded-2xl p-1 text-white lg:hidden'>
        {[['Tour', Play, startTour], ...THINGS.slice(0, 4).map(([name, , Icon], i) => [['Computer', 'Books', 'PC', 'Board'][i], Icon, () => use(i)])].map(([name, Icon, go]) => (
          <button key={name} type='button' onClick={go} className='flex min-h-[52px] w-[58px] flex-col items-center justify-center gap-1 rounded-xl text-[10.5px] font-semibold text-white/90 transition active:bg-white/20 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300'>
            <span className='text-cyan-300'>
              <Icon />
            </span>
            {name}
          </button>
        ))}
        <button
          type='button'
          disabled={s.busy}
          onClick={() => {
            track('room', { label: 'Enter virtual world', target: 'studio' })
            place.go('studio')
          }}
          className='min-h-[52px] w-[58px] rounded-xl bg-cyan-300 text-[11px] font-bold leading-tight text-slate-900 disabled:opacity-60'
        >
          Talk
          <br />
          to me
        </button>
      </nav>
      <section aria-label='Room controls' className='room-rise glass fixed right-3 top-[120px] z-30 w-64 max-w-[78vw] rounded-2xl p-2 text-white sm:right-6 lg:top-20'>
        <button
          type='button'
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className='flex min-h-[40px] w-full items-center justify-between rounded-xl px-2 text-left text-[11px] font-semibold uppercase tracking-widest text-white/70 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300'
        >
          <span>My room</span>
          <span aria-hidden='true'>{open ? '–' : '+'}</span>
        </button>
        {open && (
          <div className='room-swap mt-1 flex max-h-[calc(100vh-190px)] flex-col gap-1.5 overflow-y-auto'>
            <div className='grid grid-cols-2 gap-1.5'>
              <button type='button' onClick={startTour} className='flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white px-2 text-xs font-bold text-slate-900 transition hover:bg-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300'>
                <Play /> Take the tour
              </button>
              <button
                type='button'
                disabled={s.busy}
                onClick={() => {
                  track('room', { label: 'Enter virtual world', target: 'studio' })
                  place.go('studio')
                }}
                className='min-h-[44px] rounded-xl bg-cyan-300 px-2 text-xs font-bold text-slate-900 transition hover:bg-cyan-200 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white'
              >
                Talk to me
              </button>
            </div>
            <ul className='grid grid-cols-2 gap-1.5' aria-label='Things to use'>
              {THINGS.map(([name, what, Icon], i) => (
                <li key={name}>
                  <button type='button' onClick={() => use(i)} className='group relative flex h-full min-h-[76px] w-full flex-col items-start gap-1 rounded-xl bg-white/[0.07] p-2.5 text-left transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300'>
                    <span className='text-cyan-300 transition-transform group-hover:-translate-y-0.5'>
                      <Icon />
                    </span>
                    <span className='text-xs font-semibold leading-tight text-white'>{name}</span>
                    <span className='text-[10.5px] leading-tight text-white/60'>{what}</span>
                    <kbd aria-hidden='true' className='absolute right-2 top-2 hidden rounded border border-white/20 px-1 font-sans text-[10px] text-white/50 lg:block'>
                      {i + 1}
                    </kbd>
                  </button>
                </li>
              ))}
            </ul>
            <Switch on={s.lighting === 'on'} label='Lights' onClick={() => act('setLighting', s.lighting === 'on' ? 'off' : 'on')} />
            <Switch on={s.environment === 'day'} label={s.environment === 'day' ? 'Daytime' : 'Night'} onClick={() => act('setEnvironment', s.environment === 'day' ? 'night' : 'day')} />
            <Switch on={s.centre === 'projects'} label='Projects on the centre monitor' onClick={() => act('setCentre', s.centre === 'projects' ? 'journey' : 'projects')} />
            <p className='px-3 pb-1 text-[10px] leading-snug text-white/45'>
              Room model:{' '}
              <a className='underline' href='https://sketchfab.com/3d-models/low-poly-isometric-room-56cf7d5811304608b5e6d724195c6ccd' target='_blank' rel='noopener noreferrer'>
                Low Poly Isometric Room
              </a>{' '}
              by amurin,{' '}
              <a className='underline' href='https://creativecommons.org/licenses/by/4.0/' target='_blank' rel='noopener noreferrer'>
                CC BY 4.0
              </a>
              , modified.
            </p>
          </div>
        )}
      </section>
    </>
  )
}

const INKS = [
  ['#111827', 'Black'],
  ['#ef4444', 'Red'],
  ['#2563eb', 'Blue'],
  ['#16a34a', 'Green'],
  ['#f59e0b', 'Orange'],
  ['#9333ea', 'Purple'],
]
const PENS = [
  [4, 'Thin'],
  [8, 'Medium'],
  [16, 'Thick'],
]
/** The whiteboard's toolbar while the visitor is drawing: colours, pen size, eraser, clear, done. */
const BoardTools = ({ s }) => {
  useEffect(() => {
    const key = (e) => e.key === 'Escape' && place.board.close()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const tool = 'flex h-11 min-w-[44px] items-center justify-center rounded-xl px-3 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300'
  return (
    <section aria-label='Whiteboard tools' style={{ background: 'rgba(13,17,23,.94)' }} className='room-rise glass fixed bottom-4 left-1/2 z-40 flex max-w-[96vw] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl p-2 text-white'>
      <div className='flex items-center gap-1.5' role='radiogroup' aria-label='Colour'>
        {INKS.map(([hex, name]) => {
          const on = s.tool === 'pen' && s.ink === hex
          return (
            <button key={hex} type='button' role='radio' aria-checked={on} aria-label={name} title={name} onClick={() => place.board.ink(hex)} className='flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300'>
              <span className={`block rounded-full border-2 transition-all ${on ? 'h-9 w-9 border-white' : 'h-6 w-6 border-white/40'}`} style={{ background: hex }} />
            </button>
          )
        })}
      </div>
      <div className='flex items-center gap-1 rounded-xl bg-white/5 p-0.5' role='radiogroup' aria-label='Pen size'>
        {PENS.map(([px, name]) => {
          const on = s.tool === 'pen' && s.pen === px
          return (
            <button key={px} type='button' role='radio' aria-checked={on} aria-label={`${name} pen`} title={`${name} pen`} onClick={() => place.board.pen(px)} className={`${tool} ${on ? 'bg-white/20' : 'hover:bg-white/10'}`}>
              <span className='block rounded-full bg-white' style={{ width: px + 2, height: px + 2 }} />
            </button>
          )
        })}
      </div>
      <button type='button' aria-pressed={s.tool === 'eraser'} onClick={() => place.board.tool(s.tool === 'eraser' ? 'pen' : 'eraser')} className={`${tool} ${s.tool === 'eraser' ? 'bg-white text-slate-900' : 'bg-white/5 hover:bg-white/10'}`}>
        Eraser
      </button>
      <button
        type='button'
        onClick={() => {
          track('room', { label: 'Whiteboard cleared', target: 'whiteboard' })
          place.board.wipe()
        }}
        className={`${tool} bg-white/5 hover:bg-white/10`}
      >
        Clear
      </button>
      <button type='button' onClick={() => place.board.close()} className={`${tool} bg-cyan-300 text-slate-900 hover:bg-cyan-200`}>
        Done
      </button>
    </section>
  )
}

/** The soft cover over the picture while one place is swapped for the other. */
export const Veil = () => {
  const s = usePlace()
  // the loading art arrives with the cover and stays until the cover has faded away
  const [art, setArt] = useState(null)
  useEffect(() => {
    if (s.veil) {
      setArt(s.to)
      return undefined
    }
    const t = setTimeout(() => setArt(null), 700)
    return () => clearTimeout(t)
  }, [s.veil, s.to])
  // A bloom of the projector's light swells from the middle of the picture and closes over it;
  // the place being opened builds itself inside it; then both thin away.
  return (
    <div className='pointer-events-none fixed inset-0 z-20 overflow-hidden'>
      <div
        aria-hidden='true'
        className='absolute inset-0'
        style={{
          opacity: s.veil ? 1 : 0,
          transition: `opacity ${s.veil ? 480 : 900}ms cubic-bezier(0.4, 0, 0.2, 1)`,
          background: '#07090e',
        }}
      />
      <div
        aria-hidden='true'
        className='absolute left-1/2 top-1/2 aspect-square w-[160vmax]'
        style={{
          opacity: s.veil ? 1 : 0,
          transform: `translate(-50%, -50%) scale(${s.veil ? 1 : 0.35})`,
          transition: s.veil ? 'opacity 420ms ease-out, transform 620ms cubic-bezier(0.22, 1, 0.36, 1)' : 'opacity 900ms ease-in-out, transform 1100ms ease-out',
          background: 'radial-gradient(circle, rgba(57,216,255,.34) 0%, rgba(30,140,180,.30) 14%, rgba(16,74,104,.40) 32%, rgba(7,9,14,0) 60%)',
        }}
      />
      {art && (
        <div
          className='absolute inset-0 flex items-center justify-center'
          style={{ opacity: s.veil ? 1 : 0, transform: s.veil ? 'none' : 'scale(1.12)', transition: 'opacity 420ms ease-in, transform 700ms ease-in' }}
        >
          <PlaceLoader to={art} />
        </div>
      )}
    </div>
  )
}
