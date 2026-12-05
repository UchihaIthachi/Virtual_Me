// On-screen numbers for tuning (only with ?debug in the address). Read from
// window.__vmPerf, which components/Experience.jsx fills every frame.
import { useEffect, useState } from 'react'

export function DebugStats() {
  const [s, setS] = useState(null)
  useEffect(() => {
    const id = setInterval(() => {
      const p = window.__vmPerf
      if (!p) return
      const sorted = [...p.frames].sort((a, b) => a - b)
      const at = (q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] : 0)
      const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null
      setS({ fps: p.fps, p50: at(0.5), p95: at(0.95), calls: p.calls, tris: p.triangles, geo: p.geometries, tex: p.textures, dpr: p.dpr, tier: p.tier, locked: p.locked, mem })
    }, 500)
    return () => clearInterval(id)
  }, [])
  if (!s) return null
  return (
    <pre
      data-testid='debug-stats'
      className='pointer-events-none fixed bottom-2 right-2 z-[60] rounded-lg bg-black/70 px-2.5 py-1.5 font-mono text-[11px] leading-4 text-emerald-200'
    >
      {`${s.fps} fps · frame ${s.p50.toFixed(1)} ms (95%: ${s.p95.toFixed(1)})
quality ${s.tier}${s.locked ? ' (locked)' : ''} · pixel ratio ${s.dpr}
${s.calls} draw calls · ${Math.round(s.tris / 1000)}k triangles
${s.geo} geometries · ${s.tex} textures${s.mem != null ? ` · ${s.mem} MB JS` : ''}`}
    </pre>
  )
}
