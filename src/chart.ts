/*
* Licensed to the Apache Software Foundation (ASF) under one
* or more contributor license agreements.  See the NOTICE file
* distributed with this work for additional information
* regarding copyright ownership.  The ASF licenses this file
* to you under the Apache License, Version 2.0 (the
* "License"); you may not use this file except in compliance
* with the License.  You may obtain a copy of the License at
*
*   http://www.apache.org/licenses/LICENSE-2.0
*
* Unless required by applicable law or agreed to in writing,
* software distributed under the License is distributed on an
* "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
* KIND, either express or implied.  See the License for the
* specific language governing permissions and limitations
* under the License.
*/
// Modified: rewritten in TypeScript with validation and resource lifecycle fixes.

import type { EChartsOption, SeriesOption, XAXisComponentOption, YAXisComponentOption } from 'echarts'
import type { Buffer } from 'node:buffer'
import { createCanvas } from 'canvas'
import * as echarts from 'echarts'
import { z } from 'zod'

const themes = {
  light: {
    backgroundColor: '#ffffff',
    color: ['#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de', '#3ba272', '#fc8452', '#9a60b4'],
    textStyle: { color: '#334155' },
  },
  dark: null,
  vintage: {
    backgroundColor: '#fef8ef',
    color: ['#d87c7c', '#919e8b', '#d7ab82', '#6e7074', '#61a0a8', '#efa18d', '#787464', '#cc7e63'],
    textStyle: { color: '#51463d' },
  },
  macarons: {
    backgroundColor: '#ffffff',
    color: ['#2ec7c9', '#b6a2de', '#5ab1ef', '#ffb980', '#d87a80', '#8d98b3', '#e5cf0d', '#97b552'],
    textStyle: { color: '#4b5563' },
  },
}

for (const [name, theme] of Object.entries(themes)) {
  if (theme)
    echarts.registerTheme(name, theme)
}

interface TreeNode {
  name: string
  value: number
  children?: TreeNode[]
}

const treeNode: z.ZodType<TreeNode> = z.lazy(() => z.object({
  name: z.string(),
  value: z.number().finite(),
  children: z.array(treeNode).optional(),
}))

const dimension = z.union([z.string(), z.number().finite()])
const row = z.tuple([dimension, dimension])

export const chartInputSchema = z.object({
  title: z.string().describe('Chart title'),
  type: z.enum(['bar', 'line', 'pie', 'scatter', 'funnel', 'tree', 'treemap', 'sunburst']),
  seriesName: z.string().describe('Series name displayed in the legend'),
  data: z.union([z.array(row), z.array(treeNode)])
    .describe('Rows such as [["Apple", 100]]; tree charts use [{name: "A", value: 100, children: [{name: "A1", value: 40}]}].'),
  xAxisName: z.string().optional().describe('First dimension name, including unit'),
  yAxisName: z.string().optional().describe('Second dimension name, including unit'),
  theme: z.enum(['light', 'dark', 'vintage', 'macarons']).default('light'),
})

type ChartInput = z.input<typeof chartInputSchema>

export function getChartOption(input: ChartInput): EChartsOption {
  const { type, data, title, seriesName, xAxisName, yAxisName } = chartInputSchema.parse(input)
  let series: SeriesOption
  let xAxis: XAXisComponentOption | undefined
  let yAxis: YAXisComponentOption | undefined

  if (type === 'tree' || type === 'treemap' || type === 'sunburst') {
    const nodes = z.array(treeNode).parse(data)
    series = { type, data: nodes, name: seriesName, animation: false }
  }
  else if (type === 'pie' || type === 'funnel') {
    const rows = z.array(z.tuple([dimension, z.number().finite()])).parse(data)
    series = {
      type,
      data: rows.map(([name, value]) => ({ name: String(name), value })),
      name: seriesName,
      animation: false,
    }
  }
  else {
    const rows = z.array(row).parse(data)
    if (rows.some(values => values.some((value, index) => typeof value !== typeof rows[0][index])))
      throw new Error('Each chart dimension must contain only numbers or only strings')
    xAxis = {
      type: typeof rows[0]?.[0] === 'string' ? 'category' : 'value',
      data: rows.map(values => values[0]),
      name: xAxisName,
    }
    yAxis = {
      type: typeof rows[0]?.[1] === 'string' ? 'category' : 'value',
      data: typeof rows[0]?.[1] === 'string' ? rows.map(values => values[1]) : undefined,
      name: yAxisName,
    }
    series = { type, data: rows, name: seriesName, animation: false, label: { show: rows.length < 16 } }
  }

  return { title: { text: title || 'Chart' }, animation: false, series: [series], xAxis, yAxis }
}

export function renderChart(input: ChartInput): Buffer {
  const option = getChartOption(input)
  const canvas = createCanvas(800, 600)
  const chart = echarts.init(canvas, input.theme ?? 'light')
  try {
    chart.setOption(option)
    return canvas.toBuffer('image/png')
  }
  finally {
    chart.dispose()
  }
}
