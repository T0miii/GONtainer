<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'

const props = defineProps<{ forking?: boolean; canFormat: boolean; formatting: boolean; publishing: boolean; actions?: readonly string[] }>()
const emit = defineEmits<{ format: []; fork: []; share: []; run: [] }>()
const menu = ref<HTMLDetailsElement>()
const actions = computed(() => [
  { id: 'format', label: props.formatting ? 'Formatting…' : 'Format', disabled: !props.canFormat || props.formatting, execute: () => emit('format') },
  { id: 'fork', label: props.forking ? 'Forking…' : 'Fork', disabled: props.forking, execute: () => emit('fork') },
  { id: 'share', label: props.publishing ? 'Sharing…' : 'Share', disabled: props.publishing, execute: () => emit('share') },
].filter(action => !props.actions || props.actions.includes(action.id)))
function closeMenu() {
  if (!menu.value?.open) return
  menu.value.open = false
  menu.value.querySelector('summary')?.focus()
}
function outside(event: PointerEvent) {
  if (menu.value && !menu.value.contains(event.target as Node)) menu.value.open = false
}
onMounted(() => document.addEventListener('pointerdown', outside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside))
</script>

<template>
  <div class="editor-actions" role="group" aria-label="Project actions">
    <button v-for="action in actions" :key="action.label" type="button" class="wide-action"
      :disabled="action.disabled" @click="action.execute()">{{ action.label }}</button>
    <details v-if="actions.length" ref="menu" class="action-overflow" @keydown.esc.stop="closeMenu">
      <summary aria-label="More editor actions" title="More editor actions">•••</summary>
      <div class="action-list">
        <button v-for="action in actions" :key="action.label" type="button" :disabled="action.disabled"
          @click="closeMenu(); action.execute()">{{ action.label }}</button>
      </div>
    </details>
    <button v-if="!props.actions || props.actions.includes('run')" type="button" class="run-action" @click="emit('run')"><svg aria-hidden="true" viewBox="0 0 12 12" width="12" height="12"><path fill="currentColor" d="M2 1v10l9-5z"/></svg> Run</button>
  </div>
</template>

<style scoped>
.editor-actions button, .action-overflow summary {
  font: inherit; color: inherit; background: var(--gontainer-surface, light-dark(#fff, #202128));
  border: 1px solid var(--gontainer-border, light-dark(#d5d4dd, #43444e)); border-radius: 5px; padding: 4px 7px; cursor: pointer;
}
.editor-actions { position: relative; display: flex; align-items: center; gap: 4px; flex: none; margin-left: auto; padding: 3px; font-size: .8rem; }
.editor-actions .run-action { display: inline-flex; align-items: center; gap: 4px; background: var(--gontainer-accent, light-dark(#6540ae, #c8a9ff)); color: var(--gontainer-on-accent, light-dark(#fff, #231332)); border-color: transparent; }
.editor-actions button:disabled { opacity: .55; cursor: default; }
.action-overflow { display: none; }
.action-overflow summary { display: block; list-style: none; }
.action-overflow summary::-webkit-details-marker { display: none; }
.action-list { position: absolute; z-index: 4; top: 100%; right: 3px; min-width: 7rem; display: grid; padding: 4px; border: 1px solid var(--gontainer-border, light-dark(#d5d4dd, #43444e)); border-radius: 6px; background: var(--gontainer-surface, light-dark(#fff, #202128)); box-shadow: 0 4px 10px #0002; }
.action-list button { text-align: left; border: 0; }
.editor-actions button:not(:disabled):not(.run-action):hover { background: var(--selected, color-mix(in srgb, currentColor 12%, transparent)); }
@container editor-column (max-width: 440px) {
  .editor-actions .wide-action { display: none; }
  .action-overflow { display: block; }
}
</style>
