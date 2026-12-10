<script setup lang="ts">
import { nextTick, ref, useId } from 'vue'

const props = defineProps<{
  install: (...packages: string[]) => Promise<string[]>
  listPackages: () => string[]
  lint: (path?: string, fix?: boolean) => Promise<string>
  format: (path?: string) => Promise<string>
  build: () => string
}>()

const id = useId()
const command = ref('')
const busy = ref(false)
const output = ref<{ kind: 'command' | 'result' | 'error'; text: string }[]>([])
const transcript = ref<HTMLElement>()
const input = ref<HTMLInputElement>()
const history: string[] = []
let cursor = 0
let draft = ''

function print(kind: 'command' | 'result' | 'error', text: string) {
  output.value.push({ kind, text })
  nextTick(() => transcript.value?.scrollTo(0, transcript.value.scrollHeight))
}

function recall(direction: number) {
  if (cursor === history.length) draft = command.value
  cursor = Math.max(0, Math.min(history.length, cursor + direction))
  command.value = history[cursor] ?? draft
}

async function submit() {
  const line = command.value.trim()
  if (!line || busy.value) return
  history.push(line)
  cursor = history.length
  command.value = draft = ''
  print('command', '$ ' + line)
  const [cmd, subcommand, ...args] = line.split(/\s+/)
  busy.value = true
  try {
    if (cmd === 'npm' && (subcommand === 'install' || subcommand === 'i')) {
      if (!args.length) throw new Error('Usage: npm install <package> [package@version …]')
      print('result', `Resolving ${args.join(', ')}…`)
      const installed = await props.install(...args)
      print('result', 'Ready to import: ' + installed.join(', '))
    } else if (['npm ls', 'npm list'].includes([cmd, subcommand, ...args].join(' '))) {
      print('result', props.listPackages().join('\n') || 'No packages installed.')
    } else if (cmd === 'oxlint' || line === 'npm run lint') {
      const flags = cmd === 'oxlint' ? line.split(/\s+/).slice(1) : []
      const paths = flags.filter(arg => arg !== '--fix')
      if (paths.length > 1 || paths[0]?.startsWith('-')) throw new Error('Usage: oxlint [--fix] [path]')
      const path = paths[0] && '/' + paths[0].replace(/^(?:\.\/|\/)/, '')
      print('result', await props.lint(path, flags.includes('--fix')))
    } else if (cmd === 'oxfmt') {
      if (args.length || subcommand?.startsWith('-')) throw new Error('Usage: oxfmt [path]')
      const path = subcommand && '/' + subcommand.replace(/^(?:\.\/|\/)/, '')
      print('result', await props.format(path))
    } else if (line === 'build' || line === 'npm run build') {
      print('result', props.build())
    } else if (line === 'clear') {
      output.value = []
    } else if (line === 'help') {
      print('result', 'npm install <package[@version]>   Install a browser package\nnpm ls                          List installed packages\nbuild                           Build the preview\noxlint [--fix] [path]           Lint scripts and optionally apply safe fixes\noxfmt [path]                    Format the project or one file\nclear                           Clear the terminal')
    } else {
      throw new Error('Unknown command. Type help for available commands.')
    }
  } catch (error) {
    print('error', error instanceof Error ? error.message : String(error))
  } finally {
    busy.value = false
    nextTick(() => input.value?.focus())
  }
}
</script>

<template>
  <section class="terminal" :aria-labelledby="id + '-title'">
    <div class="panel-head dark">
      <h2 :id="id + '-title'"><span class="terminal-icon" aria-hidden="true">›_</span>Terminal</h2>
      <span class="meta">~/app</span>
    </div>
    <div ref="transcript" class="transcript" role="log" aria-label="Terminal output" aria-live="polite">
      <p v-if="!output.length">Vue project initialized. Try <code>npm install dayjs</code> or <code>help</code>.</p>
      <div v-for="(line, index) in output" :key="index" :class="line.kind">{{ line.text }}</div>
    </div>
    <form class="prompt" @submit.prevent="submit">
      <label :for="id + '-command'" aria-label="Terminal command">$</label>
      <input :id="id + '-command'" ref="input" v-model="command" aria-label="Terminal command"
        :placeholder="busy ? 'Working…' : 'Enter a command'" :readonly="busy" spellcheck="false"
        autocomplete="off" autocapitalize="off" @keydown.up.prevent="recall(-1)" @keydown.down.prevent="recall(1)">
      <button type="submit" :disabled="busy || !command.trim()" aria-label="Execute command">Enter ↵</button>
    </form>
  </section>
</template>

<style scoped>
.terminal { min-width: 0; overflow: hidden; color: var(--gontainer-text); border: 1px solid var(--gontainer-border); border-radius: 12px; background: var(--gontainer-surface); }
.terminal-icon { color: light-dark(#24653b, #9adeb0); font: bold 1.15rem var(--mono, ui-monospace, monospace); }
.transcript, .prompt { font: .85rem/1.6 var(--mono, ui-monospace, monospace); }
.transcript { height: 6rem; padding: 10px 16px; overflow: auto; overflow-wrap: anywhere; white-space: pre-wrap; }
.transcript p, .result { color: var(--gontainer-muted); }
code { color: var(--gontainer-text); font: inherit; }
.command { color: var(--gontainer-accent); }
.error { color: light-dark(#a23831, #ffbeb6); }
.prompt { display: flex; align-items: center; gap: .6rem; padding: 7px 12px 7px 16px; border-top: 1px solid var(--gontainer-border); }
.prompt label { color: light-dark(#24653b, #9adeb0); }
.prompt input { min-width: 0; flex: 1; background: transparent; border: 0; color: var(--gontainer-text); font: inherit; }
.prompt input::placeholder { color: var(--gontainer-muted); }
.prompt button { background: var(--gontainer-toolbar); color: var(--gontainer-text); border: 1px solid var(--gontainer-border); border-radius: 4px; padding: 2px 6px; cursor: pointer; font: inherit; }
.prompt button:disabled { opacity: .55; cursor: default; }
</style>
