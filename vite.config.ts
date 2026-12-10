import snapshotPlugin from './scripts/snapshots/plugin.mjs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: './',
  plugins: [vue(), snapshotPlugin],
  build: {
    license: { fileName: 'THIRD-PARTY-NOTICES.md' },
    rolldownOptions: {
      input: { playground: 'index.html', docs: 'docs/index.html', gontainer: 'src/sandbox.ts', snapshot: 'src/snapshot.ts' },
      preserveEntrySignatures: 'strict',
      output: {
        entryFileNames: chunk => ['gontainer', 'snapshot'].includes(chunk.name) ? '[name].js' : 'assets/[name]-[hash].js',
      },
    },
  },
})
