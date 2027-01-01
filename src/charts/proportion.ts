import type { EChartsOption } from 'echarts'
import type { ChartParsed } from './shared'
import { z } from 'zod'
import { valueRow } from './shared'

export function buildProportionOption(parsed: ChartParsed, kind: 'pie' | 'funnel' | 'gauge'): EChartsOption {
  const { title, seriesName, data } = parsed
  const rows = z.array(valueRow).parse(data)
  return {
    title: { text: title || 'Chart' },
    animation: false,
    series: [{
      type: kind,
      data: rows.map(([name, value]) => ({ name: String(name), value })),
      name: seriesName ?? title,
      animation: false,
    }],
  }
}
