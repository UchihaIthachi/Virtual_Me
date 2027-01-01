// The buttons under the bookshelf and the PC (Shelf.jsx and Bedroom.jsx draw the things themselves).
// They are also the keyboard and screen-reader way in: every book is listed, and the open pages are read out.
import { useEffect, useRef, useState } from 'react'
import { BOOKS, bookById, facing, PARTS, readAloud, sheetsOf } from '../lib/books'
import { place } from '../lib/place'
import { SITE } from '../lib/roomData'
import { track } from '../lib/track'
import { Back, Forward, Logo } from './DeskIcons'
import { onePage, phone, step } from './Shelf'

const PANEL = 'room-rise fixed inset-x-0 bottom-3 z-40 mx-auto w-fit max-w-[96vw] rounded-2xl border border-white/15 bg-[#0e131c] text-white shadow-2xl'
const LINE = 'min-h-[44px] shrink-0 rounded-xl px-3.5 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300'
const useKeys = (keys) => {
  const now = useRef(keys)
  now.current = keys
  useEffect(() => {
    const on = (e) => {
      if (e.key in now.current && !e.metaKey && !e.ctrlKey && !e.altKey) now.current[e.key](e)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
}

export const ShelfTools = ({ s }) => {
  const book = bookById(s.book)
  const [, again] = useState(0) // the phone's page side lives outside React
  const go = (n) => {
    step(n)
    again((v) => v + 1)
  }
  useKeys({
    Escape: () => (book ? place.shelf.back() : place.shelf.close()),
    ...(book ? { ArrowRight: () => go(1), ArrowLeft: () => go(-1) } : {}),
  })
  // a swipe on the page itself also turns it: follow along
  useEffect(() => {
    const on = () => again((v) => v + 1)
    window.addEventListener('pointerup', on)
    window.addEventListener('resize', on)
    return () => {
      window.removeEventListener('pointerup', on)
      window.removeEventListener('resize', on)
    }
  }, [])

  if (!book) {
    return (
      <section aria-label='Bookshelf' className={`${PANEL} p-2.5`}>
        <p className='px-1.5 pb-2 text-center text-[13px] text-white/80'>Click a book, or drag one off the shelf.</p>
        <div className='flex flex-wrap items-center justify-center gap-1.5'>
          {BOOKS.map((b) => (
            <button
              key={b.id}
              type='button'
              onClick={() => {
                track('room', { label: `Book · ${b.name}`, target: 'bookshelf' })
                phone.side = 0
                place.shelf.pick(b.id)
              }}
              className={`${LINE} flex items-center gap-2 bg-white/10 !px-3 hover:bg-white/20`}
            >
              <span aria-hidden='true' className='h-5 w-1.5 rounded-sm ring-1 ring-white/40' style={{ background: b.cover }} />
              {b.name}
            </button>
          ))}
          <button type='button' onClick={() => place.shelf.close()} className={`${LINE} bg-white text-slate-900 hover:bg-slate-200`}>
            Back to the room
          </button>
        </div>
      </section>
    )
  }

  const single = onePage(window.innerWidth, window.innerHeight)
  const pair = facing(book, s.leaf)
  const shown = single ? [pair[phone.side]] : pair
  const first = (s.leaf - 1) * 2 + 1 + (single ? phone.side : 0)
  const all = book.sides.length
  const last = single ? first : first + 1
  const start = first === 1
  const end = last >= all
  const links = shown.map((x) => x?.link).filter(Boolean)
  return (
    <section aria-label={`Book: ${book.title}`} className={`${PANEL} flex flex-wrap items-center justify-center gap-1.5 p-2`}>
      <p className='sr-only' aria-live='polite'>
        {book.title}. {shown.map(readAloud).join(' ')}
      </p>
      <button type='button' aria-label='Previous page' title='Previous page' disabled={start} onClick={() => go(-1)} className={`${LINE} bg-white/10 hover:bg-white/20 disabled:opacity-30`}>
        <Back />
      </button>
      <span className='min-w-[76px] text-center text-xs tabular-nums text-white/75'>
        {single ? first : `${first}–${last}`} of {all}
      </span>
      <button type='button' aria-label='Next page' title='Next page' disabled={end || s.leaf >= sheetsOf(book)} onClick={() => go(1)} className={`${LINE} bg-white/10 hover:bg-white/20 disabled:opacity-30`}>
        <Forward />
      </button>
      {links.map((link) =>
        link[1].startsWith(SITE) ? (
          // my own pages open on the computer across the room
          <button
            key={link[1]}
            type='button'
            onClick={() => {
              track('room', { label: `From a book · ${link[0]}`, target: link[1] })
              place.desk.open('centre', link[1])
            }}
            className={`${LINE} bg-cyan-300 text-slate-900 hover:bg-cyan-200`}
          >
            {link[0]}
          </button>
        ) : (
          <a key={link[1]} href={link[1]} target='_blank' rel='noopener noreferrer' className={`${LINE} flex items-center bg-cyan-300 text-slate-900 hover:bg-cyan-200`}>
            {link[0]} ↗
          </a>
        ),
      )}
      <button type='button' onClick={() => place.shelf.back()} className={`${LINE} bg-white text-slate-900 hover:bg-slate-200`}>
        Put it back
      </button>
    </section>
  )
}

const GLOWS = [
  [null, 'Drifting', 'conic-gradient(#22d3ee, #818cf8, #22d3ee)'],
  [0.36, 'Green', '#22c55e'],
  [0.08, 'Orange', '#f97316'],
  [0.93, 'Pink', '#ec4899'],
  [0.0, 'Red', '#ef4444'],
]
export const PcTools = ({ s }) => {
  const part = PARTS.find((p) => p.id === s.part) || PARTS[0]
  const move = (n) => place.pc.part(PARTS[(PARTS.indexOf(part) + n + PARTS.length) % PARTS.length].id)
  useKeys({ Escape: () => place.pc.close(), ArrowRight: () => move(1), ArrowLeft: () => move(-1) })
  return (
    <section aria-label='Inside the PC' className={`${PANEL} !w-[min(620px,96vw)] p-3`}>
      <div role='tablist' aria-label='Parts' className='flex gap-1 overflow-x-auto'>
        {PARTS.map((p) => (
          <button key={p.id} type='button' role='tab' aria-selected={p.id === part.id} onClick={() => place.pc.part(p.id)} className={`${LINE} !min-h-[38px] !px-3 ${p.id === part.id ? 'bg-white text-slate-900' : 'bg-white/10 hover:bg-white/20'}`}>
            {p.name}
          </button>
        ))}
      </div>
      <div key={part.id} role='tabpanel' className='room-swap px-1 pb-1 pt-3'>
        <h2 className='text-base font-semibold'>
          {part.name}: <span className='font-normal text-white/75'>{part.job.charAt(0).toLowerCase() + part.job.slice(1)}</span>
        </h2>
        <p className='mt-1 min-h-[3.75rem] text-[13px] leading-relaxed text-white/85'>{part.text}</p>
        <ul className='mt-2 flex flex-wrap gap-2'>
          {part.logos.map((name) => (
            <li key={name} className='flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium'>
              <Logo name={name} size={17} /> {name}
            </li>
          ))}
        </ul>
      </div>
      <div className='mt-2 flex items-center gap-1 border-t border-white/10 pt-2'>
        <span className='mr-1 text-xs text-white/70' id='pc-glow'>
          Lights
        </span>
        <div role='radiogroup' aria-labelledby='pc-glow' className='flex'>
          {GLOWS.map(([hue, name, colour]) => (
            <button key={name} type='button' role='radio' aria-checked={s.glow === hue} aria-label={name} title={name} onClick={() => place.pc.glow(hue)} className='flex h-10 w-9 items-center justify-center'>
              <span className={`block rounded-full ${s.glow === hue ? 'h-6 w-6 ring-2 ring-white' : 'h-5 w-5'}`} style={{ background: colour }} />
            </button>
          ))}
        </div>
        <button type='button' onClick={() => place.pc.close()} className={`${LINE} ml-auto bg-white text-slate-900 hover:bg-slate-200`}>
          Back to the room
        </button>
      </div>
    </section>
  )
}
