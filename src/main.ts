import { createApp } from 'vue'
import App from './App.vue'
import { createProject } from './project'
import './workspace.css'

async function start() {
  const files = createProject()
  const inputExample = new URLSearchParams(location.search).get('example') === 'text-input'
  if (inputExample) files['/src/App.vue'] = (await import('./docs/TextInput.vue?raw')).default
  createApp(App, { files, inputExample }).mount('#app')
}

void start()
