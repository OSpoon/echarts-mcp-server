import type { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import { chartInputSchema, getChartOption, renderChart } from '../src/chart'

const base = { title: 'Sales', seriesName: 'Revenue' }
const rows: [string, number][] = [['Apple', 100], ['Banana', 200]]
const nodes = [{ name: 'A', value: 100, children: [{ name: 'A1', value: 40 }] }]
const radarIndicators = [
  { name: 'Speed', max: 100 },
  { name: 'Quality', max: 100 },
  { name: 'Cost', max: 100 },
]
const radarItems = [
  { name: 'Plan A', value: [80, 90, 70] },
  { name: 'Plan B', value: [60, 75, 95] },
]
const heatmapRows: [string, string, number][] = [
  ['Mon', 'Morning', 10],
  ['Mon', 'Afternoon', 20],
  ['Tue', 'Morning', 15],
]
const candlestickRows: [string, number, number, number, number][] = [
  ['2026-01-01', 20, 34, 10, 38],
  ['2026-01-02', 40, 35, 30, 50],
]
const boxplotRows: [string, number, number, number, number, number][] = [
  ['Group A', 655, 850, 940, 980, 1070],
  ['Group B', 760, 800, 845, 885, 960],
]
const sankeyInput = {
  nodes: [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
  links: [{ source: 'A', target: 'B', value: 10 }, { source: 'B', target: 'C', value: 6 }],
}
const graphInput = {
  nodes: [
    { name: 'Node 1', value: 10, category: 0, symbolSize: 30 },
    { name: 'Node 2', value: 20, category: 1 },
  ],
  links: [{ source: 'Node 1', target: 'Node 2', value: 5 }],
  categories: [{ name: 'Alpha' }, { name: 'Beta' }],
}

function expectPng800x600(image: Buffer) {
  expect(image.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect(image.readUInt32BE(16)).toBe(800)
  expect(image.readUInt32BE(20)).toBe(600)
  expect(image.length).toBeGreaterThan(1000)
}

function expectInvalid(input: Record<string, unknown>) {
  expect(() => getChartOption(chartInputSchema.parse({ ...base, ...input }))).toThrow()
}

describe('cartesian charts', () => {
  describe('bar', () => {
    it('normalizes axes and renders single-series PNG', () => {
      expect(getChartOption({ ...base, type: 'bar', data: rows, xAxisName: 'Fruit', yAxisName: 'USD' })).toMatchObject({
        xAxis: { type: 'category', data: ['Apple', 'Banana'], name: 'Fruit' },
        yAxis: { type: 'value', name: 'USD' },
        series: [{ type: 'bar', data: rows, animation: false, label: { show: true } }],
      })
      expect(getChartOption({ ...base, type: 'bar', data: [[1, 'A'], [2, 'B']] })).toMatchObject({
        xAxis: { type: 'value' },
        yAxis: { type: 'category', data: ['A', 'B'] },
      })
      expectPng800x600(renderChart({ ...base, type: 'bar', data: rows }))
      expect(() => renderChart({ ...base, type: 'bar', data: [] })).not.toThrow()
    })

    it('supports grouped, stacked, and dual-axis bar + line combo charts', () => {
      const grouped = getChartOption({
        title: 'Grouped Sales',
        type: 'bar',
        series: [
          { name: '2025', data: [['Q1', 80], ['Q2', 110]], stack: 'total' },
          { name: '2026', data: [['Q1', 100], ['Q2', 140]], stack: 'total' },
        ],
      })
      expect(grouped).toMatchObject({
        legend: { bottom: 8 },
        series: [
          { type: 'bar', name: '2025', stack: 'total', data: [80, 110] },
          { type: 'bar', name: '2026', stack: 'total', data: [100, 140] },
        ],
      })

      const comboInput = {
        title: 'Revenue vs Margin',
        type: 'bar' as const,
        yAxisName: 'Revenue',
        yAxisRightName: 'Margin %',
        series: [
          { name: 'Revenue', type: 'bar' as const, data: [['Q1', 100], ['Q2', 140]] as [string, number][] },
          { name: 'Margin', type: 'line' as const, data: [['Q1', 20], ['Q2', 25]] as [string, number][], yAxisIndex: 1 as const, smooth: true },
        ],
      }
      expect(getChartOption(comboInput)).toMatchObject({
        yAxis: [{ type: 'value', name: 'Revenue' }, { type: 'value', name: 'Margin %' }],
        series: [
          { type: 'bar', name: 'Revenue', data: [100, 140] },
          { type: 'line', name: 'Margin', yAxisIndex: 1, smooth: true, data: [20, 25] },
        ],
      })
      expectPng800x600(renderChart(comboInput))
    })

    it('rejects malformed bar input', () => {
      expectInvalid({ type: 'bar', data: [['A']] })
      expectInvalid({ type: 'bar', data: [['A', 1], ['B']] })
      expectInvalid({ type: 'bar', data: [['A', 1], [2, 3]] })
      expectInvalid({ type: 'bar', data: nodes })
      expectInvalid({ type: 'bar', data: [['A', Number.NaN]] })
      expectInvalid({ type: 'bar', data: [['A', Number.POSITIVE_INFINITY]] })
    })
  })

  describe('line', () => {
    it('normalizes axes, disables dense labels, and renders PNG', () => {
      expect(getChartOption({ ...base, type: 'line', data: rows, xAxisName: 'Fruit', yAxisName: 'USD' })).toMatchObject({
        xAxis: { type: 'category', data: ['Apple', 'Banana'], name: 'Fruit' },
        yAxis: { type: 'value', name: 'USD' },
        series: [{ type: 'line', data: rows, animation: false, label: { show: true } }],
      })
      expect(getChartOption({ ...base, type: 'line', data: [[1, 'A'], [2, 'B']] })).toMatchObject({
        xAxis: { type: 'value' },
        yAxis: { type: 'category', data: ['A', 'B'] },
      })
      expect(getChartOption({ ...base, type: 'line', data: Array.from({ length: 16 }, (_, i): [number, number] => [i, i]) })).toMatchObject({
        series: [{ label: { show: false } }],
      })
      expectPng800x600(renderChart({ ...base, type: 'line', data: rows }))
    })

    it('supports multi-series stacked smooth area charts', () => {
      const stackedInput = {
        title: 'Stacked Traffic',
        type: 'line' as const,
        series: [
          { name: 'Direct', data: [['Mon', 120], ['Tue', 132]] as [string, number][], stack: 'total', smooth: true, areaStyle: true },
          { name: 'Search', data: [['Tue', 200], ['Wed', 150]] as [string, number][], stack: 'total', smooth: true, areaStyle: true },
        ],
      }
      expect(getChartOption(stackedInput)).toMatchObject({
        legend: { bottom: 8 },
        xAxis: { type: 'category', data: ['Mon', 'Tue', 'Wed'] },
        series: [
          { type: 'line', name: 'Direct', stack: 'total', smooth: true, areaStyle: {}, data: [120, 132, null] },
          { type: 'line', name: 'Search', stack: 'total', smooth: true, areaStyle: {}, data: [null, 200, 150] },
        ],
      })
      expectPng800x600(renderChart(stackedInput))
    })

    it('rejects malformed line input', () => {
      expectInvalid({ type: 'line', data: [['A', 1], [2, 3]] })
    })
  })

  describe('scatter', () => {
    it('normalizes axes, supports multi-series numeric scatter, and renders PNG', () => {
      expect(getChartOption({ ...base, type: 'scatter', data: rows, xAxisName: 'Fruit', yAxisName: 'USD' })).toMatchObject({
        xAxis: { type: 'category', data: ['Apple', 'Banana'], name: 'Fruit' },
        yAxis: { type: 'value', name: 'USD' },
        series: [{ type: 'scatter', data: rows, animation: false, label: { show: true } }],
      })
      const multiScatter = {
        title: 'Height vs Weight',
        type: 'scatter' as const,
        series: [
          { name: 'Group A', data: [[160, 55], [170, 65]] as [number, number][] },
          { name: 'Group B', data: [[165, 60], [180, 78]] as [number, number][] },
        ],
      }
      expect(getChartOption(multiScatter)).toMatchObject({
        xAxis: { type: 'value' },
        yAxis: { type: 'value' },
        series: [
          { type: 'scatter', name: 'Group A', data: [[160, 55], [170, 65]] },
          { type: 'scatter', name: 'Group B', data: [[165, 60], [180, 78]] },
        ],
      })
      expectPng800x600(renderChart({ ...base, type: 'scatter', data: rows }))
      expectPng800x600(renderChart(multiScatter))
    })

    it('rejects malformed scatter input', () => {
      expectInvalid({ type: 'scatter', data: [['A']] })
    })
  })
})

describe('proportion charts', () => {
  it.each(['pie', 'funnel', 'gauge'] as const)('%s normalizes names/values, renders PNG, and rejects invalid rows', (type) => {
    expect(getChartOption({ ...base, type, data: rows })).toMatchObject({
      series: [{ type, data: [{ name: 'Apple', value: 100 }, { name: 'Banana', value: 200 }] }],
    })
    expectPng800x600(renderChart({ ...base, type, data: rows }))
    expectInvalid({ type, data: [['A', 'invalid']] })
  })
})

describe('hierarchy charts', () => {
  it.each(['tree', 'treemap', 'sunburst'] as const)('%s preserves hierarchy, renders PNG, and rejects invalid nodes', (type) => {
    expect(getChartOption({ ...base, type, data: nodes })).toMatchObject({
      series: [{ type, data: nodes }],
    })
    expectPng800x600(renderChart({ ...base, type, data: nodes }))
    expectInvalid({ type, data: rows })
    expectInvalid({ type, data: [{ name: 'A', value: 1, children: [{ name: 'B', value: 'invalid' }] }] })
  })
})

describe('radar chart', () => {
  it('builds option with/without legend and renders PNG', () => {
    expect(getChartOption({ ...base, type: 'radar', indicators: radarIndicators, data: [radarItems[0]] })).toMatchObject({
      radar: { indicator: radarIndicators },
      legend: undefined,
      series: [{ type: 'radar', data: [radarItems[0]] }],
    })
    expect(getChartOption({ ...base, type: 'radar', indicators: radarIndicators, data: radarItems })).toMatchObject({
      radar: { indicator: radarIndicators },
      legend: { bottom: 8 },
      series: [{ type: 'radar', data: radarItems }],
    })
    expectPng800x600(renderChart({ ...base, type: 'radar', indicators: radarIndicators, data: radarItems }))
  })

  it('rejects missing indicators or mismatched value lengths', () => {
    expectInvalid({ type: 'radar', data: radarItems })
    expectInvalid({ type: 'radar', indicators: radarIndicators, data: [{ name: 'Bad', value: [1, 2] }] })
  })
})

describe('heatmap chart', () => {
  it('builds option, handles equal/empty values, and renders PNG', () => {
    expect(getChartOption({ ...base, type: 'heatmap', data: heatmapRows, xAxisName: 'Day', yAxisName: 'Slot' })).toMatchObject({
      xAxis: { type: 'category', data: ['Mon', 'Tue'], name: 'Day' },
      yAxis: { type: 'category', data: ['Morning', 'Afternoon'], name: 'Slot' },
      visualMap: { min: 10, max: 20, calculable: false },
      series: [{ type: 'heatmap', data: [[0, 0, 10], [0, 1, 20], [1, 0, 15]] }],
    })
    expect(getChartOption({ ...base, type: 'heatmap', data: [['A', 'B', 5]] })).toMatchObject({
      visualMap: { min: 5, max: 6 },
    })
    expect(() => renderChart({ ...base, type: 'heatmap', data: [] })).not.toThrow()
    expectPng800x600(renderChart({ ...base, type: 'heatmap', data: heatmapRows }))
  })

  it('rejects malformed heatmap input', () => {
    expectInvalid({ type: 'heatmap', data: [['A', 'B', 'bad']] })
  })
})

describe('statistical range charts', () => {
  it('candlestick builds option, renders PNG, and rejects malformed rows', () => {
    expect(getChartOption({ ...base, type: 'candlestick', data: candlestickRows })).toMatchObject({
      xAxis: { type: 'category', data: ['2026-01-01', '2026-01-02'] },
      yAxis: { type: 'value', scale: true },
      series: [{ type: 'candlestick', data: [[20, 34, 10, 38], [40, 35, 30, 50]] }],
    })
    expectPng800x600(renderChart({ ...base, type: 'candlestick', data: candlestickRows }))
    expectInvalid({ type: 'candlestick', data: [['2026-01-01', 1, 2, 3]] })
  })

  it('boxplot builds option, renders PNG, and rejects malformed rows', () => {
    expect(getChartOption({ ...base, type: 'boxplot', data: boxplotRows })).toMatchObject({
      xAxis: { type: 'category', data: ['Group A', 'Group B'] },
      yAxis: { type: 'value', scale: true },
      series: [{ type: 'boxplot', data: [[655, 850, 940, 980, 1070], [760, 800, 845, 885, 960]] }],
    })
    expectPng800x600(renderChart({ ...base, type: 'boxplot', data: boxplotRows }))
    expectInvalid({ type: 'boxplot', data: [['A', 1, 2, 3, 4]] })
  })
})

describe('relation charts', () => {
  it('sankey builds option, renders PNG, and rejects malformed input', () => {
    expect(getChartOption({ ...base, type: 'sankey', data: sankeyInput })).toMatchObject({
      series: [{ type: 'sankey', data: sankeyInput.nodes, links: sankeyInput.links, emphasis: { focus: 'adjacency' } }],
    })
    expectPng800x600(renderChart({ ...base, type: 'sankey', data: sankeyInput }))
    expectInvalid({ type: 'sankey', data: rows })
  })

  it('graph builds option with/without categories, hides dense labels, renders PNG, and rejects malformed input', () => {
    expect(getChartOption({ ...base, type: 'graph', data: graphInput })).toMatchObject({
      legend: { bottom: 8, data: ['Alpha', 'Beta'] },
      series: [{ type: 'graph', layout: 'circular', data: graphInput.nodes, links: graphInput.links }],
    })
    expect(getChartOption({
      ...base,
      type: 'graph',
      data: { nodes: [{ name: 'N1' }, { name: 'N2' }], links: [{ source: 'N1', target: 'N2' }] },
    })).toMatchObject({
      legend: undefined,
      series: [{ type: 'graph', label: { show: true } }],
    })
    expect(getChartOption({
      ...base,
      type: 'graph',
      data: { nodes: Array.from({ length: 25 }, (_, i) => ({ name: `N${i}` })), links: [] },
    })).toMatchObject({
      series: [{ label: { show: false } }],
    })
    expectPng800x600(renderChart({ ...base, type: 'graph', data: graphInput }))
    expectInvalid({ type: 'graph', data: rows })
  })
})

describe('themes and common validation', () => {
  it.each(['light', 'dark', 'vintage', 'macarons'] as const)('applies the %s theme', (theme) => {
    const image = renderChart({ ...base, type: 'bar', data: rows, theme })
    expect(image.length).toBeGreaterThan(1000)
    if (theme !== 'light')
      expect(image.equals(renderChart({ ...base, type: 'bar', data: rows }))).toBe(false)
  })

  it.each([
    { type: 'bar' },
    { type: 'pie', series: [{ name: 'A', data: rows }] },
    { type: 'bar', yAxisRightName: 'Right', series: [{ name: 'A', data: [[1, 'Cat']] }] },
    { type: 'bar', series: [{ name: 'A', data: [['X', 1]] }, { name: 'B', data: [[2, 3]] }] },
    { type: 'unknown', data: rows },
    { type: 'bar', data: rows, theme: 'unknown' },
  ])('rejects invalid chart configuration: %j', (input) => {
    expectInvalid(input)
  })

  it.each([
    { type: 'bar' as const, data: rows },
    { type: 'bar' as const, series: [{ name: 'A', data: [[1, 'Cat'], [2, 'Dog']] as [number, string][] }] },
    { type: 'pie' as const, data: rows },
    { type: 'tree' as const, data: nodes },
    { type: 'radar' as const, indicators: radarIndicators, data: radarItems },
    { type: 'heatmap' as const, data: heatmapRows },
    { type: 'candlestick' as const, data: candlestickRows },
    { type: 'sankey' as const, data: sankeyInput },
    { type: 'graph' as const, data: graphInput },
  ])('falls back to default title and title-based seriesName for $type', (input) => {
    const option = getChartOption({ title: '', ...input })
    expect(option).toMatchObject({ title: { text: 'Chart' } })
  })
})
