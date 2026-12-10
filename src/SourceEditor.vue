<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { Complete, Suggestion, Problem } from './editor/completions'
import { completionEdit } from './editor/completionEdit'
import type { highlighter } from './highlight'

const props = withDefaults(defineProps<{ instanceId?: string; dark: boolean; path: string; highlight?: boolean; complete?: Complete; problems: Problem[] }>(), { highlight: true })
const emit = defineEmits<{ run: [] }>()
const source = defineModel<string>({ required: true })
const input = ref<HTMLTextAreaElement>()
const gutter = ref<HTMLElement>()
const paint = ref<HTMLElement>()
const engine = shallowRef<Awaited<typeof highlighter>>()
onMounted(() => watch(() => props.highlight !== false, async enabled => {
  if (!enabled || engine.value) return
  // Plain text remains editable while the bundled grammar initializes.
  engine.value = await (await import('./highlight')).highlighter
}, { immediate: true }))

const elementId = (name: string) => props.instanceId ? props.instanceId + '-' + name : name
const numbers = computed(() => source.value.split('\n').map((_, i) => i + 1).join('\n'))
const languages: Record<string, string> = { js: 'javascript', ts: 'typescript', html: 'html', json: 'json', vue: 'vue' }
const lines = computed(() => props.highlight === false ? undefined : engine.value?.codeToTokens(source.value, {
  lang: languages[props.path.split('.').pop()!] || 'text',
  theme: props.dark ? 'dark-plus' : 'light-plus',
}).tokens)

// Split only intersecting syntax tokens so the underline follows the exact
// diagnostic range, even when it starts mid-token or spans multiple lines.
const decorated = computed(() => {
  const ranges = props.problems.map(p => ({ start: p.start, end: Math.max(p.end, p.start + 1) }))
    .sort((a, b) => a.start - b.start)
  let index = 0
  return lines.value?.map(line => line.flatMap(token => {
    const end = token.offset + token.content.length
    const parts: { offset: number; content: string; color?: string; marked: boolean }[] = []
    let offset = token.offset
    function add(until: number, marked: boolean) {
      if (until <= offset) return
      parts.push({ offset, content: token.content.slice(offset - token.offset, until - token.offset), color: token.color, marked })
      offset = until
    }
    while (index < ranges.length && ranges[index].end <= offset) index++
    for (let i = index; i < ranges.length && ranges[i].start < end; i++) {
      add(ranges[i].start, false)
      add(Math.min(ranges[i].end, end), true)
    }
    add(end, false)
    return parts
  }))
})

