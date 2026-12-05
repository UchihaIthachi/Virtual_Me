// Lab: the FIX order lifecycle simulation. The engine (lib/sim/fixLifecycle.js)
// is pure; this component plays it. With narration on, the avatar says each step
// and the next one starts when it has finished talking; with narration off the
// steps run on a timer.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useChat } from '../../hooks/useChat'
import { NODES, canInjectOutage, injectOutage, scenario, stateAfter } from '../../lib/sim/fixLifecycle'
import { track } from '../../lib/track'

const STATUS = {
  up: 'bg-emerald-400',
  down: 'bg-rose-500 animate-pulse',
}

export function SimPanel({ big }) {
  const { say, idle, stop } = useChat()
  const [failure, setFailure] = useState('normal') // chosen before Play
  const [steps, setSteps] = useState(() => scenario('normal'))
  const [count, setCount] = useState(0) // steps already run
  const [playing, setPlaying] = useState(false)
  const [narrate, setNarrate] = useState(true)
  const waiting = useRef(false) // a narrated step is being spoken
  const log = useRef(null)

  const state = useMemo(() => stateAfter(steps, count), [steps, count])
  const last = count > 0 ? steps[count - 1] : null
  const finished = count >= steps.length

  const runStep = () => {
    if (count >= steps.length) return
    const step = steps[count]
    setCount((c) => c + 1)
    if (narrate) {
      waiting.current = true
      say({ text: step.narration, facialExpression: step.id === 'down' || step.id === 'disconnect' ? 'surprised' : step.id === 'fill' ? 'proud' : 'confident', animation: 'idle', gesture: step.id === 'fill' ? 'nod' : undefined }, { record: false })
    }
  }

  // play loop: narrated steps wait for the avatar to finish; silent ones use a timer
  useEffect(() => {
    if (!playing) return undefined
    if (finished) {
      setPlaying(false)
      return undefined
    }
    if (narrate) {
      if (waiting.current && !idle) return undefined
      waiting.current = false
      const t = setTimeout(runStep, 350)
      return () => clearTimeout(t)
    }
    const t = setTimeout(runStep, 1100)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, idle, count, narrate, finished])

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' })
  }, [count])

  const reset = (name = failure) => {
    stop()
    waiting.current = false
    setPlaying(false)
    setFailure(name)
    setSteps(scenario(name))
    setCount(0)
  }
  const play = () => {
    if (finished) reset()
    track('vm_action', { label: `Lab · play · ${failure}` })
    setPlaying(true)
  }
  const outageNow = () => {
    track('vm_action', { label: 'Lab · inject outage' })
    setSteps((s) => injectOutage(s, count - 1))
    setFailure('outage')
  }

  const exchangeUp = state.exchange === 'up'
  const lights = { Client: 'up', Gateway: state.session === 'up' ? 'up' : 'down', Exchange: exchangeUp ? 'up' : 'down' }

  return (
    <div className='flex min-h-0 flex-col gap-3'>
      {/* the three parts and what's moving between them */}
      <div className='grid grid-cols-3 gap-2'>
        {NODES.map((n) => {
          const active = last && (last.from === n || last.to === n)
          return (
            <div key={n} className={`rounded-xl border px-2 py-2 text-center transition ${active ? 'border-emerald-300/60 bg-emerald-400/10' : 'border-white/10 bg-white/[0.04]'}`}>
              <div className='flex items-center justify-center gap-1.5 text-[13px] font-semibold'>
                <span className={`h-2 w-2 rounded-full ${STATUS[lights[n]]}`} aria-hidden />
                {n}
              </div>
              <div className='mt-0.5 text-[10px] text-white/50'>{n === 'Gateway' ? `Order: ${state.order}` : n === 'Exchange' ? (exchangeUp ? 'Online' : 'Not responding') : `Filled ${state.filled}/500`}</div>
            </div>
          )
        })}
      </div>

      {/* event log */}
      <ol ref={log} className={`vm-scroll min-h-0 space-y-1 overflow-y-auto rounded-xl bg-black/25 p-2 font-mono text-[11px] leading-snug ${big ? 'max-h-[46vh]' : 'max-h-[180px]'}`} aria-live='polite'>
        {count === 0 && <li className='text-white/45'>Press Play to send an order. Choose “Exchange outage” to see what happens when the exchange stops answering.</li>}
        {steps.slice(0, count).map((s, i) => (
          <li key={`${s.id}-${i}`} className={i === count - 1 ? 'text-white' : 'text-white/55'} style={i === count - 1 ? { animation: 'vm-in .3s ease-out' } : undefined}>
            <span className='text-emerald-300/80'>{s.from === s.to ? s.from : `${s.from} → ${s.to}`}</span> {s.msg}
          </li>
        ))}
      </ol>

      {/* controls */}
      <div className='flex flex-wrap items-center gap-2'>
        <button onClick={playing ? () => setPlaying(false) : play} className='rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-slate-900 hover:bg-white/90'>
          {playing ? 'Pause' : finished ? 'Replay' : count ? 'Resume' : 'Play'}
        </button>
        <button onClick={runStep} disabled={playing || finished} className='rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20 disabled:opacity-40'>
          Step
        </button>
        <button onClick={() => reset()} className='rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20'>
          Reset
        </button>
        {canInjectOutage(steps, count - 1) && count > 0 ? (
          <button onClick={outageNow} className='rounded-full bg-rose-500/80 px-3 py-1.5 text-xs font-semibold hover:bg-rose-500'>
            Inject outage now
          </button>
        ) : (
          count === 0 && (
            <div role='radiogroup' aria-label='Scenario' className='flex rounded-full bg-white/5 p-0.5 text-[11px]'>
              {[
                ['normal', 'Normal'],
                ['outage', 'Exchange outage'],
              ].map(([id, label]) => (
                <button key={id} role='radio' aria-checked={failure === id} onClick={() => reset(id)} className={`rounded-full px-2.5 py-1 font-semibold ${failure === id ? 'bg-white text-slate-900' : 'text-white/70'}`}>
                  {label}
                </button>
              ))}
            </div>
          )
        )}
        <label className='ml-auto flex items-center gap-1.5 text-[11px] text-white/60'>
          <input type='checkbox' checked={narrate} onChange={(e) => setNarrate(e.target.checked)} className='accent-emerald-400' />
          Narrate
        </label>
      </div>
    </div>
  )
}
