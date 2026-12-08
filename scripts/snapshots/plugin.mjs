import { snapshotApi } from './store.mjs'

const configure = server => server.middlewares.use(snapshotApi('.gontainer-snapshots'))
export default {
  name: 'local-snapshot-api',
  configureServer(server) { configure(server) },
  configurePreviewServer(server) { configure(server) },
}
