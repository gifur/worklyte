import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdir, rm, writeFile } from 'fs/promises'
import path from 'path'
import { createModelServer } from '../app/modelServer.js'

let tempRoot = null
let server = null

async function request(url, options = {}) {
  const response = await fetch(url, options)
  const body = await response.text()
  return {
    body,
    headers: response.headers,
    status: response.status
  }
}

describe('model server', () => {
  beforeEach(async () => {
    tempRoot = path.join(process.cwd(), `.tmp-model-server-${Date.now()}-${Math.random().toString(16).slice(2)}`)
    await mkdir(path.join(tempRoot, 'models', 'movenet'), { recursive: true })
    await writeFile(path.join(tempRoot, 'models', 'movenet', 'model.json'), '{"model":true}')
    await writeFile(path.join(tempRoot, 'models', 'movenet', 'weights.bin'), 'weights')
  })

  afterEach(async () => {
    if (server) {
      await server.stop()
      server = null
    }
    if (tempRoot) {
      await rm(tempRoot, { recursive: true, force: true })
      tempRoot = null
    }
  })

  it('serves model files under the assets route', async () => {
    server = createModelServer({
      assetsPath: tempRoot,
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      port: 0
    })
    expect(server.isRunning()).toBe(false)
    await server.start()
    expect(server.isRunning()).toBe(true)

    const response = await request(`${server.getUrl()}/assets/models/movenet/model.json`)

    expect(response.status).toBe(200)
    expect(response.body).toBe('{"model":true}')
    expect(response.headers.get('content-type')).toContain('application/json')
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
    expect(response.headers.get('etag')).toBeTruthy()
    expect(response.headers.get('last-modified')).toBeTruthy()
  })

  it('treats repeated start calls as no-ops while running', async () => {
    server = createModelServer({
      assetsPath: tempRoot,
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      port: 0
    })
    await server.start()
    const url = server.getUrl()

    await expect(server.start()).resolves.toBeUndefined()

    expect(server.getUrl()).toBe(url)
    expect(server.isRunning()).toBe(true)
  })

  it('returns 304 when cached model assets are fresh', async () => {
    server = createModelServer({
      assetsPath: tempRoot,
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      port: 0
    })
    await server.start()

    const first = await fetch(`${server.getUrl()}/assets/models/movenet/model.json`)
    const etag = first.headers.get('etag')
    const lastModified = first.headers.get('last-modified')
    const cached = await fetch(`${server.getUrl()}/assets/models/movenet/model.json`, {
      headers: {
        'If-None-Match': etag,
        'If-Modified-Since': lastModified
      }
    })

    expect(cached.status).toBe(304)
    expect(await cached.text()).toBe('')
    expect(cached.headers.get('etag')).toBe(etag)
  })

  it('supports HEAD requests for model assets', async () => {
    server = createModelServer({
      assetsPath: tempRoot,
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      port: 0
    })
    await server.start()

    const response = await fetch(`${server.getUrl()}/assets/models/movenet/weights.bin`, { method: 'HEAD' })

    expect(response.status).toBe(200)
    expect(response.headers.get('content-length')).toBe('7')
    expect(response.headers.get('content-type')).toContain('application/octet-stream')
  })

  it('rejects requests outside the assets directory', async () => {
    server = createModelServer({
      assetsPath: tempRoot,
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      port: 0
    })
    await server.start()

    const response = await request(`${server.getUrl()}/assets/%2e%2e%2fpackage.json`)

    expect(response.status).toBe(403)
  })

  it('returns 404 for non-assets routes', async () => {
    server = createModelServer({
      assetsPath: tempRoot,
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      port: 0
    })
    await server.start()

    const response = await request(`${server.getUrl()}/package.json`)

    expect(response.status).toBe(404)
  })
})
