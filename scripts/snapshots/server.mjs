import { createServer } from 'node:http'
import { snapshotApi } from './store.mjs'

const api = snapshotApi(process.env.SNAPSHOT_DIR || '.gontainer-snapshots', process.env.PLAYGROUND_ORIGIN)
createServer((req, res) => api(req, res, () => res.writeHead(404).end()))
  .listen(Number(process.env.PORT || 8787), process.env.HOST || '127.0.0.1')
