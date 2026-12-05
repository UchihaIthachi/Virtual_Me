// A small panel the agent can put on screen while it talks (Stage 2 preview of
// the Stage 3 "stage panels"). Renders ONLY validated, data-only specs from the
// server (steps / stat / timeline / diagram): no HTML, no links, no code.

import { lazy, Suspense } from 'react'

// heavy renderers load only when such a panel appears
const MermaidDiagram = lazy(() => import('./stage/MermaidDiagram').then((m) => ({ default: m.MermaidDiagram })))
const EChart = lazy(() => import('./stage/EChart').then((m) => ({ default: m.EChart })))

const BADGE = {
  portfolio_fact: { text: 'From his portfolio', cls: 'bg-emerald-400/15 text-emerald-200' },
  explanation: { text: 'Explanation', cls: 'bg-sky-400/15 text-sky-200' },
  unknown: { text: 'Not in his portfolio', cls: 'bg-amber-400/15 text-amber-200' },
}

function Steps({ items }) {
  return (
    <ol className='space-y-1.5'>
      {items.map((x, i) => (
        <li key={i} className='flex gap-2.5 text-sm' style={{ animation: `vm-in .35s ease-out ${i * 0.12}s both` }}>
          <span className='grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/10 font-mono text-[11px]'>{i + 1}</span>
          <span className='text-white/85'>{x}</span>
        </li>
      ))}
    </ol>
  )
}

function Timeline({ items }) {
  return (
    <ul className='relative space-y-2 border-l border-white/15 pl-4'>
      {items.map((x, i) => (
        <li key={i} className='relative text-sm' style={{ animation: `vm-in .35s ease-out ${i * 0.12}s both` }}>
          <span className='absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-emerald-400' />
          <span className='mr-2 font-mono text-[11px] text-emerald-200/90'>{x.when}</span>
          <span className='text-white/85'>{x.what}</span>
        </li>
      ))}
    </ul>
  )
}

function Stat({ value, label }) {
  return (
    <div className='py-1'>
      <p className='font-display text-4xl font-bold tracking-tight text-white' style={{ animation: 'vm-in .4s ease-out' }}>{value}</p>
      <p className='mt-1 text-sm text-white/70'>{label}</p>
    </div>
  )
}

// boxes in a row/column with labelled arrows (the agent only sends names and links)
function Diagram({ nodes, edges }) {
  const order = []
  const seen = new Set()
  const visit = (n) => {
    if (seen.has(n)) return
    seen.add(n)
    order.push(n)
    edges.filter((e) => e.from === n).forEach((e) => visit(e.to))
  }
  nodes.filter((n) => !edges.some((e) => e.to === n)).forEach(visit)
  nodes.forEach(visit)
  return (
    <div className='flex flex-col items-stretch gap-1'>
      {order.map((n, i) => {
        const out = edges.find((e) => e.from === n && order[i + 1] === e.to)
        return (
          <div key={n} style={{ animation: `vm-in .35s ease-out ${i * 0.15}s both` }}>
            <div className='rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-center text-sm font-semibold text-white'>{n}</div>
            {i < order.length - 1 && (
              <div className='flex items-center justify-center gap-1.5 py-0.5 text-[11px] text-white/55'>
                <span aria-hidden>↓</span>
                {out?.label && <span className='font-mono'>{out.label}</span>}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Plain-text version for screen readers. */
export function describeDisplay(d) {
  if (!d) return ''
  if (d.type === 'steps') return `${d.title}: ${d.items.map((x, i) => `${i + 1}. ${x}`).join(' ')}`
  if (d.type === 'timeline') return `${d.title}: ${d.items.map((x) => `${x.when}, ${x.what}`).join('; ')}`
  if (d.type === 'stat') return `${d.title}: ${d.value}, ${d.label}`
  if (d.type === 'diagram') return `${d.title}: ${d.edges.map((e) => `${e.from} to ${e.to}${e.label ? ` (${e.label})` : ''}`).join('; ')}`
  if (d.type === 'chart') return `${d.title}: ${d.note || ''}`
  return d.title || ''
}

/** Just the content of a panel (used by the stage panel and its full-screen view). */
export function DisplayBody({ display, big }) {
  if (!display) return null
  const loading = <div className='grid h-24 animate-pulse place-items-center rounded-xl bg-white/[0.04] text-xs text-white/50'>Drawing…</div>
  return (
    <>
      {display.type === 'steps' && <Steps items={display.items} />}
      {display.type === 'timeline' && <Timeline items={display.items} />}
      {display.type === 'stat' && <Stat value={display.value} label={display.label} />}
      {display.type === 'diagram' && (
        <Suspense fallback={loading}>
          <MermaidDiagram nodes={display.nodes} edges={display.edges} vertical={!big} fallback={<Diagram nodes={display.nodes} edges={display.edges} />} />
        </Suspense>
      )}
      {display.type === 'chart' && Array.isArray(display.categories) && Array.isArray(display.series) && (
        <Suspense fallback={loading}>
          <EChart chart={display} big={big} />
        </Suspense>
      )}
    </>
  )
}

export const badgeFor = (provenance) => BADGE[provenance] || BADGE.explanation

export function DisplayCard({ display, onClose, compact }) {
  if (!display) return null
  const badge = BADGE[display.provenance] || BADGE.explanation
  return (
    <section
      aria-label={describeDisplay(display)}
      className={`glass pointer-events-auto absolute z-10 rounded-2xl p-4 text-white ${compact ? 'left-2.5 right-2.5 top-[64px]' : 'right-6 top-[92px] w-[320px]'}`}
      style={{ animation: 'vm-in .35s ease-out' }}
    >
      <div className='mb-3 flex items-start justify-between gap-3'>
        <div>
          <p className='font-display text-[15px] font-semibold leading-tight'>{display.title}</p>
          <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${badge.cls}`}>{badge.text}</span>
        </div>
        <button onClick={onClose} aria-label='Close panel' className='-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white'>
          ×
        </button>
      </div>
      {display.type === 'steps' && <Steps items={display.items} />}
      {display.type === 'timeline' && <Timeline items={display.items} />}
      {display.type === 'stat' && <Stat value={display.value} label={display.label} />}
      {display.type === 'diagram' && <Diagram nodes={display.nodes} edges={display.edges} />}
    </section>
  )
}
