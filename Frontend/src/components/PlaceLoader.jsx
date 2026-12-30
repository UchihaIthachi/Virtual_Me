// What is on screen while one place is swapped for the other: the place you are going to
// builds itself out of the projector's light. The room drops in piece by piece as a line
// drawing; for the studio, a figure is assembled from slices of light.
//
// Loading a 3D scene can hold up the page for a moment, and an animation that needs the page
// would freeze exactly then. So every moving part here is a layer that only changes its
// transform and opacity (index.css, "load-"), which browsers can keep moving on their own.
import { useEffect, useState } from 'react'

const LINE = '#8beaff'
const FILL = 'rgba(9,30,44,.92)'

// --- the room, as an isometric line drawing (x runs right, z runs left, y is up) ---
const at = (x, y, z) => `${(120 + (x - z) * 22).toFixed(1)},${(84 + (x + z) * 11 - y * 22).toFixed(1)}`
const Face = ({ p, fill = FILL, ...rest }) => <polygon points={p.map((q) => at(...q)).join(' ')} fill={fill} stroke={LINE} strokeWidth='1.4' strokeLinejoin='round' {...rest} />
const Box = ({ x: [x0, x1], y: [y0, y1], z: [z0, z1] }) => (
  <>
    <Face p={[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]} />
    <Face p={[[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]} />
    <Face p={[[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]} fill='rgba(24,74,98,.95)' />
  </>
)
const ROOM = [
  // floor
  <Face key='f' p={[[0, 0, 0], [4, 0, 0], [4, 0, 4], [0, 0, 4]]} fill='rgba(14,52,72,.9)' />,
  // the two walls, with the door and the window
  <g key='w'>
    <Face p={[[0, 0, 0], [0, 0, 4], [0, 3, 4], [0, 3, 0]]} />
    <Face p={[[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]]} />
    <Face p={[[0, 0, 3.2], [0, 0, 3.8], [0, 2, 3.8], [0, 2, 3.2]]} fill='none' />
    <Face p={[[1.1, 1.3, 0], [2.1, 1.3, 0], [2.1, 2.4, 0], [1.1, 2.4, 0]]} fill='rgba(139,234,255,.35)' />
  </g>,
  // bed
  <g key='b'>
    <Box x={[2.1, 3.9]} y={[0, 0.5]} z={[0.2, 1.8]} />
    <Box x={[3.4, 3.85]} y={[0.5, 0.7]} z={[0.4, 1.6]} />
  </g>,
  // desk and screens
  <g key='d'>
    <Box x={[0.1, 0.9]} y={[0, 0.9]} z={[0.8, 2.8]} />
    <Face p={[[0.2, 1.1, 0.9], [0.2, 1.1, 1.7], [0.2, 1.8, 1.7], [0.2, 1.8, 0.9]]} fill='rgba(52,211,153,.55)' />
    <Face p={[[0.05, 2, 0.9], [0.05, 2, 1.7], [0.05, 2.5, 1.7], [0.05, 2.5, 0.9]]} fill='rgba(139,234,255,.4)' />
  </g>,
  // the hologram on the desk
  <g key='h' stroke='#ffffff' strokeWidth='1.4' fill='rgba(255,255,255,.75)'>
    <ellipse cx='77' cy='94' rx='8' ry='3.6' fill='none' />
    <rect x='74.4' y='79' width='5.2' height='13' rx='2.6' />
    <circle cx='77' cy='74.5' r='3' />
  </g>,
]
const RoomArt = () => (
  <div className='relative h-[220px] w-[280px] sm:h-[290px] sm:w-[370px]'>
    {ROOM.map((piece, i) => (
      <svg key={i} viewBox='20 8 200 172' className='load-drop absolute inset-0 h-full w-full' style={{ animationDelay: `${80 + i * 95}ms` }}>
        {piece}
      </svg>
    ))}
  </div>
)

// --- the studio: a figure put together from slices of light ---
const SLICES = 11
const Figure = () => (
  <svg viewBox='0 0 200 190' className='h-full w-full'>
    <g stroke={LINE} strokeWidth='1.6' strokeLinejoin='round'>
      <path d='M22 190 C24 148 50 136 82 128 L82 108 L118 108 L118 128 C150 136 176 148 178 190 Z' fill='rgba(30,92,120,.95)' />
      <path d='M82 126 L100 146 L118 126' fill='none' />
      <path d='M66 62 C66 34 134 34 134 62 L132 86 C129 108 114 120 100 120 C86 120 71 108 68 86 Z' fill='rgba(72,160,190,.95)' />
      <path d='M62 68 C54 26 82 12 104 14 C134 14 146 36 138 68 C134 56 128 50 120 48 C102 54 84 50 74 50 C68 54 64 60 62 68 Z' fill='rgba(10,34,50,1)' />
      <g fill='rgba(255,255,255,.18)' stroke='#ffffff' strokeWidth='2'>
        <rect x='73' y='68' width='22' height='15' rx='4' />
        <rect x='105' y='68' width='22' height='15' rx='4' />
        <path d='M95 74 L105 74' />
      </g>
    </g>
  </svg>
)
const StudioArt = () => (
  <div className='relative h-[230px] w-[230px] sm:h-[300px] sm:w-[300px]'>
    {Array.from({ length: SLICES }, (_, i) => (
      <div
        key={i}
        className='load-slice absolute inset-x-0 top-0 h-[86%]'
        style={{
          clipPath: `inset(${(i * 100) / SLICES}% 0 ${100 - ((i + 1) * 100) / SLICES - 0.3}% 0)`,
          '--from': `${i % 2 ? 46 : -46}px`,
          animationDelay: `${60 + (SLICES - 1 - i) * 42}ms`,
        }}
      >
        <Figure />
      </div>
    ))}
    {/* the projector's ring under the figure */}
    <div className='absolute inset-x-[8%] bottom-[-28%] aspect-square' style={{ transform: 'rotateX(74deg)' }}>
      <div className='load-spin absolute inset-0 rounded-full border-2 border-dashed border-cyan-200/80' />
      <div className='load-pulse absolute inset-[14%] rounded-full border-2 border-cyan-300/70' />
    </div>
  </div>
)

const TEXT = {
  room: { say: 'Opening my room', slow: 'Downloading the room. This only happens on your first visit.' },
  studio: { say: 'Back to the studio', slow: 'Nearly there' },
}

export const PlaceLoader = ({ to }) => {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 2600)
    return () => clearTimeout(t)
  }, [])
  const t = TEXT[to] || TEXT.studio
  return (
    <div className='flex flex-col items-center gap-5'>
      <div aria-hidden='true' className='relative'>
        {to === 'room' ? <RoomArt /> : <StudioArt />}
        {/* a line of light passing over whatever is being built */}
        <div className='load-scan absolute inset-x-[-6%] top-0 h-full'>
          <div className='h-[2px] w-full rounded-full bg-cyan-100 shadow-[0_0_18px_4px_rgba(57,216,255,.65)]' />
        </div>
      </div>
      <div aria-hidden='true' className='flex flex-col items-center gap-1 text-center'>
        <div className='text-base font-medium text-white'>{t.say}</div>
        <div className='min-h-[1.25rem] text-sm text-white/75'>{slow ? t.slow : ''}</div>
      </div>
      <span role='status' className='sr-only'>
        {t.say}
      </span>
    </div>
  )
}
