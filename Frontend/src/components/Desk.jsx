// The room's computer, opened by clicking one of its three screens. The camera
// flies up to the screen and this window appears over it, shaped like that
// screen: the centre one is a desktop with apps, the portrait one opens on the
// projects, the wall one is a status monitor. It is ordinary page content, so
// text is sharp, links are real links and the keyboard works.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ghostFor, runShell, TRY } from '../lib/deskShell'
import { place } from '../lib/place'
import { LINKS, MERGED, PROJECTS, RESUMES, resumeUrl, SITE } from '../lib/roomData'
import { track } from '../lib/track'
import { isMuted, isSpeaking, voiceEngine } from '../lib/voice'

const TONE = { text: 'text-slate-200', head: 'text-sky-300', dim: 'text-slate-500', link: 'text-emerald-300', good: 'text-emerald-400', bad: 'text-rose-400', warn: 'text-amber-300' }
const APPS = [
  { id: 'terminal', name: 'Terminal', glyph: '>_', tint: '#0f172a' },
  { id: 'resume', name: 'resume.pdf', glyph: 'PDF', tint: '#7f1d1d' },
  { id: 'projects', name: 'Projects', glyph: '{ }', tint: '#1e3a8a' },
  { id: 'oss', name: 'Open source', glyph: 'PR', tint: '#14532d' },
  { id: 'status', name: 'Monitor', glyph: 'SYS', tint: '#3b0764' },
  { id: 'files', name: 'Files', glyph: '▤', tint: '#78350f' },
]
const START = { centre: null, portrait: 'files', wall: 'status' }
const SHAPE = {
  centre: 'max-w-5xl h-[min(78vh,640px)]',
  portrait: 'max-w-md h-[min(88vh,780px)]',
  wall: 'max-w-5xl h-[min(74vh,560px)]',
}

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
    if (a?.open) window.open(a.open, '_blank', 'noopener,noreferrer')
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
            <a key={i} href={l.href} target='_blank' rel='noopener noreferrer' className={`block whitespace-pre-wrap break-words hover:bg-white/5 hover:underline ${TONE[l.c] || TONE.text}`}>
              {l.t} ↗
            </a>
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

// --- resume.pdf ---------------------------------------------------------------
const Resume = ({ arg }) => {
  const [id, setId] = useState(RESUMES.some(([r]) => r === arg) ? arg : 'general')
  const url = resumeUrl(id)
  return (
    <div className='flex h-full flex-col bg-slate-900 sm:flex-row'>
      <div className='flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 p-2 sm:w-44 sm:flex-col sm:border-b-0 sm:border-r' role='tablist' aria-label='Resume version'>
        {RESUMES.map(([r, name]) => (
          <button key={r} type='button' role='tab' aria-selected={r === id} onClick={() => setId(r)} className={`min-h-[40px] shrink-0 rounded-lg px-3 text-left text-xs font-semibold ${r === id ? 'bg-white text-slate-900' : 'text-slate-300 hover:bg-white/10'}`}>
            {name}
          </button>
        ))}
        <a href={url} target='_blank' rel='noopener noreferrer' onClick={() => track('room', { label: `Resume · ${id}`, target: url })} className='flex min-h-[40px] shrink-0 items-center rounded-lg bg-cyan-300 px-3 text-xs font-bold text-slate-900 sm:mt-auto'>
          Open in a new tab ↗
        </a>
      </div>
      {/* the PDF itself; a phone browser may show only a download prompt, so the button above always works */}
      <iframe key={id} title={`${id} resume`} src={`${url}#view=FitH`} className='min-h-0 w-full flex-1 bg-slate-700' />
    </div>
  )
}

// --- Projects, as files in an editor ---------------------------------------------
const Projects = () => (
  <div className='flex h-full flex-col bg-[#0d1117] font-mono text-[13px]'>
    <div className='border-b border-white/10 px-3 py-2 text-slate-400'>~/projects</div>
    <ol className='min-h-0 flex-1 overflow-y-auto p-2'>
      {PROJECTS.map((p, i) => (
        <li key={p}>
          <a href={LINKS.projects} target='_blank' rel='noopener noreferrer' onClick={() => track('room', { label: `Project · ${p.slice(0, 30)}`, target: LINKS.projects })} className='flex min-h-[44px] items-center gap-3 rounded-lg px-2 text-slate-200 hover:bg-white/5'>
            <span className='w-6 text-right text-slate-600'>{i + 1}</span>
            <span className='text-sky-300'>{p}</span>
            <span className='ml-auto text-slate-500'>↗</span>
          </a>
        </li>
      ))}
    </ol>
    <a href={LINKS.projects} target='_blank' rel='noopener noreferrer' className='border-t border-white/10 px-3 py-2.5 text-emerald-300 hover:bg-white/5'>
      All projects, with code and write-ups, on the portfolio ↗
    </a>
  </div>
)

