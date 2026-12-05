// Boxes-and-arrows panel drawn by Mermaid. The agent only sends node names and
// edges (data); we write the Mermaid text here, so no model-written diagram code
// ever runs. Mermaid is code-split and loaded from this site the first time a
// diagram appears. If anything fails, the simple list version is shown instead.

import { useEffect, useId, useState } from 'react'

let mermaidReady = null
function loadMermaid() {
  mermaidReady ||= import('mermaid').then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict', // no HTML or scripts from labels
      htmlLabels: false, // plain SVG text (also keeps it usable as a texture later)
      theme: 'base',
      themeVariables: {
        background: 'transparent',
        primaryColor: '#1f2937',
        primaryTextColor: '#f1f5f9',
        primaryBorderColor: '#6ee7b7',
        lineColor: '#94a3b8',
        fontFamily: 'Work Sans, system-ui, sans-serif',
        fontSize: '14px',
        edgeLabelBackground: '#0b1220',
      },
      flowchart: { curve: 'basis', padding: 12, nodeSpacing: 28, rankSpacing: 36 },
    })
    return mermaid
  })
  return mermaidReady
}

// node names -> safe Mermaid ids and quoted labels
const esc = (s) => String(s).replace(/["\\[\]{}()<>|#;`]/g, ' ').replace(/\s+/g, ' ').trim()
export function toMermaid(nodes, edges, direction = 'LR') {
  const id = new Map(nodes.map((n, i) => [n, `n${i}`]))
  const lines = [`flowchart ${direction}`]
  nodes.forEach((n) => lines.push(`  ${id.get(n)}["${esc(n)}"]`))
  edges.forEach((e) => {
    if (!id.has(e.from) || !id.has(e.to)) return
    const label = esc(e.label || '')
    lines.push(label ? `  ${id.get(e.from)} -->|"${label}"| ${id.get(e.to)}` : `  ${id.get(e.from)} --> ${id.get(e.to)}`)
  })
  return lines.join('\n')
}

export function MermaidDiagram({ nodes, edges, vertical, fallback }) {
  const rid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [svg, setSvg] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    setSvg(null)
    setFailed(false)
    loadMermaid()
      .then((mermaid) => mermaid.render(`vm-diagram-${rid}`, toMermaid(nodes, edges, vertical ? 'TD' : 'LR')))
      .then(({ svg: out }) => alive && setSvg(out))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [nodes, edges, vertical, rid])
  if (failed) return fallback
  if (!svg) return <div className='grid h-24 animate-pulse place-items-center rounded-xl bg-white/[0.04] text-xs text-white/50'>Drawing the diagram…</div>
  // Mermaid output (strict mode, labels escaped above): sized to the panel
  return <div className='vm-mermaid flex justify-center [&_svg]:h-auto [&_svg]:max-w-full' dangerouslySetInnerHTML={{ __html: svg }} />
}
