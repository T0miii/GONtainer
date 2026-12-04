<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import type { highlighter } from './highlight'

const props = defineProps<{ path: string }>()
const source = defineModel<string>({ required: true })
const input = ref<HTMLTextAreaElement>()
const gutter = ref<HTMLElement>()
const paint = ref<HTMLElement>()
const engine = shallowRef<Awaited<typeof highlighter>>()
onMounted(async () => {
  // Plain text remains editable while the bundled grammar initializes.
  engine.value = await (await import('./highlight')).highlighter
})

const numbers = computed(() => source.value.split('\n').map((_, i) => i + 1).join('\n'))
const languages: Record<string, string> = { ts: 'typescript', html: 'html', json: 'json', vue: 'vue' }
const lines = computed(() => engine.value?.codeToTokens(source.value, {
  lang: languages[props.path.split('.').pop()!] || 'text',
  theme: 'dark-plus',
}).tokens)

function syncScroll() {
  if (!input.value) return
  const { scrollLeft, scrollTop } = input.value
  if (gutter.value) gutter.value.style.transform = `translateY(${-scrollTop}px)`
  if (paint.value) paint.value.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`
}

defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div id="editor-panel" role="tabpanel" :aria-label="path" class="code-area">
    <div class="gutter" aria-hidden="true"><pre ref="gutter">{{ numbers }}</pre></div>
    <div class="edit-surface">
      <pre ref="paint" aria-hidden="true" class="paint"><template v-for="(line, i) in lines" :key="i"><span v-for="token in line" :key="token.offset" :style="{ color: token.color }">{{ token.content }}</span>{{ i + 1 < lines!.length ? '\n' : '' }}</template></pre>
      <textarea id="source" ref="input" v-model="source" :class="{ colored: lines }" :aria-label="path"
        spellcheck="false" wrap="off" autocomplete="off" autocapitalize="off" @scroll="syncScroll"></textarea>
    </div>
  </div>
</template>

<style scoped>
.code-area { flex: 1; min-height: 0; display: flex; background: #16191e; }
pre, textarea { margin: 0; font: .875rem/1.7 var(--mono); tab-size: 2; font-variant-ligatures: none; white-space: pre; }
.gutter { min-width: 42px; overflow: hidden; color: #858a92; text-align: right; user-select: none; }
.gutter pre { padding: 17px 12px; }
.edit-surface { flex: 1; min-width: 0; position: relative; overflow: hidden; }
.paint, textarea { position: absolute; top: 0; left: 0; padding: 17px 16px 17px 4px; }
.paint { width: max-content; color: #d4d4d4; pointer-events: none; user-select: none; }
textarea { width: 100%; height: 100%; resize: none; border: 0; background: transparent; color: #d4d4d4; caret-color: #fff; color-scheme: dark; }
textarea.colored { color: transparent; }
textarea::selection { background: #264f78; color: white; }
@media (forced-colors: active) {
  .paint { display: none; }
  textarea.colored { color: CanvasText; caret-color: auto; }
}
</style>