function syncScroll() {
  if (!input.value) return
  if (items.value.length) positionMenu()
  const { scrollLeft, scrollTop } = input.value
  if (gutter.value) gutter.value.style.transform = `translateY(${-scrollTop}px)`
  if (paint.value) paint.value.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`
}

const items = shallowRef<Suggestion[]>([])
const selected = ref(0)
const list = ref<HTMLElement>()
const measure = ref<HTMLElement>()
const popup = ref({ left: '0px', top: '0px' })
let generation = 0
let timer: ReturnType<typeof setTimeout> | undefined
let anchor = -1

function dismiss() {
  generation++
  clearTimeout(timer)
  items.value = []
  anchor = -1
}

function positionMenu() {
  const box = input.value
  if (!box || !measure.value || !list.value) return
  const lines = box.value.slice(0, anchor).split('\n')
  measure.value.textContent = lines[lines.length - 1]
  const style = getComputedStyle(box)
  const height = parseFloat(style.lineHeight)
  const x = parseFloat(style.paddingLeft) + measure.value.offsetWidth - box.scrollLeft
  const y = parseFloat(style.paddingTop) + (lines.length - 1) * height - box.scrollTop
  const menuHeight = list.value.offsetHeight
  const top = y + height + menuHeight <= box.clientHeight ? y + height : y - menuHeight
  popup.value = {
    left: Math.max(0, Math.min(x, box.clientWidth - list.value.offsetWidth)) + 'px',
    top: Math.max(0, Math.min(top, box.clientHeight - menuHeight)) + 'px',
  }
}

function suggest(manual = false) {
  dismiss()
  const box = input.value
  if (!props.complete || !box || !/\.(vue|[jt]s)$/.test(props.path) || box.selectionStart !== box.selectionEnd) return
  const offset = box.selectionStart
  if (!manual && !/[\w$.:@< /-]/.test(box.value.charAt(offset - 1))) return
  if (!manual && box.value[offset - 1] === ' ' && !/<[\w.-]+\s[^<>]*$/.test(box.value.slice(0, offset))) return
  const version = generation
  const value = box.value
  timer = setTimeout(async () => {
    const matches = await props.complete?.(props.path, offset) ?? []
    if (version !== generation || document.activeElement !== box || box.value !== value ||
        box.selectionStart !== offset || box.selectionEnd !== offset || !matches.length) return
    anchor = offset
    selected.value = 0
    items.value = matches
    await nextTick()
    positionMenu()
  }, manual ? 0 : 140)
}

function accept(index: number) {
  const box = input.value
  const item = items.value[index]
  if (!box || !item || box.selectionStart !== anchor || box.selectionEnd !== anchor) return dismiss()
  dismiss()
  const edit = completionEdit(box.value, item)
  if (!edit) return
  box.setSelectionRange(edit.start, edit.end)
  // Native insertion keeps the accepted edit in the textarea's undo history.
  if (!document.execCommand('insertText', false, edit.text)) {
    box.setRangeText(edit.text, edit.start, edit.end, 'end')
    source.value = box.value
  }
  box.setSelectionRange(edit.caret, edit.caret)
  dismiss()
}

function keydown(event: KeyboardEvent) {
  if (event.isComposing) return
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's') {
    event.preventDefault()
    if (!event.repeat) {
      dismiss()
      emit('run')
    }
    return
  }
  if (event.ctrlKey && event.code === 'Space') {
    event.preventDefault()
    suggest(true)
    return
  }
  if (!items.value.length) return
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) { dismiss(); return }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    selected.value = (selected.value + (event.key === 'ArrowDown' ? 1 : -1) + items.value.length) % items.value.length
    list.value?.children[selected.value]?.scrollIntoView({ block: 'nearest' })
  } else if (event.key === 'Enter' || event.key === 'Tab') {
    event.preventDefault()
    accept(selected.value)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    dismiss()
  } else if (event.key.length > 1) {
    dismiss()
  }
}

function onInput(event: Event) {
  if (!(event as InputEvent).isComposing) suggest()
}
onBeforeUnmount(dismiss)

function selectRange(start: number, end: number) {
  const box = input.value
  if (!box) return
  box.focus()
  box.setSelectionRange(start, Math.max(start + 1, end))
  const line = box.value.slice(0, start).split('\n').length - 1
  box.scrollTop = Math.max(0, line * parseFloat(getComputedStyle(box).lineHeight) - box.clientHeight / 2)
  syncScroll()
}
defineExpose({ focus: () => input.value?.focus(), selectRange })
</script>

<template>
  <div :id="elementId('editor-panel')" :role="instanceId ? 'group' : 'tabpanel'" :aria-label="path" class="code-area">
    <div class="gutter" aria-hidden="true"><pre ref="gutter">{{ numbers }}</pre></div>
    <div class="edit-surface">
      <pre ref="paint" aria-hidden="true" class="paint"><template v-for="(line, i) in decorated" :key="i"><span v-for="token in line" :key="token.offset" :class="{ issue: token.marked }" :style="{ color: token.color }">{{ token.content }}</span>{{ i + 1 < lines!.length ? '\n' : '' }}</template></pre>
      <textarea :id="elementId('source')" ref="input" v-model="source" :class="{ colored: lines }" :aria-label="path"
        :aria-controls="items.length ? elementId('source-suggestions') : undefined"
        :aria-activedescendant="items.length ? elementId('source-option-' + selected) : undefined" aria-autocomplete="list"
        aria-keyshortcuts="Control+Space Control+S Meta+S" spellcheck="false" wrap="off" autocomplete="off" autocapitalize="off" @scroll="syncScroll" @input="onInput"
        @keydown="keydown" @blur="dismiss" @pointerdown="dismiss" @compositionstart="dismiss"></textarea>
      <pre ref="measure" class="measure" aria-hidden="true"></pre>
      <ul v-if="items.length" ref="list" :id="elementId('source-suggestions')" role="listbox" aria-label="Code suggestions"
        class="suggestions" :style="popup" @mousedown.prevent>
        <li v-for="(item, i) in items" :id="elementId('source-option-' + i)" :key="i" role="option"
          :aria-selected="selected === i" @click="accept(i)">
          <span>{{ item.label }}</span><small>{{ item.kind }}</small>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.code-area { flex: 1; min-height: 0; display: flex; background: var(--gontainer-editor, light-dark(#fff, #16191e)); }
pre, textarea { box-sizing: border-box; margin: 0; font: .875rem/1.7 var(--gontainer-font-mono, var(--mono, ui-monospace, monospace)); tab-size: 2; font-variant-ligatures: none; white-space: pre; }
.gutter { min-width: 42px; overflow: hidden; color: var(--gontainer-muted, light-dark(#605e68, #bdbbc8)); text-align: right; user-select: none; }
.gutter pre { padding: 17px 12px; }
.edit-surface { flex: 1; min-width: 0; position: relative; overflow: hidden; }
.paint, textarea { position: absolute; top: 0; left: 0; padding: 17px 16px 17px 4px; }
.paint .issue { text-decoration: underline wavy #ff9f93; text-underline-offset: .2em; }
.paint { width: max-content; color: var(--gontainer-text, light-dark(#25252c, #eeedf4)); pointer-events: none; user-select: none; }
textarea { width: 100%; height: 100%; resize: none; border: 0; background: transparent; color: var(--gontainer-text, light-dark(#25252c, #eeedf4)); caret-color: var(--gontainer-text, light-dark(#25252c, #eeedf4)); color-scheme: inherit; }
textarea.colored { color: transparent; }
textarea::selection { background: Highlight; color: HighlightText; }
.measure { position: absolute; width: max-content; visibility: hidden; pointer-events: none; }
.suggestions { position: absolute; z-index: 2; width: max-content; min-width: min(15rem, 100%); max-width: 100%; max-height: min(13rem, 90%); overflow: auto; margin: 0; padding: 3px; list-style: none; color: var(--gontainer-text, light-dark(#25252c, #eeedf4)); background: var(--gontainer-surface, light-dark(#fff, #202128)); border: 1px solid var(--gontainer-border, light-dark(#d5d4dd, #43444e)); border-radius: 5px; box-shadow: 0 4px 12px #0005; }
.suggestions li { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; padding: 3px 7px; cursor: pointer; font: .82rem/1.5 var(--gontainer-font-mono, var(--mono, ui-monospace, monospace)); }
.suggestions li[aria-selected="true"] { background: var(--selected, light-dark(#ede6f8, #493e5e)); color: var(--gontainer-text, light-dark(#25252c, #eeedf4)); }
.suggestions li:hover { outline: 1px solid #796a92; }
.suggestions li span { overflow: hidden; text-overflow: ellipsis; }
.suggestions small { color: var(--gontainer-muted, light-dark(#605e68, #bdbbc8)); }
@media (forced-colors: active) {
  .paint { display: none; }
  textarea.colored { color: CanvasText; caret-color: auto; }
}
</style>
