#!/usr/bin/env node
import process from 'node:process'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { config } from 'dotenv'
import { createHttpApp } from './http'
import { createServer } from './server'

config({ quiet: true })

async function main(): Promise<void> {
  if (process.argv.includes('--stdio')) {
    await createServer().connect(new StdioServerTransport())
    console.error('ECharts MCP Server running on stdio')
    return
  }
  const port = Number(process.env.SERVER_PORT || 8081)
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('SERVER_PORT must be an integer from 1 to 65535')
  const server = createHttpApp().listen(port, '127.0.0.1', () => {
    console.error(`ECharts MCP Server running at http://127.0.0.1:${port}/mcp`)
  })
  server.on('error', (error) => {
    console.error(error)
    process.exitCode = 1
  })
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
