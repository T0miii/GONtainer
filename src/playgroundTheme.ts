import { computed, ref, watchEffect } from 'vue'

type Mode = 'system' | 'light' | 'dark'
const validMode = (value: unknown): value is Mode => value === 'light' || value === 'dark' || value === 'system'
const initial = new URLSearchParams(location.search).get('theme')
export const mode = ref<Mode>(validMode(initial) ? initial : 'system')
const preference = matchMedia('(prefers-color-scheme: dark)')
const systemDark = ref(preference.matches)
preference.addEventListener('change', event => { systemDark.value = event.matches })
export const dark = computed(() => mode.value === 'dark' || (mode.value === 'system' && systemDark.value))
watchEffect(() => { document.documentElement.dataset.theme = dark.value ? 'dark' : 'light' })

const tokens = ['background', 'surface', 'editor', 'toolbar', 'text', 'muted', 'border', 'accent', 'on-accent']
window.addEventListener('message', ({ source, origin, data }) => {
  if (window.parent === window || source !== window.parent || origin !== location.origin ||
      data?.type !== 'gontainer:theme') return
  if (validMode(data.mode)) mode.value = data.mode
  if (!data.colors || typeof data.colors !== 'object') return
  for (const token of tokens) {
    const color = data.colors[token]
    const property = '--gontainer-' + token
    if (color === null) document.documentElement.style.removeProperty(property)
    else if (typeof color === 'string' && CSS.supports('color', color))
      document.documentElement.style.setProperty(property, color)
  }
})
