import type { EChartsOption, SeriesOption, XAXisComponentOption, YAXisComponentOption } from 'echarts'
import type { ChartParsed } from './shared'
import { z } from 'zod'
import { row, validateDimensionTypes } from './shared'

export function buildSingleCartesianOption(parsed: ChartParsed): EChartsOption {
  const { type, data, title, seriesName, xAxisName, yAxisName } = parsed
  const rows = z.array(row).parse(data)
  const { xIsCategory, yIsCategory } = validateDimensionTypes(rows)
  const xAxis: XAXisComponentOption = {
    type: xIsCategory ? 'category' : 'value',
    data: rows.map(values => values[0]),
    name: xAxisName,
  }
  const yAxis: YAXisComponentOption = {
    type: yIsCategory ? 'category' : 'value',
    data: yIsCategory ? rows.map(values => values[1]) : undefined,
    name: yAxisName,
  }
  const series: SeriesOption = {
    type: type as 'bar' | 'line' | 'scatter',
    data: rows,
    name: seriesName ?? title,
    animation: false,
    label: { show: rows.length < 16 },
  }
  return { title: { text: title || 'Chart' }, animation: false, series: [series], xAxis, yAxis }
}

export function buildMultiSeriesCartesian(parsed: ChartParsed): EChartsOption {
  const { type, title, series: items, xAxisName, yAxisName, yAxisRightName } = parsed
  if (type !== 'bar' && type !== 'line' && type !== 'scatter')
    throw new Error(`Multi-series mode is only supported for bar, line, and scatter charts, not ${type}`)

  const allRows = items!.flatMap(item => item.data)
  const { xIsCategory, yIsCategory } = validateDimensionTypes(allRows)
  const hasSecondaryY = yAxisRightName !== undefined || items!.some(item => item.yAxisIndex === 1)
  if (hasSecondaryY && yIsCategory)
    throw new Error('Dual Y axis requires numeric Y values')

  const xCategories = xIsCategory ? Array.from(new Set(allRows.map(values => values[0]))) : undefined
  const yCategories = yIsCategory ? Array.from(new Set(allRows.map(values => values[1]))) : undefined

  const xAxis: XAXisComponentOption = {
    type: xIsCategory ? 'category' : 'value',
    data: xCategories,
    name: xAxisName,
  }
  const primaryYAxis: YAXisComponentOption = {
    type: yIsCategory ? 'category' : 'value',
    data: yCategories,
    name: yAxisName,
  }
  const yAxis: YAXisComponentOption | YAXisComponentOption[] = hasSecondaryY
    ? [primaryYAxis, { type: 'value', name: yAxisRightName }]
    : primaryYAxis

  const totalPoints = allRows.length
  const seriesOptions: SeriesOption[] = items!.map((item) => {
    const seriesType = item.type ?? type
    const data = xIsCategory
      ? xCategories!.map((category) => {
          const match = item.data.find(values => values[0] === category)
          return match ? match[1] : null
        })
      : item.data
    const baseSeries = {
      name: item.name,
      data,
      stack: item.stack,
      yAxisIndex: item.yAxisIndex,
      animation: false,
      label: { show: totalPoints < 16 },
    }
    if (seriesType === 'line') {
      return {
        ...baseSeries,
        type: 'line' as const,
        smooth: item.smooth,
        areaStyle: item.areaStyle ? {} : undefined,
      }
    }
    if (seriesType === 'bar')
      return { ...baseSeries, type: 'bar' as const }
    return { ...baseSeries, type: 'scatter' as const }
  })

  return {
    title: { text: title || 'Chart' },
    legend: { bottom: 8 },
    grid: { bottom: 64 },
    animation: false,
    xAxis,
    yAxis,
    series: seriesOptions,
  }
}
