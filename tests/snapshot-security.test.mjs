import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { snapshotApi } from '../scripts/snapshots/store.mjs'

test('snapshot storage enforces its origin, size and input policies', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'gontainer-snapshots-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const origin = 'https://docs.example'
  const handle = snapshotApi(directory, origin)
  const server = createServer((req, res) => handle(req, res, () => res.writeHead(404).end()))
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/api/forks'
  const project = { files: { '/src/App.vue': '<template>Hello</template>' }, packages: [] }
  const body = JSON.stringify(project)
  function post(payload, headers = {}) {
    return fetch(endpoint, { method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers }, body: payload })
  }

  assert.equal((await post(body, { origin: 'https://other.example' })).status, 403)
  assert.equal((await post(body, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await post('{')).status, 400)
  assert.equal((await post('{}')).status, 400)
  assert.equal((await post(JSON.stringify({ ...project, packages: Array(129).fill('example') }))).status, 400)
  assert.equal((await post(' '.repeat(512 * 1024) + body)).status, 413)
  assert.deepEqual(await readdir(directory), [])

  const saved = await post(body)
  assert.equal(saved.status, 201)
  const { id } = await saved.json()
  const restored = await fetch(endpoint + '/' + id, { headers: { origin } })
  assert.equal(restored.status, 200)
  assert.equal(restored.headers.get('access-control-allow-origin'), origin)
  assert.equal(restored.headers.get('x-content-type-options'), 'nosniff')
  assert.deepEqual(await restored.json(), project)
})
