<script setup lang="ts">
defineProps<{ expanded: boolean; explorerId: string; shortcuts: boolean }>()
defineEmits<{ toggle: []; shortcuts: [] }>()
</script>

<template>
<div class="explorer-rail">
  <button type="button" :aria-label="expanded ? 'Collapse file explorer' : 'Expand file explorer'" :title="expanded ? 'Collapse explorer' : 'Expand explorer'"
    :aria-controls="explorerId" :aria-expanded="expanded" @click="$emit('toggle')">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h7l4 4v11H8zM15 3v5h4M5 7H3v14h11v-1"/></svg>
  </button>
  <button type="button" v-if="shortcuts" class="shortcut-trigger" title="Keyboard shortcuts" aria-label="Keyboard shortcuts"
    aria-haspopup="dialog" @click="$emit('shortcuts')">
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M5 9h2m2 0h2m2 0h2m2 0h2M5 12h2m2 0h2m2 0h2m2 0h2M7 15h10"/></svg>
  </button>
</div>
</template>

<style scoped>
.explorer-rail { flex: 0 0 36px; border-right: 1px solid var(--gontainer-border, light-dark(#d5d4dd, #43444e)); background: var(--gontainer-toolbar, light-dark(#f1f1f4, #292a32)); }
.explorer-rail button { display: grid; place-items: center; width: 100%; height: 48px; color: var(--gontainer-muted, light-dark(#605e68, #bdbbc8)); background: transparent; border: 0; cursor: pointer; }
.explorer-rail button[aria-expanded=true] { color: var(--gontainer-accent, light-dark(#6540ae, #c8a9ff)); box-shadow: inset 2px 0 var(--gontainer-accent, light-dark(#6540ae, #c8a9ff)); }
.explorer-rail svg { width: 20px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linejoin: round; }
.explorer-rail { display: flex; flex-direction: column; }
.shortcut-trigger { margin-top: auto; }
</style>
