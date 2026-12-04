import template from './Starter.vue?raw'
import logo from './assets/gontainer.svg?inline'

// Mount a single self-contained SFC, including its image, in the sandbox.
export default template.replace('./assets/gontainer.svg', () => logo)