const OpenSource = () => (
  <div className='flex h-full flex-col bg-[#0d1117] text-[13px]'>
    <div className='border-b border-white/10 px-3 py-2 font-mono text-slate-400'>merged pull requests</div>
    <ul className='min-h-0 flex-1 overflow-y-auto p-2'>
      {MERGED.map(([project, what]) => (
        <li key={project}>
          <a href={LINKS.oss} target='_blank' rel='noopener noreferrer' className='flex min-h-[44px] items-center gap-3 rounded-lg px-2 hover:bg-white/5'>
            <span className='h-2.5 w-2.5 shrink-0 rounded-full bg-violet-400' aria-hidden='true' />
            <span className='w-24 shrink-0 font-mono text-sky-300'>{project}</span>
            <span className='text-slate-200'>{what}</span>
          </a>
        </li>
      ))}
    </ul>
    <a href={LINKS.oss} target='_blank' rel='noopener noreferrer' className='border-t border-white/10 px-3 py-2.5 text-emerald-300 hover:bg-white/5'>
      The story behind each one ↗
    </a>
  </div>
)

// --- Files: everything in one list (the portrait screen opens here) -----------------
const Group = ({ title, children }) => (
  <section className='mb-3'>
    <h3 className='px-2 pb-1 font-mono text-[11px] uppercase tracking-widest text-slate-500'>{title}</h3>
    <ul>{children}</ul>
  </section>
)
const Item = ({ href, onClick, icon, tone = 'text-slate-200', children }) => {
  const cls = `flex min-h-[44px] w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-white/5 ${tone}`
  const inner = (
    <>
      <span className='w-6 shrink-0 text-center font-mono text-[11px] text-slate-500'>{icon}</span>
      <span className='min-w-0 flex-1'>{children}</span>
      <span className='text-slate-600'>{href ? '↗' : '›'}</span>
    </>
  )
  return (
    <li>
      {href ? (
        <a href={href} target='_blank' rel='noopener noreferrer' className={cls}>
          {inner}
        </a>
      ) : (
        <button type='button' onClick={onClick} className={cls}>
          {inner}
        </button>
      )}
    </li>
  )
}
const Files = ({ openApp }) => (
  <div className='h-full overflow-y-auto bg-[#0d1117] p-2 text-[13px]'>
    <Group title='Projects'>
      {PROJECTS.map((p) => (
        <Item key={p} href={LINKS.projects} icon='{}' tone='text-sky-300'>
          {p}
        </Item>
      ))}
    </Group>
    <Group title='Open source, merged'>
      {MERGED.map(([project, what]) => (
        <Item key={project} href={LINKS.oss} icon='PR'>
          <span className='font-mono text-violet-300'>{project}</span> <span className='text-slate-300'>{what}</span>
        </Item>
      ))}
    </Group>
    <Group title='Resume'>
      {RESUMES.map(([id, name]) => (
        <Item key={id} onClick={() => openApp('resume', id)} icon='PDF'>
          {name} resume
        </Item>
      ))}
    </Group>
    <Group title='Links'>
      <Item href={LINKS.github} icon='git'>
        GitHub
      </Item>
      <Item href={LINKS.linkedin} icon='in'>
        LinkedIn
      </Item>
      <Item href={LINKS.portfolio} icon='www'>
        Portfolio
      </Item>
      <Item href={LINKS.journey} icon='log'>
        Career as a git log
      </Item>
    </Group>
  </div>
)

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
      <div className='grid grid-cols-2 gap-2 lg:grid-cols-4'>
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
      <div className='mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4'>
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

