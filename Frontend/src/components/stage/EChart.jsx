// Template chart panel (ECharts, code-split, loaded on first use). The numbers
// come from the server, counted from the portfolio, never from the model.

import { useEffect, useRef, useState } from 'react'

let echartsReady = null
function loadECharts() {
  echartsReady ||= Promise.all([import('echarts/core'), import('echarts/charts'), import('echarts/components'), import('echarts/renderers')]).then(([core, charts, comps, renderers]) => {
    core.use([charts.BarChart, comps.GridComponent, comps.LegendComponent, comps.TooltipComponent, renderers.SVGRenderer])
    return core
  })
  return echartsReady
}

const COLORS = ['#34d399', '#93c5fd', '#fbbf24', '#f472b6']

export function EChart({ chart, big }) {
  const el = useRef(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let inst
    let alive = true
    let ro
    loadECharts()
      .then((echarts) => {
        if (!alive || !el.current) return
        inst = echarts.init(el.current, null, { renderer: 'svg' })
        inst.setOption({
          animationDuration: 700,
          color: COLORS,
          textStyle: { fontFamily: 'Work Sans, system-ui, sans-serif', color: '#cbd5e1' },
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
          legend: { top: 0, textStyle: { color: '#cbd5e1' } },
          grid: { left: 8, right: 16, top: 32, bottom: 4, containLabel: true },
          xAxis: { type: 'value', minInterval: 1, axisLabel: { color: '#94a3b8' }, splitLine: { lineStyle: { color: 'rgba(255,255,255,0.08)' } } },
          yAxis: { type: 'category', data: chart.categories, inverse: true, axisLabel: { color: '#e2e8f0', width: big ? 220 : 120, overflow: 'truncate' } },
          series: chart.series.map((s) => ({ name: s.name, type: 'bar', stack: 'total', data: s.data, barMaxWidth: 18, emphasis: { focus: 'series' } })),
        })
        ro = new ResizeObserver(() => inst?.resize())
        ro.observe(el.current)
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
      ro?.disconnect()
      inst?.dispose()
    }
  }, [chart, big])
  if (failed)
    return (
      <ul className='space-y-1 text-sm'>
        {chart.categories.map((c, i) => (
          <li key={c}>
            {c}: {chart.series.map((s) => `${s.data[i]} ${s.name.toLowerCase()}`).join(', ')}
          </li>
        ))}
      </ul>
    )
  return (
    <div>
      <div ref={el} role='img' aria-label={`${chart.title}: ${chart.categories.map((c, i) => `${c} ${chart.series.map((s) => `${s.data[i]} ${s.name}`).join(', ')}`).join('; ')}`} style={{ height: big ? '52vh' : Math.max(180, chart.categories.length * 24 + 44) }} />
      {chart.note && <p className='mt-1 text-[12px] text-white/60'>{chart.note}</p>}
    </div>
  )
}
