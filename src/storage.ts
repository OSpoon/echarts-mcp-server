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

import type { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

export async function saveImage(image: Buffer): Promise<string> {
  const mode = process.env.STORAGE_MODE || 'local'
  const fileName = `${randomUUID()}.png`
  if (mode === 'local') {
    const directory = resolve(process.env.STORAGE_LOCAL_DIR || 'tmp')
    await mkdir(directory, { recursive: true })
    const path = resolve(directory, fileName)
    await writeFile(path, image, { flag: 'wx' })
    return path
  }
  if (mode !== 's3')
    throw new Error(`Unsupported STORAGE_MODE: ${mode}`)

  const urlMode = process.env.STORAGE_URL_MODE || 'public'
  if (urlMode !== 'public' && urlMode !== 'signed')
    throw new Error('STORAGE_URL_MODE must be "public" or "signed"')
  const bucket = process.env.S3_BUCKET
  const region = process.env.S3_REGION || process.env.AWS_REGION
  if (!bucket || !region)
    throw new Error('S3 storage requires S3_BUCKET and S3_REGION (or AWS_REGION)')

  const publicBaseUrl = process.env.S3_PUBLIC_BASE_URL
  if (urlMode === 'public' && !publicBaseUrl)
    throw new Error('Public S3 URLs require S3_PUBLIC_BASE_URL')
  if (urlMode === 'public') {
    const url = new URL(publicBaseUrl!)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
      throw new Error('S3_PUBLIC_BASE_URL must be an HTTP(S) URL without credentials, query or fragment')
  }
  const expiresIn = Number(process.env.STORAGE_URL_EXPIRES_IN || 3600)
  if (urlMode === 'signed' && (!Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > 604800))
    throw new Error('STORAGE_URL_EXPIRES_IN must be an integer from 1 to 604800 seconds')

  const client = new S3Client({
    region,
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
  })
  const key = `charts/${fileName}`
  try {
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: image, ContentType: 'image/png' }))
    if (urlMode === 'signed')
      return await getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn })
    return `${publicBaseUrl!.replace(/\/+$/, '')}/${key}`
  }
  finally {
    client.destroy()
  }
}
