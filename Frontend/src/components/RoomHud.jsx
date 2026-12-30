// The room's own controls, as ordinary page buttons: the light switch, day and
// night, and a list of everything that can be clicked in the room. The list is
// the keyboard and screen-reader way in, and the only way on a small screen
// where the objects are too small to tap.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { place } from '../lib/place'
import { preloadRoom } from '../lib/preloadRoom'
import { track } from '../lib/track'
import { Desk } from './Desk'
import { PlaceLoader } from './PlaceLoader'

const SITE = 'https://harshanalf.netlify.app'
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
  const links = [
    { label: s.centre === 'projects' ? 'Centre monitor: projects' : 'Centre monitor: career as a git log', href: `${SITE}${s.centre === 'projects' ? '/portfolio#projects' : '/journey?mode=dev'}` },
    { label: 'Portrait monitor: projects', href: `${SITE}/portfolio#projects` },
    { label: 'Wall monitor: open-source work', href: `${SITE}/open-source` },
    { label: 'PC tower: GitHub', href: 'https://github.com/UchihaIthachi' },
    { label: 'Bookshelf: skills', href: `${SITE}/portfolio#skills` },
  ]
  if (s.board) return <BoardTools s={s} />
  if (s.desk) return <Desk key={s.desk} s={s} />
  return (
    <>
      {picker}
      {hint && (
        <button
          type='button'
          onClick={() => setHint(false)}
          className='glass fixed left-1/2 top-20 z-40 max-w-[92vw] -translate-x-1/2 rounded-full px-4 py-2 text-xs font-medium text-white/90'
        >
          Explore the room: click the screens, or the projector on the desk to step into the studio.
        </button>
      )}
      <section aria-label='Room controls' className='room-rise glass fixed right-3 top-[120px] z-30 w-60 max-w-[70vw] rounded-2xl p-2 text-white sm:right-6 lg:top-20'>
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
          <div className='room-swap mt-1 flex flex-col gap-1.5'>
            <Switch on={s.lighting === 'on'} label='Lights' onClick={() => act('setLighting', s.lighting === 'on' ? 'off' : 'on')} />
            <Switch on={s.environment === 'day'} label={s.environment === 'day' ? 'Daytime' : 'Night'} onClick={() => act('setEnvironment', s.environment === 'day' ? 'night' : 'day')} />
            <Switch on={s.centre === 'projects'} label='Projects on the centre monitor' onClick={() => act('setCentre', s.centre === 'projects' ? 'journey' : 'projects')} />
            <button
              type='button'
              disabled={s.busy}
              onClick={() => {
                track('room', { label: 'Enter virtual world', target: 'studio' })
                place.go('studio')
              }}
              className='min-h-[44px] rounded-xl bg-cyan-300 px-3 text-left text-xs font-bold text-slate-900 transition hover:bg-cyan-200 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white'
            >
              Talk to me: enter the studio
            </button>
            <button
              type='button'
              onClick={() => {
                track('room', { label: 'Open the desktop', target: 'desktop' })
                place.desk.open('centre')
              }}
              className='min-h-[44px] rounded-xl bg-white/90 px-3 text-left text-xs font-bold text-slate-900 transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300'
            >
              Computer: terminal, resume, status
            </button>
            <button
              type='button'
              onClick={() => {
                track('room', { label: 'Draw on the whiteboard', target: 'whiteboard' })
                place.board.open()
              }}
              className='min-h-[44px] rounded-xl bg-white/90 px-3 text-left text-xs font-bold text-slate-900 transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300'
            >
              Whiteboard: draw on it
            </button>
            <ul className='flex flex-col'>
              {links.map((l) => (
                <li key={l.label}>
                  <a
                    href={l.href}
                    target='_blank'
                    rel='noopener noreferrer'
                    onClick={() => track('room', { label: l.label, target: l.href })}
                    className='flex min-h-[36px] items-center rounded-lg px-3 text-xs text-white/75 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300'
                  >
                    {l.label} ↗
                  </a>
                </li>
              ))}
            </ul>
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
