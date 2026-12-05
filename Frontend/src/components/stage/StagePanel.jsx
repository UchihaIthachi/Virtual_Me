// The stage: one panel area beside the avatar (Stage 3). Shows the current panel
// (from the agent) or the Lab simulation, a history tray of every panel in this
// conversation, and a full-screen view where the avatar shrinks to a bubble.

import { useChat } from '../../hooks/useChat'
import { DisplayBody, badgeFor, describeDisplay } from '../DisplayCard'
import { SimPanel } from './SimPanel'
import { track } from '../../lib/track'

const TRADING = /\b(fix|order|exchange|gateway|broker|trade|trading)\b/i

// The question "Explain this" sends: the panel's own text, so the agent knows what is on screen.
export function explainQuestion(d) {
  return `Explain this ${d.type} in simple words. ${describeDisplay(d)}`.slice(0, 480)
}

const TYPE_ICON = { steps: '☰', timeline: '◷', stat: '#', diagram: '⇄', chart: '▥' }

export function StagePanel({ compact }) {
  const { display, setDisplay, panels, mode, setMode, stageFull, setStageFull, chat } = useChat()
  const lab = mode === 'lab'
  if (!lab && !display && !(mode === 'explain' && !compact)) return null

  const title = lab ? 'FIX order lifecycle' : display ? display.title : 'Explain mode'
  const badge = lab ? { text: 'Simulation', cls: 'bg-violet-400/15 text-violet-200' } : display ? badgeFor(display.provenance) : null

  const frame = stageFull
    ? 'fixed inset-x-3 top-3 bottom-3 z-40 sm:inset-x-[8%] sm:top-[6%] sm:bottom-[6%]'
    : compact
      ? 'absolute left-2.5 right-2.5 top-[64px] z-10 max-h-[46dvh]'
      : 'absolute right-6 top-[92px] z-10 w-[360px] max-h-[calc(100vh-300px)]'

  return (
    <section aria-label={lab ? 'FIX order lifecycle simulation' : display ? describeDisplay(display) : 'Explain mode'} className={`glass pointer-events-auto flex flex-col rounded-2xl p-4 text-white ${frame}`} style={{ animation: 'vm-in .35s ease-out' }}>
      <div className='mb-3 flex items-start justify-between gap-3'>
        <div className='min-w-0'>
          <p className='truncate font-display text-[15px] font-semibold leading-tight'>{title}</p>
          {badge && <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${badge.cls}`}>{badge.text}</span>}
        </div>
        <div className='-mr-1 -mt-1 flex shrink-0 items-center'>
          {(lab || display) && (
            <button onClick={() => setStageFull(!stageFull)} aria-label={stageFull ? 'Exit full screen' : 'Full screen'} title={stageFull ? 'Exit full screen' : 'Full screen'} className='grid h-8 w-8 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white'>
              {stageFull ? '⤡' : '⤢'}
            </button>
          )}
          <button
            onClick={() => (lab ? setMode('talk') : setDisplay(null))}
            aria-label={lab ? 'Close the Lab' : 'Close panel'}
            className='grid h-8 w-8 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white'
          >
            ×
          </button>
        </div>
      </div>

      <div className='vm-scroll min-h-0 flex-1 overflow-y-auto'>
        {lab ? (
          <SimPanel big={stageFull} />
        ) : display ? (
          <div className={stageFull ? 'stage-big mx-auto max-w-2xl py-4 sm:py-10' : ''}>
            <DisplayBody display={display} big={stageFull} />
          </div>
        ) : (
          <p className='text-sm text-white/60'>Ask me how something works, or for his timeline: diagrams and steps appear here while I explain.</p>
        )}
      </div>

      {/* next steps for this panel */}
      {!lab && display && (
        <div className='mt-3 flex flex-wrap gap-1.5'>
          <button
            onClick={() => {
              const d = display
              track('vm_panel', { label: 'explain' })
              chat(explainQuestion(d), 'panel')
              setDisplay(d) // asking clears the stage; keep this panel up while he explains it
            }}
            className='rounded-full bg-white/[0.08] px-3 py-1.5 text-[11px] font-semibold text-white/85 hover:bg-white/15'
          >
            Explain this
          </button>
          {display.type === 'diagram' && TRADING.test(describeDisplay(display)) && (
            <button
              onClick={() => {
                track('vm_panel', { label: 'simulate' })
                setMode('lab')
              }}
              className='rounded-full bg-violet-400/15 px-3 py-1.5 text-[11px] font-semibold text-violet-100 hover:bg-violet-400/25'
            >
              Simulate an exchange outage
            </button>
          )}
        </div>
      )}

      {/* history tray: every panel from this conversation */}
      {!lab && panels.length > 1 && (
        <div className='mt-3 border-t border-white/10 pt-2'>
          <p className='mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-white/40'>Earlier in this chat</p>
          <div className='vm-scroll flex gap-1.5 overflow-x-auto'>
            {panels.map((p) => {
              const on = display && `${display.type}:${display.title}` === p.key
              return (
                <button key={p.key} onClick={() => setDisplay(p.display)} aria-pressed={on} title={p.display.title} className={`flex max-w-[150px] shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] ${on ? 'bg-white text-slate-900' : 'bg-white/[0.06] text-white/75 hover:bg-white/10'}`}>
                  <span aria-hidden>{TYPE_ICON[p.display.type] || '▢'}</span>
                  <span className='truncate'>{p.display.title}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
