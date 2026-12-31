import { Buffer } from 'node:buffer'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveImage } from '../src/storage'

const mocks = vi.hoisted(() => ({ send: vi.fn(), destroy: vi.fn(), client: vi.fn(), sign: vi.fn() }))
vi.mock('@aws-sdk/client-s3', async (importOriginal) => {
  const sdk = await importOriginal<typeof import('@aws-sdk/client-s3')>()
  return {
    ...sdk,
    S3Client: class {
      constructor(config: unknown) { mocks.client(config) }
      send = mocks.send
      destroy = mocks.destroy
    },
  }
})
vi.mock('@aws-sdk/s3-request-presigner', () => ({ getSignedUrl: mocks.sign }))

let directory: string
const image = Buffer.from('png fixture')

beforeEach(async () => {
  vi.clearAllMocks()
  directory = await mkdtemp(join(tmpdir(), 'echarts-storage-'))
  vi.stubEnv('STORAGE_MODE', 'local')
  vi.stubEnv('STORAGE_LOCAL_DIR', directory)
  vi.stubEnv('STORAGE_URL_MODE', 'public')
  vi.stubEnv('STORAGE_URL_EXPIRES_IN', '3600')
  vi.stubEnv('S3_BUCKET', 'test-bucket')
  vi.stubEnv('S3_REGION', 'us-east-1')
  vi.stubEnv('S3_PUBLIC_BASE_URL', 'https://cdn.example.com/images///')
  vi.stubEnv('S3_ENDPOINT', 'https://s3.example.com')
  vi.stubEnv('S3_FORCE_PATH_STYLE', 'true')
  mocks.send.mockResolvedValue({})
  mocks.sign.mockResolvedValue('https://signed.example.com/chart')
})

afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(directory, { recursive: true, force: true })
})

describe('local storage', () => {
  it('writes unique PNG paths and ignores S3 URL settings', async () => {
    vi.stubEnv('STORAGE_URL_MODE', 'invalid')
    const [first, second] = await Promise.all([saveImage(image), saveImage(image)])
    expect(first).not.toBe(second)
    expect(first.startsWith(directory)).toBe(true)
    expect(first.endsWith('.png')).toBe(true)
    expect(await readFile(first)).toEqual(image)
  })

  it('resolves relative paths from the working directory', async () => {
    const relative = join('tmp', basename(directory))
    vi.stubEnv('STORAGE_LOCAL_DIR', relative)
    try {
      const path = await saveImage(image)
      expect(path.startsWith(resolve(relative))).toBe(true)
    }
    finally {
      await rm(relative, { recursive: true, force: true })
    }
  })

  it('preserves existing files on write failure', async () => {
    const path = join(directory, 'file')
    await writeFile(path, 'keep')
    vi.stubEnv('STORAGE_LOCAL_DIR', path)
    await expect(saveImage(image)).rejects.toThrow()
    expect(await readFile(path, 'utf8')).toBe('keep')
  })
})

describe('s3 storage', () => {
  beforeEach(() => vi.stubEnv('STORAGE_MODE', 's3'))

  it('uploads a PNG and returns a public URL', async () => {
    const url = await saveImage(image)
    expect(mocks.client).toHaveBeenCalledWith({ region: 'us-east-1', endpoint: 'https://s3.example.com', forcePathStyle: true })
    const command = mocks.send.mock.calls[0][0]
    expect(command.input).toMatchObject({ Bucket: 'test-bucket', Body: image, ContentType: 'image/png' })
    expect(url).toBe(`https://cdn.example.com/images/${command.input.Key}`)
    expect(mocks.destroy).toHaveBeenCalledOnce()
  })

  it('signs the uploaded object using the configured lifetime and AWS region fallback', async () => {
    vi.stubEnv('STORAGE_URL_MODE', 'signed')
    vi.stubEnv('STORAGE_URL_EXPIRES_IN', '604800')
    vi.stubEnv('S3_PUBLIC_BASE_URL', '')
    vi.stubEnv('S3_REGION', '')
    vi.stubEnv('AWS_REGION', 'eu-west-1')
    expect(await saveImage(image)).toBe('https://signed.example.com/chart')
    expect(mocks.client).toHaveBeenCalledWith(expect.objectContaining({ region: 'eu-west-1' }))
    expect(mocks.sign.mock.calls[0][1].input).toEqual({ Bucket: 'test-bucket', Key: mocks.send.mock.calls[0][0].input.Key })
    expect(mocks.sign.mock.calls[0][2]).toEqual({ expiresIn: 604800 })
    expect(mocks.destroy).toHaveBeenCalledOnce()
  })

  it.each(['0', '604801', '1.5', 'invalid'])('rejects invalid signed URL expiry %s before uploading', async (value) => {
    vi.stubEnv('STORAGE_URL_MODE', 'signed')
    vi.stubEnv('STORAGE_URL_EXPIRES_IN', value)
    await expect(saveImage(image)).rejects.toThrow('STORAGE_URL_EXPIRES_IN')
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it.each([
    ['STORAGE_MODE', 'unknown'],
    ['STORAGE_URL_MODE', 'unknown'],
    ['S3_BUCKET', ''],
    ['S3_PUBLIC_BASE_URL', ''],
    ['S3_PUBLIC_BASE_URL', 'file:///tmp'],
    ['S3_PUBLIC_BASE_URL', 'https://user:password@example.com'],
  ])('rejects invalid configuration %s=%s before uploading', async (key, value) => {
    vi.stubEnv(key, value)
    await expect(saveImage(image)).rejects.toThrow()
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it('propagates upload failures and releases the client', async () => {
    mocks.send.mockRejectedValueOnce(new Error('upload failed'))
    await expect(saveImage(image)).rejects.toThrow('upload failed')
    expect(mocks.destroy).toHaveBeenCalledOnce()
  })
})