// --- the window -----------------------------------------------------------------
export const Desk = ({ s }) => {
  const which = s.desk
  const [app, setApp] = useState(START[which] ?? null)
  const [arg, setArg] = useState(null)
  const [shown, setShown] = useState(false)
  const frame = useRef()
  // appear once the camera has had a moment to reach the screen
  useEffect(() => {
    const quick = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const t = setTimeout(() => setShown(true), quick ? 0 : 420)
    return () => clearTimeout(t)
  }, [])
  // closing: the window eases away first, then the camera pulls back
  const [leaving, setLeaving] = useState(false)
  const shut = () => {
    if (leaving) return
    setLeaving(true)
    setTimeout(() => place.desk.close(), window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 200)
  }
  const shutRef = useRef(shut)
  shutRef.current = shut
  useEffect(() => {
    const key = (e) => e.key === 'Escape' && shutRef.current()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    if (shown) frame.current?.focus({ preventScroll: true })
  }, [shown])
  const open = shown && !leaving
  const openApp = (id, a = null) => {
    track('room', { label: `Desktop · ${id}`, target: 'desktop' })
    setArg(a)
    setApp(id)
  }
  const title = useMemo(() => APPS.find((a) => a.id === app)?.name || 'Desktop', [app])
  const clock = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return (
    <div className='fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-8' style={{ background: 'rgba(3,6,12,.72)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', opacity: open ? 1 : 0, transition: 'opacity 260ms ease' }} onClick={(e) => e.target === e.currentTarget && shut()}>
      <section ref={frame} tabIndex={-1} role='dialog' aria-modal='true' aria-label={`Room computer: ${title}`} style={{ transform: open ? 'none' : 'translateY(14px) scale(0.96)' }} className={`room-window flex w-full flex-col overflow-hidden rounded-2xl border-[6px] border-[#14171d] bg-[#0b0f17] shadow-2xl outline-none ${SHAPE[which] || SHAPE.centre}`}>
        {/* top bar */}
        <header className='flex h-10 shrink-0 items-center gap-2 border-b border-white/10 bg-[#11151d] px-2 text-xs text-slate-300'>
          <button type='button' onClick={() => setApp(null)} disabled={!app} className='flex h-8 items-center gap-1.5 rounded-md px-2 font-semibold hover:bg-white/10 disabled:opacity-40' title='All apps'>
            <span aria-hidden='true'>▦</span> Desktop
          </button>
          <span className='truncate font-mono text-slate-400'>{app ? title : 'harshana@room'}</span>
          <span className='ml-auto hidden font-mono text-slate-500 sm:inline'>{clock}</span>
          <button type='button' onClick={shut} aria-label='Close the computer' className='ml-auto flex h-9 w-9 items-center justify-center rounded-md text-base hover:bg-rose-500/80 hover:text-white sm:ml-0'>
            ×
          </button>
        </header>
        {/* each app eases in when it is opened */}
        <div key={app || 'desktop'} className='room-swap min-h-0 flex-1'>
          {app === 'terminal' && <Terminal openApp={openApp} close={() => setApp(null)} />}
          {app === 'resume' && <Resume key={arg || 'r'} arg={arg} />}
          {app === 'projects' && <Projects />}
          {app === 'oss' && <OpenSource />}
          {app === 'status' && <Status s={s} />}
          {app === 'files' && <Files openApp={openApp} />}
          {!app && (
            <div className='h-full overflow-y-auto p-4' style={{ background: 'radial-gradient(120% 90% at 20% 10%, #16324a 0%, #0c1524 45%, #070a12 100%)' }}>
              <ul className='grid grid-cols-3 gap-3 sm:grid-cols-6'>
                {APPS.map((a) => (
                  <li key={a.id}>
                    <button type='button' onClick={() => openApp(a.id)} className='group flex w-full flex-col items-center gap-2 rounded-xl p-2 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white'>
                      <span className='flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 font-mono text-sm font-bold text-white shadow-lg transition group-hover:scale-105' style={{ background: a.tint }}>
                        {a.glyph}
                      </span>
                      <span className='text-center text-[11px] font-medium text-slate-200'>{a.name}</span>
                    </button>
                  </li>
                ))}
                <li>
                  <a href={LINKS.github} target='_blank' rel='noopener noreferrer' className='group flex w-full flex-col items-center gap-2 rounded-xl p-2 hover:bg-white/10'>
                    <span className='flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-black font-mono text-sm font-bold text-white shadow-lg transition group-hover:scale-105'>git</span>
                    <span className='text-center text-[11px] font-medium text-slate-200'>GitHub ↗</span>
                  </a>
                </li>
              </ul>
            </div>
          )}
        </div>
        {/* dock: jump between apps */}
        <nav aria-label='Apps' className='flex h-11 shrink-0 items-center justify-center gap-1 border-t border-white/10 bg-[#11151d]'>
          {APPS.map((a) => (
            <button key={a.id} type='button' onClick={() => openApp(a.id)} aria-current={app === a.id} title={a.name} className={`flex h-9 min-w-[44px] items-center justify-center rounded-lg px-2 font-mono text-[11px] font-bold text-white ${app === a.id ? 'bg-white/20' : 'hover:bg-white/10'}`}>
              {a.glyph}
            </button>
          ))}
        </nav>
      </section>
    </div>
  )
}
