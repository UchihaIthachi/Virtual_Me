// The room's computer. Clicking one of its three monitors moves the camera up to
// that monitor, and the desktop runs on the monitor's own glass: OnGlass (in
// Bedroom.jsx) lays this element exactly over it in every frame. It is ordinary
// page content, so text is sharp, links are real links and the keyboard works.
// It behaves like a desktop: icons, a start menu, a taskbar, and windows that can
// be moved, resized, minimised and maximised. Each monitor keeps its windows while
// you walk around the room.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ghostFor, runShell, TRY } from '../lib/deskShell'
import { place } from '../lib/place'
import { LINKS, MERGED, OSS_LOGO, PROJECTS, projectTech, projectUrl, RESUMES, resumeUrl, SITE } from '../lib/roomData'
import { fit, screenFor, surface } from '../lib/screenFit'
import { track } from '../lib/track'
import { isMuted, isSpeaking, voiceEngine } from '../lib/voice'
import { AppIcon, Back, Bulb, Forward, Logo, Moon, Outside, Power, Reload, Search, StartMark, Sun, TechRow, Wallpaper } from './DeskIcons'

const TONE = { text: 'text-slate-200', head: 'text-sky-300', dim: 'text-slate-500', link: 'text-emerald-300', good: 'text-emerald-400', bad: 'text-rose-400', warn: 'text-amber-300' }
const APPS = [
  { id: 'browser', name: 'Browser' },
  { id: 'files', name: 'Files' },
  { id: 'projects', name: 'Projects' },
  { id: 'oss', name: 'Open source' },
  { id: 'resume', name: 'Resume' },
  { id: 'terminal', name: 'Terminal' },
  { id: 'status', name: 'Monitor' },
]
// what a window's title bar says
const TITLE = { terminal: 'harshana@room: ~', resume: 'Resume', status: 'Monitor', files: 'Files', projects: 'Projects', oss: 'Open source', browser: 'Browser' }
const START = { centre: null, portrait: 'files', wall: 'status' }
const onSite = (url) => url.startsWith(SITE)

/** A link to my own site opens in the computer's browser; other sites don't allow that, so they open in a new tab. */
const Go = ({ href, openApp, className, children, onClick }) => (
  <a
    href={href}
    target='_blank'
    rel='noopener noreferrer'
    className={className}
    onClick={(e) => {
      onClick?.()
      if (!onSite(href) || e.metaKey || e.ctrlKey || e.shiftKey) return
      e.preventDefault()
      openApp('browser', href)
    }}
  >
    {children}
  </a>
)

// --- Terminal ----------------------------------------------------------------
const Terminal = ({ openApp, close }) => {
  const [lines, setLines] = useState([
    { t: "harshana@room — type 'help', or click a command below.", c: 'dim' },
  ])
  const [input, setInput] = useState('')
  const [history, setHistory] = useState([])
  const [at, setAt] = useState(-1)
  const box = useRef()
  const field = useRef()
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight })
  }, [lines])
  useEffect(() => field.current?.focus({ preventScroll: true }), [])
  const run = (raw) => {
    const cmd = raw.trim()
    if (!cmd) return
    const res = runShell(cmd, { room: place.state, history })
    track('room', { label: `Terminal · ${cmd.split(' ')[0].slice(0, 20)}`, target: 'terminal' })
    setHistory((h) => [...h, cmd].slice(-50))
    setAt(-1)
    setInput('')
    const a = res.action
    if (a?.clear) return setLines([])
    setLines((l) => [...l, { t: `$ ${cmd}`, c: 'text' }, ...res.lines].slice(-300))
    if (a?.open) onSite(a.open) ? openApp('browser', a.open) : window.open(a.open, '_blank', 'noopener,noreferrer')
    if (a?.room) place.apply(...a.room)
    if (a?.app) openApp(a.app, a.arg)
    if (a?.exit) close()
  }
  const ghost = ghostFor(input, history)
  const key = (e) => {
    if (e.key === 'Enter') run(input)
    else if (e.key === 'Tab') {
      e.preventDefault()
      if (ghost) setInput(input + ghost)
    } else if (e.key === 'ArrowRight' && ghost && e.currentTarget.selectionStart === input.length) setInput(input + ghost)
    else if (e.key === 'ArrowUp') {
      e.preventDefault()
      const i = at < 0 ? history.length - 1 : Math.max(0, at - 1)
      if (history[i] != null) {
        setAt(i)
        setInput(history[i])
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      const i = at < 0 ? -1 : at + 1
      setAt(i >= history.length ? -1 : i)
      setInput(i >= history.length || i < 0 ? '' : history[i])
    }
  }
  return (
    <div className='flex h-full flex-col bg-[#060912] font-mono text-[13px] leading-relaxed' onClick={() => field.current?.focus({ preventScroll: true })}>
      <div ref={box} className='min-h-0 flex-1 overflow-y-auto p-3' aria-live='polite'>
        {lines.map((l, i) =>
          l.cmd ? (
            <button key={i} type='button' onClick={() => run(l.cmd)} className={`block w-full whitespace-pre-wrap break-words text-left hover:bg-white/5 ${TONE[l.c] || TONE.text}`}>
              {l.t}
            </button>
          ) : l.href ? (
            <Go key={i} href={l.href} openApp={openApp} className={`block whitespace-pre-wrap break-words hover:bg-white/5 hover:underline ${TONE[l.c] || TONE.text}`}>
              {l.t}
              {onSite(l.href) ? '' : ' ↗'}
            </Go>
          ) : (
            <div key={i} className={`whitespace-pre-wrap break-words ${TONE[l.c] || TONE.text}`}>
              {l.t}
            </div>
          ),
        )}
        <label className='flex items-center gap-2 text-emerald-400'>
          <span aria-hidden='true'>$</span>
          <span className='relative min-w-0 flex-1'>
            <input
              ref={field}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={key}
              aria-label='Terminal command'
              autoCapitalize='off'
              autoCorrect='off'
              spellCheck={false}
              className='w-full bg-transparent text-slate-100 caret-emerald-400 outline-none'
            />
            {ghost && (
              <span aria-hidden='true' className='pointer-events-none absolute left-0 top-0 whitespace-pre'>
                <span className='invisible'>{input}</span>
                <span className='text-slate-600'>{ghost}</span>
              </span>
            )}
          </span>
        </label>
      </div>
      {/* tap-friendly commands: a phone has no Tab key */}
      <div className='flex flex-wrap gap-1.5 border-t border-white/10 p-2'>
        {TRY.map((c) => (
          <button key={c} type='button' onClick={() => run(c)} className='min-h-[32px] rounded-md bg-white/5 px-2.5 text-[12px] text-slate-300 hover:bg-white/10'>
            {c}
          </button>
        ))}
      </div>
    </div>
  )
}

