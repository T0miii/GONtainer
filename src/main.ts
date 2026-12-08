import { createApp } from 'vue'
import App from './App.vue'
import { createProject } from './project'
import { readFork } from './forks'
import { createVueSandbox } from './sandbox'
import './workspace.css'

async function start() {
  const files = createProject()
  const inputExample = new URLSearchParams(location.search).get('example') === 'text-input'
  if (inputExample) files['/src/App.vue'] = (await import('./docs/TextInput.vue?raw')).default
  let project = files
  let packages: string[] = []
  let shared = false
  let notice = ''
  if (location.hash === '#draft' || location.hash.startsWith('#fork=')) {
    try {
      const fork = await readFork(location.hash)
      project = fork.files
      packages = fork.packages
      shared = true
    } catch {
      notice = 'Could not open this fork. Check the link and snapshot service, then reload. Showing the original example.'
    }
  }
  const runtime = createVueSandbox(project)
  if (packages.length) {
    try {
      await runtime.install(...packages)
      if ('/package.json' in project) runtime.fs.writeFile('/package.json', project['/package.json'])
    } catch (error) {
      notice = 'Could not restore packages. Retry in the terminal: npm install ' + packages.join(' ') + '. ' + String(error)
    }
  }
  createApp(App, { runtime, inputExample, shared, notice }).mount('#app')
}

void start()

window.addEventListener('hashchange', event => {
  if ([event.oldURL, event.newURL].some(url => new URL(url).hash.startsWith('#fork='))) location.reload()
})
