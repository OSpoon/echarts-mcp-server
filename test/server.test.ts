import type { AddressInfo } from 'node:net'
import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { afterEach, expect, it, vi } from 'vitest'
import { createHttpApp } from '../src/http'

const cli = fileURLToPath(new URL('../dist/cli.mjs', import.meta.url))
const chart = { title: 'Sales', type: 'bar', seriesName: 'Revenue', data: [['Apple', 100], ['Banana', 200]] }

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

it('serves independent HTTP clients, validates tools and saves PNGs', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'echarts-http-'))
  vi.stubEnv('STORAGE_MODE', 'local')
  vi.stubEnv('STORAGE_LOCAL_DIR', directory)
  const server = createHttpApp().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const clients = [new Client({ name: 'test-one', version: '1' }), new Client({ name: 'test-two', version: '1' })]
  try {
    await Promise.all(clients.map(client => client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)))))
    const tools = await Promise.all(clients.map(client => client.listTools()))
    for (const list of tools)
      expect(list.tools.map(tool => tool.name)).toEqual(['get-chart'])
    const result = await clients[0].callTool({ name: 'get-chart', arguments: chart })
    expect(result.isError).not.toBe(true)
    const content = result.content as { type: string, text: string }[]
    expect((await readFile(content[0].text)).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')

    const invalid = await clients[1].callTool({ name: 'get-chart', arguments: { ...chart, type: 'invalid' } })
    expect(invalid.isError).toBe(true)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const badRows = await clients[0].callTool({ name: 'get-chart', arguments: { ...chart, type: 'tree' } })
    expect(badRows.isError).toBe(true)
    expect((badRows.content as { type: string, text: string }[])[0].text).toContain('Invalid chart input:')
    const badRadar = await clients[0].callTool({
      name: 'get-chart',
      arguments: { title: 'Radar', type: 'radar', data: [{ name: 'A', value: [1, 2] }] },
    })
    expect(badRadar.isError).toBe(true)
    expect((badRadar.content as { type: string, text: string }[])[0].text).toContain('Radar charts require non-empty indicators')
    vi.stubEnv('STORAGE_MODE', 'invalid')
    const storageFailure = await clients[0].callTool({ name: 'get-chart', arguments: chart })
    expect(storageFailure.isError).toBe(true)
    expect((storageFailure.content as { type: string, text: string }[])[0].text).toBe('Failed to save chart image. Check server storage configuration.')
    expect(error).toHaveBeenCalled()

    expect((await fetch(base)).status).toBe(200)
    for (const method of ['GET', 'DELETE']) {
      const response = await fetch(`${base}/mcp`, { method })
      expect(response.status).toBe(405)
      expect(response.headers.get('allow')).toBe('POST')
    }
    const reboundStatus = await new Promise<number | undefined>((resolve, reject) => {
      const req = request(`${base}/mcp`, { method: 'POST', headers: { host: 'evil.example.com' } }, (res) => {
        res.resume()
        resolve(res.statusCode)
      })
      req.on('error', reject)
      req.end()
    })
    expect(reboundStatus).toBe(403)
  }
  finally {
    await Promise.all(clients.map(client => client.close()))
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    await rm(directory, { recursive: true, force: true })
  }
})

it('runs the published CLI over stdio without non-protocol stdout', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'echarts-stdio-'))
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [cli, '--stdio'],
    env: { PATH: process.env.PATH ?? '', STORAGE_MODE: 'local', STORAGE_LOCAL_DIR: directory },
    stderr: 'pipe',
  })
  const client = new Client({ name: 'stdio-test', version: '1' })
  let stderr = ''
  transport.stderr?.on('data', (data) => {
    stderr += String(data)
  })
  try {
    await client.connect(transport)
    expect((await client.listTools()).tools[0].name).toBe('get-chart')
    const result = await client.callTool({ name: 'get-chart', arguments: { ...chart, theme: 'dark' } })
    expect(result.isError).not.toBe(true)
    const content = result.content as { type: string, text: string }[]
    expect((await readFile(content[0].text)).readUInt32BE(16)).toBe(800)
    expect(stderr).toContain('running on stdio')
  }
  finally {
    await client.close()
    await rm(directory, { recursive: true, force: true })
  }
})

it('exits with a failure status for an invalid HTTP port', () => {
  const result = spawnSync(process.execPath, [cli], { env: { ...process.env, SERVER_PORT: 'invalid' }, encoding: 'utf8', timeout: 10000 })
  expect(result.status).toBe(1)
  expect(result.stderr).toContain('SERVER_PORT must be an integer')
  expect(result.stdout).toBe('')
})

it('returns HTTP 500 when MCP request handling fails', async () => {
  const { McpServer } = await import('@modelcontextprotocol/sdk/server/mcp.js')
  const connect = vi.spyOn(McpServer.prototype, 'connect').mockRejectedValueOnce(new Error('connect failed'))
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const server = createHttpApp().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  try {
    const response = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    })
    expect(response.status).toBe(500)
    expect(await response.json()).toMatchObject({ error: { code: -32603, message: 'Internal server error' } })
    expect(connect).toHaveBeenCalledOnce()
    expect(error).toHaveBeenCalled()
  }
  finally {
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()))
  }
})