// --- Resume ------------------------------------------------------------------------
const Resume = ({ arg }) => {
  const [id, setId] = useState(RESUMES.some(([r]) => r === arg) ? arg : 'general')
  const url = resumeUrl(id)
  return (
    <div className='flex h-full flex-col bg-[#1c2029]'>
      <div className='flex shrink-0 items-center gap-1 border-b border-white/10 p-1.5'>
        <div className='flex min-w-0 flex-1 gap-1 overflow-x-auto' role='tablist' aria-label='Resume version'>
          {RESUMES.map(([r, name]) => (
            <button key={r} type='button' role='tab' aria-selected={r === id} onClick={() => setId(r)} className={`min-h-[34px] shrink-0 rounded-md px-3 text-xs font-medium ${r === id ? 'bg-white text-slate-900' : 'text-slate-300 hover:bg-white/10'}`}>
              {name}
            </button>
          ))}
        </div>
        <a href={url} target='_blank' rel='noopener noreferrer' onClick={() => track('room', { label: `Resume · ${id}`, target: url })} title='Open the PDF in a new tab' className='flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-md bg-cyan-300 px-3 text-xs font-bold text-slate-900 hover:bg-cyan-200'>
          <Outside /> PDF
        </a>
      </div>
      {/* the PDF itself; a phone browser may show only a download prompt, so the button above always works */}
      <iframe key={id} title={`${id} resume`} src={`${url}#view=FitH`} className='min-h-0 w-full flex-1 bg-slate-700' />
    </div>
  )
}

// --- Projects and open source ---------------------------------------------------------
const Projects = ({ openApp }) => (
  <div className='h-full overflow-y-auto bg-[#10141c] p-3 text-[13px]'>
    <ul className='grid gap-2.5' style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
      {PROJECTS.map((p) => (
        <li key={p}>
          <Go href={projectUrl(p)} openApp={openApp} onClick={() => track('room', { label: `Project · ${p.slice(0, 30)}`, target: projectUrl(p) })} className='flex h-full min-h-[92px] flex-col justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.04] p-3 hover:border-white/25 hover:bg-white/[0.08]'>
            <span className='font-semibold leading-snug text-white'>{p}</span>
            <TechRow names={projectTech(p)} size={18} />
          </Go>
        </li>
      ))}
    </ul>
    <Go href={LINKS.projects} openApp={openApp} className='mt-3 inline-flex min-h-[36px] items-center rounded-md px-2 text-cyan-300 hover:bg-white/5'>
      See all projects on the portfolio
    </Go>
  </div>
)

const OpenSource = ({ openApp }) => (
  <div className='h-full overflow-y-auto bg-[#10141c] p-2 text-[13px]'>
    <p className='px-2 py-1.5 text-slate-400'>Some of my merged pull requests</p>
    <ul>
      {MERGED.map(([project, what]) => (
        <li key={project}>
          <Go href={LINKS.oss} openApp={openApp} className='flex min-h-[50px] items-center gap-3 rounded-lg px-2 hover:bg-white/5'>
            <span className='flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06]'>
              <Logo name={OSS_LOGO[project]} size={20} />
            </span>
            <span className='min-w-0'>
              <span className='block font-semibold text-white'>{project}</span>
              <span className='block text-slate-400'>{what}</span>
            </span>
            <span className='ml-auto shrink-0 rounded-full bg-violet-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-violet-200'>Merged</span>
          </Go>
        </li>
      ))}
    </ul>
    <div className='mt-1 flex flex-wrap gap-1'>
      <Go href={LINKS.oss} openApp={openApp} className='inline-flex min-h-[36px] items-center rounded-md px-2 text-cyan-300 hover:bg-white/5'>
        The story behind each one
      </Go>
      <Go href={LINKS.github} openApp={openApp} className='inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-2 text-slate-300 hover:bg-white/5'>
        <Logo name='GitHub' size={14} /> GitHub ↗
      </Go>
    </div>
  </div>
)

