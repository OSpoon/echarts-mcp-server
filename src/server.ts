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

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { ZodError } from 'zod'
import { version } from '../package.json'
import { chartInputSchema, renderChart } from './chart'
import { saveImage } from './storage'

function formatChartError(error: unknown): string {
  if (error instanceof ZodError)
    return `Invalid chart input: ${error.issues.map(issue => issue.message).join('; ')}`
  if (error instanceof Error)
    return `Invalid chart input: ${error.message}`
  return 'Failed to generate chart. Check input data.'
}

export function createServer(): McpServer {
  const server = new McpServer({ name: 'echarts', version })
  server.registerTool('get-chart', {
    description: 'Generate an 800 × 600 PNG chart with Apache ECharts and return its local path or S3 URL.',
    inputSchema: chartInputSchema,
  }, async (input) => {
    let image
    try {
      image = renderChart(input)
    }
    catch (error) {
      console.error('Failed to generate chart:', error)
      return { isError: true, content: [{ type: 'text', text: formatChartError(error) }] }
    }
    try {
      const url = await saveImage(image)
      return { content: [{ type: 'text', text: url }] }
    }
    catch (error) {
      console.error('Failed to save chart:', error)
      return { isError: true, content: [{ type: 'text', text: 'Failed to save chart image. Check server storage configuration.' }] }
    }
  })
  return server
}
