import type { EChartsOption } from 'echarts'
import type { ChartParsed } from './shared'
import { graphData, sankeyData } from './shared'

export function buildSankeyOption(parsed: ChartParsed): EChartsOption {
  const { title, seriesName, data } = parsed
  const { nodes, links } = sankeyData.parse(data)
  return {
    title: { text: title || 'Chart' },
    animation: false,
    series: [{
      type: 'sankey',
      name: seriesName ?? title,
      data: nodes,
      links,
      emphasis: { focus: 'adjacency' },
      animation: false,
    }],
  }
}

export function buildGraphOption(parsed: ChartParsed): EChartsOption {
  const { title, seriesName, data } = parsed
  const { nodes, links, categories } = graphData.parse(data)
  return {
    title: { text: title || 'Chart' },
    legend: categories?.length ? { bottom: 8, data: categories.map(category => category.name) } : undefined,
    animation: false,
    series: [{
      type: 'graph',
      name: seriesName ?? title,
      layout: 'circular',
      roam: false,
      label: { show: nodes.length <= 24 },
      data: nodes,
      links,
      categories,
      animation: false,
    }],
  }
}
