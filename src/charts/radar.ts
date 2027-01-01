import type { EChartsOption } from 'echarts'
import type { ChartParsed } from './shared'
import { z } from 'zod'
import { radarItem } from './shared'

export function buildRadarOption(parsed: ChartParsed): EChartsOption {
  const { title, seriesName, data, indicators } = parsed
  if (!indicators || indicators.length === 0)
    throw new Error('Radar charts require non-empty indicators')
  const items = z.array(radarItem).parse(data)
  if (items.some(item => item.value.length !== indicators.length))
    throw new Error('Each radar data item must have the same number of values as indicators')

  return {
    title: { text: title || 'Chart' },
    legend: items.length > 1 ? { bottom: 8 } : undefined,
    radar: { indicator: indicators },
    animation: false,
    series: [{ type: 'radar', name: seriesName ?? title, data: items, animation: false }],
  }
}
