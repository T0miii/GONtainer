import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: 'dist/editor',
    lib: { entry: 'src/editor.ts', formats: ['es'], fileName: 'index', cssFileName: 'editor' },
    rolldownOptions: { external: ['vue'] },
  },
})