// --- Files: folders on the left, what is in them on the right --------------------------------
const Row = ({ icon, name, kind, href, openApp, onClick }) => {
  const cls = 'grid min-h-[42px] w-full grid-cols-[22px_1fr_auto] items-center gap-3 rounded-md px-2.5 text-left text-slate-100 hover:bg-white/[0.07]'
  const inner = (
    <>
      <span className='flex justify-center'>{icon}</span>
      <span className='min-w-0 truncate'>{name}</span>
      <span className='text-xs text-slate-500'>{kind}</span>
    </>
  )
  return (
    <li>
      {href ? (
        <Go href={href} openApp={openApp} className={cls}>
          {inner}
        </Go>
      ) : (
        <button type='button' onClick={onClick} className={cls}>
          {inner}
        </button>
      )}
    </li>
  )
}
const FOLDERS = ['Projects', 'Open source', 'Resume', 'Links']
const Files = ({ openApp, small }) => {
  const [at, setAt] = useState('Projects')
  const rows = {
    Projects: PROJECTS.map((p) => <Row key={p} openApp={openApp} href={projectUrl(p)} icon={<Logo name={projectTech(p)[0]} size={18} />} name={p} kind='Project' />),
    'Open source': MERGED.map(([p, what]) => <Row key={p} openApp={openApp} href={LINKS.oss} icon={<Logo name={OSS_LOGO[p]} size={18} />} name={`${p}: ${what}`} kind='Merged' />),
    Resume: RESUMES.map(([id, name]) => <Row key={id} onClick={() => openApp('resume', id)} icon={<AppIcon id='resume' size={20} />} name={`${name}${name.includes('CV') ? '' : ' resume'}`} kind='PDF' />),
    Links: [
      <Row key='gh' href={LINKS.github} icon={<Logo name='GitHub' />} name='GitHub' kind='New tab ↗' />,
      <Row key='li' href={LINKS.linkedin} icon={<Logo name='LinkedIn' />} name='LinkedIn' kind='New tab ↗' />,
      <Row key='pf' openApp={openApp} href={LINKS.portfolio} icon={<AppIcon id='browser' size={20} />} name='Portfolio' kind='Browser' />,
      <Row key='jo' openApp={openApp} href={LINKS.journey} icon={<AppIcon id='browser' size={20} />} name='My career as a git log' kind='Browser' />,
    ],
  }
  return (
    <div className={`flex h-full bg-[#10141c] text-[13px] ${small ? 'flex-col' : ''}`}>
      <nav aria-label='Folders' className={`flex shrink-0 gap-0.5 border-white/10 bg-white/[0.03] p-1.5 ${small ? 'overflow-x-auto border-b' : 'w-40 flex-col border-r'}`}>
        {FOLDERS.map((f) => (
          <button key={f} type='button' aria-current={f === at} onClick={() => setAt(f)} className={`flex min-h-[36px] shrink-0 items-center gap-2 rounded-md px-2.5 text-left ${f === at ? 'bg-white/15 font-semibold text-white' : 'text-slate-300 hover:bg-white/[0.07]'}`}>
            {!small && <AppIcon id='files' size={18} />}
            {f}
          </button>
        ))}
      </nav>
      <div className='flex min-h-0 min-w-0 flex-1 flex-col'>
        <ul className='min-h-0 flex-1 overflow-y-auto p-1.5'>{rows[at]}</ul>
        <div className='shrink-0 border-t border-white/10 px-3 py-1.5 text-[11px] text-slate-500'>{rows[at].length} items</div>
      </div>
    </div>
  )
}

