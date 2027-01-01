import type { EChartsOption } from 'echarts'
import type { ChartParsed } from './shared'
import { z } from 'zod'
import { heatmapRow } from './shared'

export function buildHeatmapOption(parsed: ChartParsed): EChartsOption {
  const { title, seriesName, data, xAxisName, yAxisName } = parsed
  const rows = z.array(heatmapRow).parse(data)
  const xCategories = Array.from(new Set(rows.map(values => String(values[0]))))
  const yCategories = Array.from(new Set(rows.map(values => String(values[1]))))
  const values = rows.map(r => r[2])
  const min = values.length ? Math.min(...values) : 0
  const max = values.length ? Math.max(...values) : 1
  const points = rows.map(([x, y, value]) => [
    xCategories.indexOf(String(x)),
    yCategories.indexOf(String(y)),
    value,
  ])

  return {
    title: { text: title || 'Chart' },
    animation: false,
    grid: { bottom: 76 },
    xAxis: { type: 'category', data: xCategories, name: xAxisName, splitArea: { show: true } },
    yAxis: { type: 'category', data: yCategories, name: yAxisName, splitArea: { show: true } },
    visualMap: {
      min,
      max: max === min ? min + 1 : max,
      calculable: false,
      orient: 'horizontal',
      left: 'center',
      bottom: 8,
    },
    series: [{
      type: 'heatmap',
      name: seriesName ?? title,
      data: points,
      label: { show: points.length <= 64 },
      animation: false,
    }],
  }
}
