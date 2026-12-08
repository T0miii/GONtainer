import snapshotPlugin from './scripts/snapshots/plugin.mjs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: './',
  plugins: [vue(), snapshotPlugin],
  build: {
    license: { fileName: 'THIRD-PARTY-NOTICES.md' },
    rolldownOptions: {
      input: { playground: 'index.html', docs: 'docs/index.html', gontainer: 'src/sandbox.ts' },
      preserveEntrySignatures: 'strict',
      output: {
        entryFileNames: chunk => chunk.name === 'gontainer' ? 'gontainer.js' : 'assets/[name]-[hash].js',
      },
    },
  },
})
