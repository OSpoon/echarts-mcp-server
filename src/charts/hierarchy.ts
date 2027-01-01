import type { EChartsOption } from 'echarts'
import type { ChartParsed } from './shared'
import { z } from 'zod'
import { treeNode } from './shared'

export function buildHierarchyOption(parsed: ChartParsed, kind: 'tree' | 'treemap' | 'sunburst'): EChartsOption {
  const { title, seriesName, data } = parsed
  const nodes = z.array(treeNode).parse(data)
  return {
    title: { text: title || 'Chart' },
    animation: false,
    series: [{ type: kind, data: nodes, name: seriesName ?? title, animation: false }],
  }
}
