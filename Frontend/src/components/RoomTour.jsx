// The guided tour's caption: what the camera is looking at, and the way on.
// The stops are in lib/tour.js; the camera's part is in Experience.jsx.
import { useEffect, useRef } from 'react'
import { place } from '../lib/place'
import { TOUR } from '../lib/tour'
import { track } from '../lib/track'
import { Back, Cross, Forward } from './DeskIcons'

const OPEN = {
  desk: () => place.desk.open('centre'),
  shelf: () => place.shelf.open(),
  pc: () => place.pc.open(),
  board: () => place.board.open(),
  studio: () => place.go('studio'),
}
const LINE = 'flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300'

export const TourCard = ({ s }) => {
  const at = s.tour
  const stop = TOUR[at]
  const last = at === TOUR.length - 1
  const keys = useRef()
  keys.current = { ArrowRight: () => (last ? place.tour.stop() : place.tour.go(at + 1)), ArrowLeft: () => place.tour.go(at - 1), Escape: () => place.tour.stop() }
  useEffect(() => {
    const on = (e) => !e.metaKey && !e.ctrlKey && !e.altKey && keys.current[e.key]?.()
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
  return (
    <section aria-label='Tour of the room' className='room-rise fixed inset-x-0 bottom-3 z-40 mx-auto w-[min(520px,96vw)] rounded-2xl border border-white/15 bg-[#0e131c] p-3.5 text-white shadow-2xl'>
      <div className='flex items-center gap-1.5'>
        <ol className='flex flex-1 items-center gap-1' aria-label={`Stop ${at + 1} of ${TOUR.length}`}>
          {TOUR.map((t, i) => (
            <li key={t.id} className='flex-1'>
              <button type='button' aria-label={`Go to: ${t.title}`} aria-current={i === at ? 'step' : undefined} onClick={() => place.tour.go(i)} className='flex h-6 w-full items-center'>
                <span className={`block h-1 w-full rounded-full transition-colors ${i <= at ? 'bg-cyan-300' : 'bg-white/20'}`} />
              </button>
            </li>
          ))}
        </ol>
        <button type='button' aria-label='End the tour' title='End the tour' onClick={() => place.tour.stop()} className='-mr-1 flex h-9 w-9 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white'>
          <Cross />
        </button>
      </div>
      <div key={stop.id} className='room-swap' aria-live='polite'>
        <h2 className='mt-1 text-base font-semibold'>{stop.title}</h2>
        <p className='mt-1 min-h-[2.6rem] text-[13px] leading-relaxed text-white/85'>{stop.text}</p>
      </div>
      <div className='mt-2.5 flex items-center gap-1.5'>
        <button type='button' aria-label='Previous stop' title='Previous stop' disabled={at === 0} onClick={() => place.tour.go(at - 1)} className={`${LINE} bg-white/10 hover:bg-white/20 disabled:opacity-30`}>
          <Back />
        </button>
        {stop.use && (
          <button
            type='button'
            onClick={() => {
              track('room', { label: `Tour · ${stop.button}`, target: stop.use })
              OPEN[stop.use]()
            }}
            className={`${LINE} bg-white/10 hover:bg-white/20`}
          >
            {stop.button}
          </button>
        )}
        <button type='button' onClick={() => (last ? place.tour.stop() : place.tour.go(at + 1))} className={`${LINE} ml-auto bg-cyan-300 !px-5 text-slate-900 hover:bg-cyan-200`}>
          {last ? 'Finish' : at === 0 ? 'Start' : 'Next'} {!last && <Forward />}
        </button>
      </div>
    </section>
  )
}
