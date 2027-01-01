import { z } from 'zod'

interface TreeNode {
  name: string
  value: number
  children?: TreeNode[]
}

const finiteNumber = z.number().finite()
const dimension = z.union([z.string(), finiteNumber])
export const row = z.tuple([dimension, dimension])
export const valueRow = z.tuple([dimension, finiteNumber])
export const heatmapRow = z.tuple([dimension, dimension, finiteNumber])
export const candlestickRow = z.tuple([dimension, finiteNumber, finiteNumber, finiteNumber, finiteNumber])
export const boxplotRow = z.tuple([dimension, finiteNumber, finiteNumber, finiteNumber, finiteNumber, finiteNumber])

export const treeNode: z.ZodType<TreeNode> = z.lazy(() => z.object({
  name: z.string(),
  value: finiteNumber,
  children: z.array(treeNode).optional(),
}))

const radarIndicator = z.object({
  name: z.string(),
  max: finiteNumber,
  min: finiteNumber.optional(),
})

export const radarItem = z.object({
  name: z.string(),
  value: z.array(finiteNumber),
})

export const sankeyData = z.object({
  nodes: z.array(z.object({ name: z.string() })),
  links: z.array(z.object({
    source: z.string(),
    target: z.string(),
    value: finiteNumber,
  })),
})

export const graphData = z.object({
  nodes: z.array(z.object({
    name: z.string(),
    value: finiteNumber.optional(),
    category: z.number().int().nonnegative().optional(),
    symbolSize: finiteNumber.positive().optional(),
  })),
  links: z.array(z.object({
    source: z.string(),
    target: z.string(),
    value: finiteNumber.optional(),
  })),
  categories: z.array(z.object({ name: z.string() })).optional(),
})

const cartesianSeriesType = z.enum(['bar', 'line', 'scatter'])

const cartesianSeriesItem = z.object({
  name: z.string(),
  type: cartesianSeriesType.optional().describe('Defaults to top-level type; allows combo charts such as bar + line'),
  data: z.array(row),
  stack: z.string().optional().describe('Stack group name for stacked bar/area charts'),
  smooth: z.boolean().optional().describe('Smooth curve for line series'),
  areaStyle: z.boolean().optional().describe('Fill area under line series'),
  yAxisIndex: z.union([z.literal(0), z.literal(1)]).optional().describe('0 for left Y axis, 1 for right Y axis'),
})

export const chartInputSchema = z.object({
  title: z.string().describe('Chart title'),
  type: z.enum([
    'bar',
    'line',
    'pie',
    'scatter',
    'funnel',
    'tree',
    'treemap',
    'sunburst',
    'radar',
    'heatmap',
    'candlestick',
    'boxplot',
    'gauge',
    'sankey',
    'graph',
  ]),
  seriesName: z.string().optional().describe('Series name displayed in the legend (single-series mode)'),
  data: z.union([
    z.array(row),
    z.array(heatmapRow),
    z.array(candlestickRow),
    z.array(boxplotRow),
    z.array(treeNode),
    z.array(radarItem),
    graphData,
    sankeyData,
  ]).optional().describe('Single-series data matching the chosen chart type'),
  series: z.array(cartesianSeriesItem).min(1).optional().describe('Multi-series / combo definitions for bar, line, and scatter charts (supports stack, smooth, areaStyle, yAxisIndex)'),
  indicators: z.array(radarIndicator).min(1).optional().describe('Radar axis indicators, required for radar charts'),
  xAxisName: z.string().optional().describe('First dimension name, including unit'),
  yAxisName: z.string().optional().describe('Second dimension name, including unit'),
  yAxisRightName: z.string().optional().describe('Right Y axis name for dual-axis cartesian charts'),
  theme: z.enum(['light', 'dark', 'vintage', 'macarons']).default('light'),
})

export type ChartInput = z.input<typeof chartInputSchema>
export type ChartParsed = z.output<typeof chartInputSchema>

export function validateDimensionTypes(allRows: [string | number, string | number][]): { xIsCategory: boolean, yIsCategory: boolean } {
  const first = allRows[0]
  if (!first)
    return { xIsCategory: false, yIsCategory: false }
  if (allRows.some(values => values.some((value, index) => typeof value !== typeof first[index])))
    throw new Error('Each chart dimension must contain only numbers or only strings')
  return {
    xIsCategory: typeof first[0] === 'string',
    yIsCategory: typeof first[1] === 'string',
  }
}
