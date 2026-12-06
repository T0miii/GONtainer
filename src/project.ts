import starter from './starter'
import manifest from '../package.json'
import tsconfig from '../tsconfig.json?raw'

export function createProject(): Record<string, string> {
  const pkg = {
    name: 'gontainer-app',
    private: true,
    version: '0.0.0',
    type: 'module',
    scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview', lint: 'oxlint' },
    dependencies: { vue: manifest.devDependencies.vue },
    devDependencies: {
      vite: manifest.devDependencies.vite,
      '@vitejs/plugin-vue': manifest.devDependencies['@vitejs/plugin-vue'],
      oxlint: manifest.devDependencies.oxlint,
      typescript: manifest.devDependencies.typescript,
    },
  }
  return {
    '/src/App.vue': starter,
    '/src/main.ts': `import { createApp } from 'vue'
import App from './App.vue'

createApp(App).mount('#app')
`,
    '/index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>GONtainer app</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`,
    '/package.json': JSON.stringify(pkg, null, 2) + '\n',
    '/vite.config.ts': `import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({ plugins: [vue()] })
`,
    '/tsconfig.json': tsconfig,
  }
}
