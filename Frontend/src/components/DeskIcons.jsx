// Icons for the room's computer: one drawn icon for each app, and brand logos (lib/brands.js).
import { useId } from 'react'
import { BRANDS } from '../lib/brands'

export const Logo = ({ name, size = 18, className = '', plain = false }) => {
  const b = BRANDS[name]
  if (!b) return null
  return (
    <svg viewBox='0 0 24 24' width={size} height={size} className={`shrink-0 ${className}`} role='img' aria-label={name} fill={plain ? 'currentColor' : b.hex}>
      <title>{name}</title>
      <path d={b.path} />
    </svg>
  )
}
export const TechRow = ({ names, size = 16 }) => (
  <span className='flex shrink-0 items-center gap-2'>
    {names.map((n) => (
      <Logo key={n} name={n} size={size} />
    ))}
  </span>
)

const line = { fill: 'none', stroke: '#fff', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' }
// [top colour, bottom colour, drawing on a 48×48 tile]
const ART = {
  terminal: ['#3b4252', '#0f131b', <g key='a' {...line}><path d='m13 17 7 7-7 7' stroke='#4ade80' /><path d='M24 32h11' /></g>],
  resume: [
    '#fb7185',
    '#be123c',
    <g key='a'>
      <path d='M14 9h13l8 8v22H14z' fill='#fff' />
      <path d='M27 9v8h8z' fill='#fecdd3' />
      <g stroke='#be123c' strokeWidth='2.4' strokeLinecap='round'><path d='M19 23h11M19 28h11M19 33h7' /></g>
    </g>,
  ],
  projects: ['#60a5fa', '#1d4ed8', <g key='a' {...line}><path d='m17 16-8 8 8 8M31 16l8 8-8 8M27 13l-6 22' /></g>],
  oss: ['#4ade80', '#15803d', <g key='a' {...line}><circle cx='16' cy='14' r='4' /><circle cx='16' cy='34' r='4' /><circle cx='33' cy='26' r='4' /><path d='M16 18v12M16 18c1 6 6 8 13 8' /></g>],
  status: ['#a78bfa', '#5b21b6', <g key='a' {...line}><path d='M8 26h7l4-11 7 20 4-9h10' /></g>],
  files: ['#fcd34d', '#d97706', <g key='a'><path d='M9 15a2 2 0 0 1 2-2h9l4 4h13a2 2 0 0 1 2 2v3H9z' fill='#fff7e0' /><path d='M9 21h30v13a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2z' fill='#fff' /></g>],
  browser: ['#38bdf8', '#0369a1', <g key='a' {...line} strokeWidth='2.6'><circle cx='24' cy='24' r='14' /><path d='M10 24h28M24 10c10 9 10 19 0 28M24 10c-10 9-10 19 0 28' /></g>],
}
export const AppIcon = ({ id, size = 48 }) => {
  const g = useId()
  const [from, to, art] = ART[id]
  return (
    <svg viewBox='0 0 48 48' width={size} height={size} aria-hidden='true' className='shrink-0' style={{ filter: size > 30 ? 'drop-shadow(0 4px 6px rgba(0,0,0,.35))' : undefined }}>
      <defs>
        <linearGradient id={g} x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0' stopColor={from} />
          <stop offset='1' stopColor={to} />
        </linearGradient>
      </defs>
      <rect x='1' y='1' width='46' height='46' rx='11' fill={`url(#${g})`} />
      <rect x='1.5' y='1.5' width='45' height='45' rx='10.5' fill='none' stroke='#fff' strokeOpacity='.22' />
      {art}
    </svg>
  )
}
const small = { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
const Glyph = (d) => () => (
  <svg {...small}>
    <path d={d} />
  </svg>
)
export const Bulb = Glyph('M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z')
export const Sun = Glyph('M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4')
export const Moon = Glyph('M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z')
export const Power = Glyph('M12 3v9M6.3 7a8 8 0 1 0 11.4 0')
export const Search = Glyph('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20.5 20.5 16 16')
export const Back = Glyph('M19 12H5M11 6l-6 6 6 6')
export const Forward = Glyph('M5 12h14M13 6l6 6-6 6')
export const Reload = Glyph('M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7')
export const Outside = Glyph('M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5')
// for the room's own panel and tour
export const Monitor = Glyph('M3 5h18v11H3zM9 20h6M12 16v4')
export const BookMark = Glyph('M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11')
export const Chip = Glyph('M8 8h8v8H8zM5 5h14v14H5zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3')
export const Pen = Glyph('M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3')
export const Folder = Glyph('M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z')
export const Pulse = Glyph('M3 12h4l3-7 4 14 3-7h4')
export const Play = Glyph('M8 5l11 7-11 7z')
export const Cross = Glyph('M6 6l12 12M18 6 6 18')

/** the start button: the owner's initials */
export const StartMark = () => (
  <span aria-hidden='true' className='flex h-[26px] w-[26px] items-center justify-center rounded-full bg-white text-[11px] font-extrabold tracking-tight text-slate-900'>
    HF
  </span>
)

/** The wallpaper: hills by the sea, in daylight or under the moon, like outside the room's window. */
export const Wallpaper = ({ night }) => {
  const g = useId()
  const c = night
    ? { a: '#0b1030', b: '#2b2f6b', c: '#7a4b86', sun: '#f5f0d8', h: ['#2b2a5c', '#1f2350', '#151a3e', '#0c1029'], sea: '#232a5e' }
    : { a: '#2f7fc1', b: '#8cc8ea', c: '#ffe2b8', sun: '#fff6d8', h: ['#8fb8c9', '#5c97a8', '#2f7480', '#174f5c'], sea: '#6fb3cf' }
  return (
    <svg viewBox='0 0 1600 900' preserveAspectRatio='xMidYMax slice' aria-hidden='true' className='absolute inset-0 h-full w-full'>
      <defs>
        <linearGradient id={g} x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0' stopColor={c.a} />
          <stop offset='.5' stopColor={c.b} />
          <stop offset='.78' stopColor={c.c} />
        </linearGradient>
        <radialGradient id={`${g}s`}>
          <stop offset='0' stopColor={c.sun} stopOpacity='.75' />
          <stop offset='1' stopColor={c.sun} stopOpacity='0' />
        </radialGradient>
      </defs>
      <rect width='1600' height='900' fill={`url(#${g})`} />
      {night && [[140, 90], [310, 210], [470, 70], [620, 180], [790, 60], [930, 230], [1330, 90], [1480, 220], [700, 320], [220, 340], [1400, 360], [1060, 90]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.8 : 2.8} fill='#fff' opacity={i % 2 ? 0.6 : 0.9} />)}
      <circle cx='1140' cy='430' r='290' fill={`url(#${g}s)`} />
      <circle cx='1140' cy='430' r='58' fill={c.sun} />
      <path d='M0 610 170 520 330 580 520 450 700 570 880 500 1060 590 1240 510 1420 585 1600 520V900H0z' fill={c.h[0]} />
      <rect y='625' width='1600' height='275' fill={c.sea} />
      <g stroke={c.sun} strokeLinecap='round' opacity='.5'>
        <path d='M1080 648h120M1100 668h84M1066 692h150M1116 716h52' strokeWidth='4' />
      </g>
      <path d='M0 660c180-70 330-40 480 20s330 60 500 40 330 30 620 90V900H0z' fill={c.h[1]} />
      <path d='M0 760c220-60 420-20 640 30s520 10 960-70V900H0z' fill={c.h[2]} />
      <path d='M0 840c320-50 620-10 860 10s480-30 740-20V900H0z' fill={c.h[3]} />
    </svg>
  )
}
