<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

const props = defineProps<{ controls?: string }>()
const ratio = defineModel<number>({ required: true })
const direction = typeof window !== 'undefined' ? window.matchMedia('(max-width: 760px)') : undefined
const stacked = ref(direction?.matches ?? false)
function updateDirection() { stacked.value = direction?.matches ?? false }
onMounted(() => direction?.addEventListener('change', updateDirection))
onUnmounted(() => direction?.removeEventListener('change', updateDirection))

const dragging = ref(false)
let offset = 0
function resize(value: number) {
  ratio.value = Math.max(20, Math.min(80, Math.round(value)))
}
function start(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0) return
  const handle = event.currentTarget as HTMLElement
  const rect = handle.getBoundingClientRect()
  offset = stacked.value ? event.clientY - rect.top : event.clientX - rect.left
  handle.setPointerCapture(event.pointerId)
  dragging.value = true
}
function move(event: PointerEvent) {
  const handle = event.currentTarget as HTMLElement
  if (!handle.hasPointerCapture(event.pointerId)) return
  const box = handle.parentElement!.getBoundingClientRect()
  const available = stacked.value ? box.height - handle.offsetHeight : box.width - handle.offsetWidth
  const position = stacked.value ? event.clientY - box.top : event.clientX - box.left
  if (available > 0) resize(100 * (position - offset) / available)
}
function navigate(event: KeyboardEvent) {
  if (event.key === 'Home') resize(20)
  else if (event.key === 'End') resize(80)
  else if (event.key === (stacked.value ? 'ArrowUp' : 'ArrowLeft')) resize(ratio.value - 5)
  else if (event.key === (stacked.value ? 'ArrowDown' : 'ArrowRight')) resize(ratio.value + 5)
  else return
  event.preventDefault()
}
</script>
<template>
  <div class="divider" :class="{ dragging }" role="separator" aria-label="Resize editor and preview"
    :aria-controls="props.controls" :aria-orientation="stacked ? 'horizontal' : 'vertical'"
    :aria-valuenow="ratio" :aria-valuetext="ratio + '% editor'" :aria-valuemin="20" :aria-valuemax="80" tabindex="0"
    @pointerdown="start" @pointermove="move" @lostpointercapture="dragging = false" @keydown="navigate" />
</template>

<style scoped>
.divider { display: grid; place-items: center; flex: 0 0 16px; touch-action: none; user-select: none; cursor: col-resize; }
.divider::after { content: ''; width: 4px; height: 38px; border-radius: 5px; background: var(--gontainer-border, GrayText); }
.divider:hover::after, .divider:focus-visible::after, .divider.dragging::after { background: var(--gontainer-accent, Highlight); }
@media (max-width: 760px) {
  .divider { cursor: row-resize; }
  .divider::after { width: 38px; height: 4px; }
}
</style>
