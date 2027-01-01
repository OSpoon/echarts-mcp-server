import type { EChartsOption } from 'echarts'
import type { ChartParsed } from './shared'
import { z } from 'zod'
import { boxplotRow, candlestickRow } from './shared'

export function buildStatRangeOption(parsed: ChartParsed, kind: 'candlestick' | 'boxplot'): EChartsOption {
  const { title, seriesName, data, xAxisName, yAxisName } = parsed
  const rows = kind === 'candlestick'
    ? z.array(candlestickRow).parse(data)
    : z.array(boxplotRow).parse(data)

  return {
    title: { text: title || 'Chart' },
    animation: false,
    xAxis: { type: 'category', data: rows.map(values => String(values[0])), name: xAxisName },
    yAxis: { type: 'value', scale: true, name: yAxisName },
    series: [{
      type: kind,
      name: seriesName ?? title,
      data: rows.map(values => values.slice(1) as number[]),
      animation: false,
    }],
  }
}
