import { describe, expect, it } from 'vitest'
import { chartInputSchema, getChartOption, renderChart } from '../src/chart'

const base = { title: 'Sales', seriesName: 'Revenue' }
const rows: [string, number][] = [['Apple', 100], ['Banana', 200]]
const nodes = [{ name: 'A', value: 100, children: [{ name: 'A1', value: 40 }] }]

describe('charts', () => {
  it.each(['bar', 'line', 'scatter'] as const)('normalizes %s axes and preserves both dimensions', (type) => {
    expect(getChartOption({ ...base, type, data: rows, xAxisName: 'Fruit', yAxisName: 'USD' })).toMatchObject({
      xAxis: { type: 'category', data: ['Apple', 'Banana'], name: 'Fruit' },
      yAxis: { type: 'value', name: 'USD' },
      series: [{ type, data: rows, animation: false, label: { show: true } }],
    })
    expect(getChartOption({ ...base, type, data: [[1, 'A'], [2, 'B']] })).toMatchObject({
      xAxis: { type: 'value' },
      yAxis: { type: 'category', data: ['A', 'B'] },
    })
  })

  it.each(['pie', 'funnel'] as const)('normalizes %s names and values', (type) => {
    expect(getChartOption({ ...base, type, data: rows })).toMatchObject({
      series: [{ type, data: [{ name: 'Apple', value: 100 }, { name: 'Banana', value: 200 }] }],
    })
  })

  it.each(['tree', 'treemap', 'sunburst'] as const)('preserves %s hierarchy', (type) => {
    expect(getChartOption({ ...base, type, data: nodes })).toMatchObject({ series: [{ type, data: nodes }] })
  })

  it.each(['bar', 'line', 'pie', 'scatter', 'funnel', 'tree', 'treemap', 'sunburst'] as const)('renders %s as an 800 × 600 PNG', (type) => {
    const data = ['tree', 'treemap', 'sunburst'].includes(type) ? nodes : rows
    const image = renderChart({ ...base, type, data })
    expect(image.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(image.readUInt32BE(16)).toBe(800)
    expect(image.readUInt32BE(20)).toBe(600)
    expect(image.length).toBeGreaterThan(1000)
  })

  it.each(['light', 'dark', 'vintage', 'macarons'] as const)('applies the %s theme', (theme) => {
    const image = renderChart({ ...base, type: 'bar', data: rows, theme })
    expect(image.length).toBeGreaterThan(1000)
    if (theme !== 'light')
      expect(image.equals(renderChart({ ...base, type: 'bar', data: rows }))).toBe(false)
  })

  it('accepts empty data and disables dense labels', () => {
    expect(() => renderChart({ ...base, type: 'bar', data: [] })).not.toThrow()
    expect(getChartOption({ ...base, type: 'line', data: Array.from({ length: 16 }, (_, i): [number, number] => [i, i]) })).toMatchObject({
      series: [{ label: { show: false } }],
    })
  })

  it.each([
    { type: 'bar', data: [['A']] },
    { type: 'bar', data: [['A', 1], ['B']] },
    { type: 'bar', data: [['A', 1], [2, 3]] },
    { type: 'pie', data: [['A', 'invalid']] },
    { type: 'bar', data: nodes },
    { type: 'tree', data: rows },
    { type: 'tree', data: [{ name: 'A', value: 1, children: [{ name: 'B', value: 'invalid' }] }] },
    { type: 'bar', data: [['A', Number.NaN]] },
    { type: 'bar', data: [['A', Number.POSITIVE_INFINITY]] },
    { type: 'unknown', data: rows },
    { type: 'bar', data: rows, theme: 'unknown' },
  ])('rejects malformed input: %j', (input) => {
    expect(() => getChartOption(chartInputSchema.parse({ ...base, ...input }))).toThrow()
  })
})
