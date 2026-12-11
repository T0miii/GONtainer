import { Readable } from 'node:stream'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, expect, vi } from 'vitest'
import { snapshotApi } from '../scripts/snapshots/store.mjs'
import plugin from '../scripts/snapshots/plugin.mjs'

test('dev and preview servers both register the snapshot middleware', () => {
  const use = vi.fn()
  for (const hook of [plugin.configureServer, plugin.configurePreviewServer]) hook({ middlewares: { use } })
  expect(use.mock.calls).toEqual([[expect.any(Function)], [expect.any(Function)]])
})

test('snapshot storage validates requests before writing and only returns saved snapshots', async ({
  onTestFinished,
}) => {
  const dir = await mkdtemp(join(tmpdir(), 'gon-snap-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const api = snapshotApi(dir)
  const project = { files: { '/src/App.vue': 'example' }, packages: [] }
  async function send(method, url = '/api/forks', body = JSON.stringify(project), headers = {}) {
    const req = Object.assign(Readable.from([Buffer.from(body)]), {
      method,
      url,
      headers: { host: 'localhost', 'content-type': 'application/json', ...headers },
    })
    const res = {
      setHeader: vi.fn(),
      writeHead(status) {
        this.status = status
        return this
      },
      end(data) {
        this.data = data && JSON.parse(data)
      },
    }
    await api(req, res, () => res.writeHead(404))
    return res
  }
  const created = await send('POST')
  expect(created.status).toBe(201)
  const url = '/api/forks/' + created.data.id
  expect((await send('GET', url)).data).toEqual(project)
  expect((await send('OPTIONS', url, '', { origin: 'http://localhost' })).status).toBe(204)
  for (const [method, path, body, headers, status] of [
    ['PUT', url, '', {}, 405],
    ['GET', '/other', '', {}, 404],
    ['GET', '/api/forks/' + '00000000-0000-0000-0000-000000000000', '', {}, 404],
    ['POST', undefined, 'bad', {}, 400],
    ['POST', undefined, '{}', {}, 400],
    ['POST', undefined, 'x'.repeat(524289), {}, 413],
    ['POST', undefined, '', { origin: 'https://other.invalid' }, 403],
    ['POST', undefined, '', { 'content-type': 'text/plain' }, 415],
  ])
    expect((await send(method, path, body, headers)).status).toBe(status)
})

test.skipIf(process.platform === 'win32')(
  'a valid snapshot ID cannot redirect reads through a symbolic link',
  async ({ onTestFinished }) => {
    const { symlink, writeFile } = await import('node:fs/promises')
    const root = await mkdtemp(join(tmpdir(), 'gon-store-'))
    onTestFinished(() => rm(root, { recursive: true, force: true }))
    const id = '00000000-0000-4000-8000-000000000000'
    await writeFile(join(root, 'private.json'), JSON.stringify({ private: true }))
    await symlink('private.json', join(root, id))
    const res = {
      writeHead(status) {
        this.status = status
      },
      end: vi.fn(),
    }
    await snapshotApi(root)({ method: 'GET', url: '/api/forks/' + id, headers: {} }, res, () => {})
    expect(res.status).toBe(404)
    expect(res.end).toHaveBeenCalledWith(JSON.stringify({ error: 'Snapshot not found.' }))
  },
)