// --- Monitor: a small monitoring dashboard --------------------------------------------
// Every number is measured live in this page or counted from what the room shows:
// nothing is made up.
const useTick = (ms) => {
  const [, set] = useState(0)
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), ms)
    return () => clearInterval(id)
  }, [ms])
}
// one sample a second: frames drawn, the slowest frame, and how long the assistant spoke
const useSamples = (keep = 60) => {
  const [samples, setSamples] = useState([])
  useEffect(() => {
    let raf = 0
    let n = 0
    let worst = 0
    let talk = 0
    let last = performance.now()
    let t0 = last
    const loop = (t) => {
      const dt = t - last
      last = t
      n++
      if (dt > worst) worst = dt
      if (isSpeaking()) talk += dt
      if (t - t0 >= 1000) {
        const span = t - t0
        const one = { fps: Math.round((n * 1000) / span), worst: Math.round(worst), talk: Math.min(1, talk / span) }
        setSamples((s) => [...s, one].slice(-keep))
        n = 0
        worst = 0
        talk = 0
        t0 = t
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [keep])
  return samples
}
// Is the portfolio site answering? A plain request, repeated every 30 s; "no answer" also covers being offline.
const useSite = () => {
  const [site, setSite] = useState({ state: 'checking', ms: null })
  useEffect(() => {
    let live = true
    const check = () => {
      const t0 = performance.now()
      fetch(`${SITE}/favicon.ico`, { mode: 'no-cors', cache: 'no-store' })
        .then(() => live && setSite({ state: 'up', ms: Math.round(performance.now() - t0) }))
        .catch(() => live && setSite({ state: 'down', ms: null }))
    }
    check()
    const id = setInterval(check, 30000)
    return () => {
      live = false
      clearInterval(id)
    }
  }, [])
  return site
}
/** A small line chart of the last minute. */
const Spark = ({ values, max, colour, label }) => {
  const W = 240
  const H = 56
  const top = Math.max(max, ...values, 1)
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * W},${H - 2 - (v / top) * (H - 6)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role='img' aria-label={label} preserveAspectRatio='none' className='h-14 w-full'>
      {[0.25, 0.5, 0.75].map((g) => (
        <line key={g} x1='0' x2={W} y1={H * g} y2={H * g} stroke='rgba(255,255,255,.07)' strokeWidth='1' />
      ))}
      {values.length > 1 && <polyline points={pts} fill='none' stroke={colour} strokeWidth='2' strokeLinejoin='round' strokeLinecap='round' vectorEffect='non-scaling-stroke' />}
    </svg>
  )
}
const Tile = ({ name, value, unit, note, children }) => (
  <div className='flex flex-col rounded-xl bg-white/5 p-3'>
    <div className='text-[11px] uppercase tracking-widest text-slate-500'>{name}</div>
    <div className='mt-0.5 font-mono text-2xl font-bold text-white'>
      {value}
      {unit && <span className='ml-1 text-sm font-medium text-slate-400'>{unit}</span>}
    </div>
    {children}
    {note && <div className='mt-1 text-[11px] text-slate-500'>{note}</div>}
  </div>
)
const Lamp = ({ name, value, ok }) => (
  <div className='flex min-h-[36px] items-center gap-2.5 rounded-lg bg-white/5 px-3'>
    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${ok === false ? 'bg-rose-400' : ok === null ? 'bg-amber-300' : 'bg-emerald-400'}`} aria-hidden='true' />
    <span className='text-slate-400'>{name}</span>
    <span className='ml-auto text-right font-mono text-slate-100'>{value}</span>
  </div>
)
const upFor = () => {
  const s = Math.floor(performance.now() / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
const Status = ({ s }) => {
  useTick(1000)
  const samples = useSamples()
  const site = useSite()
  const now = samples[samples.length - 1] || { fps: 0, worst: 0, talk: 0 }
  const heap = performance.memory?.usedJSHeapSize // Chrome only
  const colombo = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Colombo', hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const talking = isSpeaking()
  return (
    <div className='h-full overflow-y-auto bg-[#080b12] p-3 text-[13px]'>
      <div className='grid gap-2' style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        <Tile name='Frames' value={now.fps} unit='/s' note='last 60 seconds'>
          <Spark values={samples.map((x) => x.fps)} max={60} colour='#34d399' label='Frames per second over the last minute' />
        </Tile>
        <Tile name='Slowest frame' value={now.worst} unit='ms' note='in each second'>
          <Spark values={samples.map((x) => x.worst)} max={50} colour='#fbbf24' label='Slowest frame in each second over the last minute' />
        </Tile>
        <Tile name='Assistant talking' value={Math.round(now.talk * 100)} unit='%' note='share of each second'>
          <Spark values={samples.map((x) => x.talk * 100)} max={100} colour='#38bdf8' label='How much of each second the assistant was speaking' />
        </Tile>
        <Tile name='Portfolio site' value={site.state === 'up' ? site.ms : site.state === 'down' ? '—' : '…'} unit={site.state === 'up' ? 'ms' : ''} note={site.state === 'up' ? 'answering · checked every 30 s' : site.state === 'down' ? 'no answer' : 'checking'}>
          <div className='mt-2 flex h-14 items-center'>
            <span className={`h-4 w-4 rounded-full ${site.state === 'up' ? 'bg-emerald-400' : site.state === 'down' ? 'bg-rose-400' : 'bg-amber-300'}`} aria-hidden='true' />
          </div>
        </Tile>
      </div>
      <div className='mt-2 grid gap-2' style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
        <Lamp name='Assistant' value={talking ? 'speaking' : 'idle'} ok={talking ? null : true} />
        <Lamp name='Voice' value={isMuted() ? 'muted' : voiceEngine() === 'kokoro' ? 'natural' : 'browser'} ok={!isMuted()} />
        <Lamp name='Room lights' value={s.lighting} ok={s.lighting === 'on' ? true : null} />
        <Lamp name='Outside' value={s.environment} ok={s.environment === 'day' ? true : null} />
        <Lamp name='On this page for' value={upFor()} />
        <Lamp name='Time in Colombo' value={colombo} />
        {heap ? <Lamp name='Page memory' value={`${Math.round(heap / 1048576)} MB`} /> : <Lamp name='Screen' value={`${window.innerWidth}×${window.innerHeight}`} />}
        <Lamp name='Shown in this room' value={`${PROJECTS.length} projects · ${MERGED.length} merged PRs`} />
      </div>
      <div className='mt-2 flex gap-2'>
        <button type='button' onClick={() => place.apply('setLighting', s.lighting === 'on' ? 'off' : 'on')} className='min-h-[44px] flex-1 rounded-lg bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20'>
          Lights {s.lighting === 'on' ? 'off' : 'on'}
        </button>
        <button type='button' onClick={() => place.apply('setEnvironment', s.environment === 'day' ? 'night' : 'day')} className='min-h-[44px] flex-1 rounded-lg bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20'>
          Make it {s.environment === 'day' ? 'night' : 'day'}
        </button>
      </div>
    </div>
  )
}

// --- Browser: my own site, on the computer ------------------------------------------------
const PLACES = [
  ['Portfolio', LINKS.portfolio, 'browser'],
  ['Projects', LINKS.projects, 'projects'],
  ['Open source', LINKS.oss, 'oss'],
  ['Career', LINKS.journey, 'status'],
  ['Resume', LINKS.resume, 'resume'],
]
const Browser = ({ arg, ask }) => {
  // null is the start page
  const [visits, setVisits] = useState({ list: [arg || null], at: 0 })
  const [again, setAgain] = useState(0)
  const [loading, setLoading] = useState(true)
  const url = visits.list[visits.at]
  const go = (to) => setVisits((v) => (v.list[v.at] === to ? v : { list: [...v.list.slice(0, v.at + 1), to].slice(-30), at: Math.min(v.at + 1, 29) }))
  const step = (n) => setVisits((v) => ({ ...v, at: v.at + n }))
  // another app sent a page here
  const first = useRef(true)
  useEffect(() => {
    if (first.current) first.current = false
    else if (arg) go(arg)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask])
  useEffect(() => setLoading(true), [url, again])
  const tool = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-300 disabled:opacity-30 disabled:hover:bg-transparent'
  return (
    <div className='flex h-full flex-col bg-slate-100 text-slate-800'>
      <div className='flex h-11 shrink-0 items-center gap-1 px-2 text-xs'>
        <button type='button' aria-label='Back' title='Back' disabled={visits.at === 0} onClick={() => step(-1)} className={tool}>
          <Back />
        </button>
        <button type='button' aria-label='Forward' title='Forward' disabled={visits.at === visits.list.length - 1} onClick={() => step(1)} className={tool}>
          <Forward />
        </button>
        <button type='button' aria-label='Reload' title='Reload' disabled={!url} onClick={() => setAgain((n) => n + 1)} className={tool}>
          <Reload />
        </button>
        <span className='mx-1 min-w-0 flex-1 truncate rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-slate-700'>{url ? url.replace('https://', '') : 'Start page'}</span>
        {url && (
          <a href={url} target='_blank' rel='noopener noreferrer' title='Open in a new tab' aria-label='Open this page in a new tab' className={tool}>
            <Outside />
          </a>
        )}
      </div>
      <nav aria-label='Bookmarks' className='flex shrink-0 gap-0.5 overflow-x-auto border-b border-slate-300 px-2 pb-1 text-xs'>
        {PLACES.map(([name, to, icon]) => (
          <button key={name} type='button' aria-current={to === url} onClick={() => go(to)} className={`flex min-h-[30px] shrink-0 items-center gap-1.5 rounded-md px-2 ${to === url ? 'bg-slate-300 font-semibold' : 'hover:bg-slate-200'}`}>
            <AppIcon id={icon} size={14} /> {name}
          </button>
        ))}
      </nav>
      <div className='relative min-h-0 flex-1 bg-white'>
        {!url && (
          <div className='h-full overflow-y-auto px-4 py-6'>
            <p className='text-center text-lg font-semibold text-slate-800'>Where to?</p>
            <ul className='mx-auto mt-4 flex max-w-md flex-wrap justify-center gap-2'>
              {PLACES.map(([name, to, icon]) => (
                <li key={name}>
                  <button type='button' onClick={() => go(to)} className='flex w-24 flex-col items-center gap-2 rounded-xl p-2.5 text-xs font-medium hover:bg-slate-100'>
                    <AppIcon id={icon} size={42} /> {name}
                  </button>
                </li>
              ))}
              {[
                ['GitHub', LINKS.github],
                ['LinkedIn', LINKS.linkedin],
              ].map(([name, href]) => (
                <li key={name}>
                  <a href={href} target='_blank' rel='noopener noreferrer' className='flex w-24 flex-col items-center gap-2 rounded-xl p-2.5 text-xs font-medium hover:bg-slate-100'>
                    <span className='flex h-[42px] w-[42px] items-center justify-center rounded-[10px] bg-slate-900'>
                      <Logo name={name} size={24} className={name === 'LinkedIn' ? '!fill-white' : ''} />
                    </span>
                    {name} ↗
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {url && loading && (
          <div role='status' className='absolute inset-x-0 top-0'>
            <div className='h-0.5 overflow-hidden bg-slate-200'>
              <div className='desk-loading h-full w-1/3 bg-cyan-600' />
            </div>
            <p className='pt-16 text-center text-sm text-slate-500'>Loading page…</p>
          </div>
        )}
        {url && <iframe key={`${url}${again}`} title={`Browser: ${url}`} src={url} onLoad={() => setLoading(false)} className='relative h-full w-full' />}
      </div>
    </div>
  )
}

// --- the desktop ------------------------------------------------------------------------
// Windows are kept as shares of the desktop's size, so they still fit when the page is resized.
const kept = {} // monitor → its windows, while the page is open
let nextKey = 1
const SIZE = { terminal: [0.58, 0.64], resume: [0.6, 0.86], projects: [0.62, 0.74], oss: [0.46, 0.68], status: [0.74, 0.84], files: [0.56, 0.66], browser: [0.78, 0.88] }
const between = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const newWindow = (id, arg, n) => {
  const [w, h] = SIZE[id]
  const step = (n % 5) * 0.035
  return { key: nextKey++, id, arg, w, h, x: between(0.13 + step, 0, 1 - w), y: between(0.05 + step, 0, 1 - h), max: false, min: false }
}

const Bar = ({ label, onClick, danger, children }) => (
  <button type='button' aria-label={label} title={label} onPointerDown={(e) => e.stopPropagation()} onClick={onClick} className={`flex h-full w-11 items-center justify-center text-sm text-slate-300 hover:text-white ${danger ? 'hover:bg-rose-600' : 'hover:bg-white/15'}`}>
    {children}
  </button>
)

const Window = ({ win, z, top, small, area, change, close, raise, snap, children }) => {
  const app = APPS.find((a) => a.id === win.id)
  const full = win.max || small
  const drag = useRef(null)
  const [moving, setMoving] = useState(false)
  // one handler for both: dragging the title bar moves the window, dragging the corner resizes it
  const start = (kind) => (e) => {
    if (small || (win.max && kind === 'size') || e.button) return
    e.preventDefault()
    e.stopPropagation()
    raise()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { kind, px: e.clientX, py: e.clientY, x: win.x, y: win.y, w: win.w, h: win.h, max: win.max }
    setMoving(true)
  }
  const move = (e) => {
    const d = drag.current
    const box = area.current?.getBoundingClientRect()
    if (!d || !box) return
    const dx = (e.clientX - d.px) / box.width
    const dy = (e.clientY - d.py) / box.height
    if (d.max) {
      // pulling a maximised window down brings it back to its own size, under the pointer
      if (Math.abs(e.clientX - d.px) + Math.abs(e.clientY - d.py) < 8) return
      const share = (d.px - box.left) / box.width
      Object.assign(d, { max: false, x: share - d.w * share, y: 0 })
      change({ max: false, x: d.x, y: 0 })
      return
    }
    // near an edge: offer to fill that half, or the whole screen at the top
    if (d.kind === 'move') {
      d.snap = e.clientX - box.left < 14 ? 'left' : box.right - e.clientX < 14 ? 'right' : e.clientY - box.top < 6 ? 'full' : null
      snap(d.snap)
    }
    // a window can hang over the edge, but its title bar always stays within reach
    if (d.kind === 'move') change({ x: between(d.x + dx, 0.12 - d.w, 0.88), y: between(d.y + dy, 0, 0.9) })
    else change({ w: between(d.w + dx, Math.min(1, 280 / box.width), 1), h: between(d.h + dy, Math.min(1, 180 / box.height), 1) })
  }
  const stop = () => {
    const to = drag.current?.snap
    if (to === 'full') change({ max: true, y: 0.04 })
    else if (to) change({ x: to === 'left' ? 0 : 0.5, y: 0, w: 0.5, h: 1 })
    if (to) snap(null)
    drag.current = null
    setMoving(false)
  }
  const hold = { onPointerMove: move, onPointerUp: stop, onPointerCancel: stop }
  return (
    <section
      role='group'
      aria-label={`${app.name} window`}
      onPointerDownCapture={raise}
      onFocusCapture={raise}
      className={`desk-open absolute flex flex-col overflow-hidden bg-[#0b0f17] ${full ? '' : 'rounded-[10px] border'} ${top ? 'border-white/25 shadow-[0_18px_50px_rgba(0,0,0,.55)]' : 'border-white/10 shadow-lg'}`}
      style={{
        display: win.min ? 'none' : undefined,
        zIndex: z,
        ...(full ? { inset: 0 } : { left: `${win.x * 100}%`, top: `${win.y * 100}%`, width: `${win.w * 100}%`, height: `${win.h * 100}%` }),
      }}
    >
      <header onPointerDown={start('move')} {...hold} onDoubleClick={() => !small && change({ max: !win.max })} className={`flex h-9 shrink-0 select-none items-center gap-2 pl-2.5 text-xs ${top ? 'bg-[#262d3a] text-white' : 'bg-[#1a1f29] text-slate-400'} ${small ? '' : 'touch-none'}`}>
        <AppIcon id={win.id} size={18} />
        <span className='truncate font-medium'>{TITLE[win.id]}</span>
        <span className='ml-auto flex h-full'>
          <Bar label={`Minimise ${app.name}`} onClick={() => change({ min: true })}>
            <svg viewBox='0 0 12 12' width='11' height='11' stroke='currentColor' aria-hidden='true'>
              <path d='M1.5 6h9' />
            </svg>
          </Bar>
          {!small && (
            <Bar label={win.max ? `Restore ${app.name}` : `Maximise ${app.name}`} onClick={() => change({ max: !win.max })}>
              <svg viewBox='0 0 12 12' width='11' height='11' fill='none' stroke='currentColor' aria-hidden='true'>{win.max ? <path d='M1.5 3.5h7v7h-7zM3.5 3.5v-2h7v7h-2' /> : <path d='M1.5 1.5h9v9h-9z' />}</svg>
            </Bar>
          )}
          <Bar label={`Close ${app.name}`} danger onClick={close}>
            <svg viewBox='0 0 12 12' width='11' height='11' stroke='currentColor' aria-hidden='true'>
              <path d='m1.5 1.5 9 9M10.5 1.5l-9 9' />
            </svg>
          </Bar>
        </span>
      </header>
      {/* a page inside a window would swallow the pointer, so it lets go while a window is being moved,
          and a window at the back is brought forward by the first click on it */}
      <div className={`min-h-0 flex-1 ${moving || !top ? '[&_iframe]:pointer-events-none' : ''}`}>{children}</div>
      {!full && <div onPointerDown={start('size')} {...hold} aria-hidden='true' className='absolute bottom-0 right-0 h-5 w-5 cursor-nwse-resize touch-none' style={{ background: 'linear-gradient(135deg, transparent 55%, rgba(255,255,255,.35) 55%, rgba(255,255,255,.35) 65%, transparent 65%, transparent 75%, rgba(255,255,255,.35) 75%, rgba(255,255,255,.35) 85%, transparent 85%)' }} />}
    </section>
  )
}

const usePage = () => {
  const read = () => [window.innerWidth, window.innerHeight]
  const [page, setPage] = useState(read)
  useEffect(() => {
    const on = () => setPage(read())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return page
}
const Clock = () => {
  useTick(5000)
  const now = new Date()
  return (
    <time className='shrink-0 px-2 text-right text-[11px] leading-tight text-white'>
      {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      <br />
      <span className='text-slate-300'>{now.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}</span>
    </time>
  )
}
/** On the wallpaper: the time in Colombo, and who owns this computer. */
const Widgets = ({ night }) => {
  useTick(5000)
  const zone = { timeZone: 'Asia/Colombo' }
  const now = new Date()
  return (
    <div className='pointer-events-none absolute right-8 top-7 text-right' style={{ color: night ? '#fff' : '#0b2a40' }}>
      <div className='text-6xl font-semibold tabular-nums tracking-tight'>{now.toLocaleTimeString('en-GB', { ...zone, hour: '2-digit', minute: '2-digit' })}</div>
      <div className='mt-1 text-sm font-medium'>{now.toLocaleDateString('en-GB', { ...zone, weekday: 'long', day: 'numeric', month: 'long' })}, Colombo</div>
    </div>
  )
}

/** Start: search, every app, and links. Typing finds apps, projects, resumes and links. */
const StartMenu = ({ openApp, leave, small }) => {
  const [q, setQ] = useState('')
  const field = useRef()
  useEffect(() => {
    if (!small) field.current?.focus({ preventScroll: true })
  }, [small])
  const open = (href) => () => (onSite(href) ? openApp('browser', href) : (window.open(href, '_blank', 'noopener,noreferrer'), openApp(null)))
  const everything = [
    ...APPS.map((a) => ({ name: a.name, kind: 'App', icon: <AppIcon id={a.id} size={26} />, run: () => openApp(a.id) })),
    ...PROJECTS.map((p) => ({ name: p, kind: 'Project', icon: <Logo name={projectTech(p)[0]} size={20} />, run: open(projectUrl(p)) })),
    ...RESUMES.map(([id, name]) => ({ name: `${name}${name.includes('CV') ? '' : ' resume'}`, kind: 'PDF', icon: <AppIcon id='resume' size={22} />, run: () => openApp('resume', id) })),
    { name: 'GitHub', kind: 'New tab ↗', icon: <Logo name='GitHub' size={20} />, run: open(LINKS.github) },
    { name: 'LinkedIn', kind: 'New tab ↗', icon: <Logo name='LinkedIn' size={20} />, run: open(LINKS.linkedin) },
  ]
  const want = q.trim().toLowerCase()
  const found = want ? everything.filter((x) => x.name.toLowerCase().includes(want)).slice(0, 8) : []
  return (
    <div role='dialog' aria-label='Start menu' onPointerDown={(e) => e.stopPropagation()} className='desk-rise absolute bottom-2 left-1/2 z-[90] flex max-h-[96%] w-[min(420px,96%)] -translate-x-1/2 flex-col rounded-2xl border border-white/15 bg-[#171c26]/95 text-slate-100 shadow-2xl backdrop-blur-xl'>
      <label className='m-3 mb-1 flex h-10 shrink-0 items-center gap-2 rounded-full border border-white/15 bg-black/25 px-3.5 text-slate-400 focus-within:border-cyan-300'>
        <Search />
        <input ref={field} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && found[0]?.run()} placeholder='Search apps, projects, resumes' aria-label='Search this computer' className='min-w-0 flex-1 bg-transparent text-[13px] text-white outline-none placeholder:text-slate-500' />
      </label>
      <div className='min-h-0 flex-1 overflow-y-auto p-2'>
        {want ? (
          <ul>
            {found.map((x) => (
              <li key={x.kind + x.name}>
                <button type='button' onClick={x.run} className='flex min-h-[40px] w-full items-center gap-3 rounded-lg px-2.5 text-left text-[13px] hover:bg-white/10'>
                  <span className='flex w-7 justify-center'>{x.icon}</span>
                  <span className='min-w-0 flex-1 truncate'>{x.name}</span>
                  <span className='text-xs text-slate-500'>{x.kind}</span>
                </button>
              </li>
            ))}
            {!found.length && <li className='p-4 text-center text-[13px] text-slate-400'>Nothing here by that name. Try “trading” or “resume”.</li>}
          </ul>
        ) : (
          <ul className='grid grid-cols-4 gap-1'>
            {APPS.map((a) => (
              <li key={a.id}>
                <button type='button' onClick={() => openApp(a.id)} className='flex w-full flex-col items-center gap-1.5 rounded-xl py-2.5 text-[11px] font-medium hover:bg-white/10'>
                  <AppIcon id={a.id} size={38} />
                  {a.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className='flex shrink-0 items-center gap-1 rounded-b-2xl border-t border-white/10 bg-black/20 px-3 py-2'>
        <span className='flex h-8 w-8 items-center justify-center rounded-full bg-cyan-300 text-xs font-bold text-slate-900'>HF</span>
        <span className='ml-1.5 min-w-0 flex-1 truncate text-xs font-semibold'>Harshana Fernando</span>
        {['GitHub', 'LinkedIn'].map((n) => (
          <a key={n} href={LINKS[n.toLowerCase()]} target='_blank' rel='noopener noreferrer' title={`${n} (new tab)`} className='flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10'>
            <Logo name={n} size={18} />
          </a>
        ))}
        <button type='button' onClick={leave} aria-label='Leave the computer' title='Leave the computer' className='flex h-9 w-9 items-center justify-center rounded-lg hover:bg-rose-600'>
          <Power />
        </button>
      </div>
    </div>
  )
}

export const Desk = ({ s }) => {
  const which = s.desk
  const [vw, vh] = usePage()
  const { w, h } = fit(screenFor(which, vw, vh), vw, vh, 40)
  const small = w < 620 // a phone: one window at a time, filling the screen
  const quick = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  // the windows, last one on top
  const [wins, setWins] = useState(() => {
    // what the monitor's own picture shows (lib/deskPaint.js) is what it starts with
    const first = which === 'centre' && s.centre === 'projects' ? 'projects' : START[which]
    const all = kept[which] || (first ? [{ ...newWindow(first, null, 0), max: true }] : [])
    if (!s.deskUrl) return all
    // a page was sent here from a book on the shelf
    const old = all.find((x) => x.id === 'browser')
    return [...all.filter((x) => x !== old), { ...(old || newWindow('browser', null, all.length)), key: nextKey++, arg: s.deskUrl, min: false }]
  })
  useEffect(() => {
    kept[which] = wins
  }, [which, wins])
  const raise = useCallback((key) => setWins((all) => (all[all.length - 1]?.key === key && !all[all.length - 1].min ? all : [...all.filter((x) => x.key !== key), ...all.filter((x) => x.key === key).map((x) => ({ ...x, min: false }))])), [])
  const change = (key, patch) => setWins((all) => all.map((x) => (x.key === key ? { ...x, ...patch } : x)))
  const shutWindow = (key) => setWins((all) => all.filter((x) => x.key !== key))
  const openApp = (id, arg = null) => {
    setMenu(false)
    setRight(null)
    if (!id) return
    track('room', { label: `Desktop · ${id}`, target: 'desktop' })
    setWins((all) => {
      const old = all.find((x) => x.id === id)
      const one = old ? { ...old, min: false, arg: arg ?? old.arg, ask: arg ? (old.ask || 0) + 1 : old.ask } : newWindow(id, arg, all.length)
      return [...all.filter((x) => x !== old), one]
    })
  }
  const showing = wins.filter((x) => !x.min)
  const topKey = showing[showing.length - 1]?.key
  const [menu, setMenu] = useState(false)
  const area = useRef()
  const [edge, setEdge] = useState(null) // where a dragged window would snap to
  const [right, setRight] = useState(null) // the right-click menu
  const night = s.environment === 'night'
  const toggle = {
    lights: () => place.apply('setLighting', s.lighting === 'on' ? 'off' : 'on'),
    day: () => place.apply('setEnvironment', night ? 'day' : 'night'),
  }

  // stepping back: the desktop fades from the glass, then the camera leaves
  const [leaving, setLeaving] = useState(false)
  const leave = () => {
    if (leaving) return
    setLeaving(true)
    setTimeout(() => place.desk.close(), quick ? 0 : 180)
  }
  const esc = useRef()
  esc.current = () => (menu ? setMenu(false) : right ? setRight(null) : leave())
  useEffect(() => {
    const key = (e) => e.key === 'Escape' && esc.current()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  // OnGlass moves this element; it is hidden until the camera is near
  const glass = useRef()
  useEffect(() => {
    surface.el = glass.current
    glass.current?.focus({ preventScroll: true })
    return () => {
      surface.el = null
    }
  }, [])

  const body = (win) => {
    const props = { openApp, close: () => shutWindow(win.key) }
    if (win.id === 'terminal') return <Terminal {...props} />
    if (win.id === 'resume') return <Resume key={win.arg || 'r'} arg={win.arg} />
    if (win.id === 'projects') return <Projects {...props} />
    if (win.id === 'oss') return <OpenSource {...props} />
    if (win.id === 'status') return <Status s={s} />
    if (win.id === 'files') return <Files {...props} small={small} />
    return <Browser arg={win.arg} ask={win.ask} />
  }
  // windows are drawn in a fixed order and stacked by z-index: moving one in the page would reload its content
  const drawn = [...wins].sort((a, b) => a.key - b.key)
  return (
    <div className='fixed inset-0 z-40 overflow-hidden' onClick={(e) => e.target === e.currentTarget && leave()}>
      <div ref={glass} tabIndex={-1} role='dialog' aria-modal='true' aria-label='Room computer' className='absolute left-0 top-0 overflow-hidden bg-[#070a12] outline-none' style={{ width: w, height: h, transformOrigin: '0 0', opacity: 0, visibility: 'hidden' }}>
        <div className='flex h-full flex-col' style={{ opacity: leaving ? 0 : 1, transition: 'opacity 180ms ease' }}>
          <div
            ref={area}
            className='relative min-h-0 flex-1 overflow-hidden'
            onPointerDown={() => {
              setMenu(false)
              setRight(null)
            }}
          >
            <div
              onContextMenu={(e) => {
                e.preventDefault()
                const box = area.current.getBoundingClientRect()
                setRight({ x: Math.min(e.clientX - box.left, box.width - 210), y: Math.min(e.clientY - box.top, box.height - 190) })
              }}
              className='absolute inset-0'
            >
              <Wallpaper night={night} />
              {w > 760 && h > 400 && <Widgets night={night} />}
              <ul className={small ? 'relative grid grid-cols-3 justify-items-center gap-y-2 p-3' : 'relative flex h-full flex-col flex-wrap content-start gap-1 p-2.5'}>
                {APPS.map((a) => (
                  <li key={a.id}>
                    <button type='button' onClick={() => openApp(a.id)} className='flex w-[88px] flex-col items-center gap-1 rounded-lg px-1 py-2 hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white'>
                      <AppIcon id={a.id} size={46} />
                      <span className='text-center text-xs font-semibold text-white' style={{ textShadow: '0 1px 2px rgba(0,0,0,.9), 0 0 8px rgba(0,0,0,.55)' }}>
                        {a.name}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {edge && <div aria-hidden='true' className='absolute inset-y-1.5 z-[80] rounded-xl border-2 border-white/60 bg-white/20' style={{ left: edge === 'right' ? '50.4%' : '0.4%', right: edge === 'left' ? '50.4%' : '0.4%' }} />}
            {right && (
              <div role='menu' aria-label='Desktop menu' onPointerDown={(e) => e.stopPropagation()} className='desk-open absolute z-[90] w-[200px] rounded-lg border border-white/15 bg-[#1b212c] p-1 text-xs text-slate-100 shadow-2xl' style={{ left: right.x, top: right.y }}>
                {[
                  ['Open terminal', () => openApp('terminal')],
                  [night ? 'Make it day' : 'Make it night', toggle.day],
                  [s.lighting === 'on' ? 'Turn the room lights off' : 'Turn the room lights on', toggle.lights],
                  ['Close all windows', () => setWins([])],
                  ['Leave the computer', leave],
                ].map(([name, run]) => (
                  <button
                    key={name}
                    type='button'
                    role='menuitem'
                    onClick={() => {
                      setRight(null)
                      run()
                    }}
                    className='flex min-h-[34px] w-full items-center rounded-md px-2.5 text-left hover:bg-white/10'
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
            {drawn.map((win) => (
              <Window key={win.key} win={win} z={10 + wins.indexOf(win)} top={win.key === topKey} small={small} area={area} change={(patch) => change(win.key, patch)} close={() => shutWindow(win.key)} raise={() => !win.min && raise(win.key)} snap={setEdge}>
                {body(win)}
              </Window>
            ))}
            {menu && <StartMenu openApp={openApp} leave={leave} small={small} />}
          </div>
          {/* taskbar: start, the apps (a line under the open ones; click to bring forward or minimise), the room's switches, the clock */}
          <nav aria-label='Taskbar' className='relative z-[95] flex h-12 shrink-0 items-center border-t border-white/10 bg-[#121823] px-1 text-white'>
            {!small && <div className='flex-1' />}
            <div className='flex min-w-0 items-center gap-0.5 overflow-x-auto'>
              <button type='button' aria-label='Start' title='Start' aria-expanded={menu} onClick={() => setMenu((v) => !v)} className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${menu ? 'bg-white/20' : 'hover:bg-white/10'}`}>
                <StartMark />
              </button>
              {APPS.filter((a) => !small || wins.some((x) => x.id === a.id)).map((a) => {
                const win = wins.find((x) => x.id === a.id)
                const front = !!win && win.key === topKey
                return (
                  <button key={a.id} type='button' aria-label={a.name} title={a.name} aria-pressed={front} data-open={win ? '' : undefined} onClick={() => (!win ? openApp(a.id) : front ? change(win.key, { min: true }) : raise(win.key))} className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${front ? 'bg-white/15' : 'hover:bg-white/10'}`}>
                    <AppIcon id={a.id} size={26} />
                    {win && <span aria-hidden='true' className={`absolute bottom-0 h-[3px] rounded-full ${front ? 'w-5 bg-cyan-300' : 'w-2 bg-slate-400'}`} />}
                  </button>
                )
              })}
            </div>
            <div className='flex flex-1 items-center justify-end'>
              <button type='button' role='switch' aria-checked={s.lighting === 'on'} aria-label='Room lights' title={`Room lights: ${s.lighting}`} onClick={toggle.lights} className={`flex h-10 w-9 items-center justify-center rounded-lg hover:bg-white/10 ${s.lighting === 'on' ? 'text-amber-300' : 'text-slate-400'}`}>
                <Bulb />
              </button>
              <button type='button' aria-label={night ? 'Make it day' : 'Make it night'} title={night ? 'Make it day' : 'Make it night'} onClick={toggle.day} className='flex h-10 w-9 items-center justify-center rounded-lg text-slate-200 hover:bg-white/10'>
                {night ? <Moon /> : <Sun />}
              </button>
              <Clock />
            </div>
          </nav>
        </div>
      </div>
      <button type='button' onClick={leave} className='fixed left-1/2 -translate-x-1/2 rounded-full border border-white/20 px-4 text-xs font-semibold text-white shadow-lg' style={{ background: '#111722', bottom: Math.max(5, vh * 0.012), minHeight: 36 }}>
        ← Back to the room
      </button>
    </div>
  )
}
