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

import type { EChartsOption } from 'echarts'
import type { Buffer } from 'node:buffer'
import type { ChartInput, ChartParsed } from './charts/shared'
import { createCanvas } from 'canvas'
import * as echarts from 'echarts'
import { buildMultiSeriesCartesian, buildSingleCartesianOption } from './charts/cartesian'
import { buildHeatmapOption } from './charts/heatmap'
import { buildHierarchyOption } from './charts/hierarchy'
import { buildProportionOption } from './charts/proportion'
import { buildRadarOption } from './charts/radar'
import { buildGraphOption, buildSankeyOption } from './charts/relation'
import { chartInputSchema } from './charts/shared'
import { buildStatRangeOption } from './charts/stat-range'

export { chartInputSchema }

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

type PlatformCanvas = ReturnType<NonNullable<Parameters<typeof echarts.setPlatformAPI>[0]['createCanvas']>>

echarts.setPlatformAPI({
  createCanvas: () => createCanvas(1, 1) as PlatformCanvas,
})

const optionBuilders: Record<ChartParsed['type'], (parsed: ChartParsed) => EChartsOption> = {
  bar: buildSingleCartesianOption,
  line: buildSingleCartesianOption,
  scatter: buildSingleCartesianOption,
  pie: parsed => buildProportionOption(parsed, 'pie'),
  funnel: parsed => buildProportionOption(parsed, 'funnel'),
  gauge: parsed => buildProportionOption(parsed, 'gauge'),
  tree: parsed => buildHierarchyOption(parsed, 'tree'),
  treemap: parsed => buildHierarchyOption(parsed, 'treemap'),
  sunburst: parsed => buildHierarchyOption(parsed, 'sunburst'),
  radar: buildRadarOption,
  heatmap: buildHeatmapOption,
  candlestick: parsed => buildStatRangeOption(parsed, 'candlestick'),
  boxplot: parsed => buildStatRangeOption(parsed, 'boxplot'),
  sankey: buildSankeyOption,
  graph: buildGraphOption,
}

export function getChartOption(input: ChartInput): EChartsOption {
  const parsed = chartInputSchema.parse(input)
  if (parsed.series)
    return buildMultiSeriesCartesian(parsed)
  if (parsed.data === undefined)
    throw new Error('Either data or series must be provided')
  return optionBuilders[parsed.type](parsed)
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
