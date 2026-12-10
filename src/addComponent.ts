import { babelParse, parse } from 'vue/compiler-sfc'
import type { VueSandbox } from './sandbox'
const entry = '/src/App.vue'

export function newComponent(name: string) {
  return `<script setup lang="ts">
const message: string = '${name}'
</script>

<template>
  <p>{{ message }}</p>
</template>

<style>
</style>
`
}

function parseScript(source: string, lang?: string) {
  return babelParse(source, { sourceType: 'module', plugins: lang === 'ts' ? ['typescript'] : [] }).program
}

function registerInOptions(source: string, name: string, lang?: string) {
  const program = parseScript(source, lang)
  const exported = program.body.find(node => node.type === 'ExportDefaultDeclaration')?.declaration
  if (exported?.type !== 'ObjectExpression') {
    throw new Error('Automatic insertion needs an export default object in App.vue. Uncheck “Add to App.vue” to wire it manually.')
  }
  const registry = exported.properties.find(prop => 'key' in prop && (
    prop.key.type === 'Identifier' && prop.key.name === 'components'
    || prop.key.type === 'StringLiteral' && prop.key.value === 'components'
  ))
  let registrationAt = exported.start! + 1
  let registration = `\n  components: { ${name} },`
  if (registry) {
    if (registry.type !== 'ObjectProperty' || registry.value.type !== 'ObjectExpression') {
      throw new Error('App.vue uses a custom component registry. Uncheck “Add to App.vue” to wire the file manually.')
    }
    if (registry.value.properties.some(prop => 'key' in prop && (
      prop.key.type === 'Identifier' && prop.key.name === name
      || prop.key.type === 'StringLiteral' && prop.key.value === name
    ))) throw new Error(`${name} is already registered in App.vue.`)
    registrationAt = registry.value.start! + 1
    registration = ` ${name},`
  }
  return source.slice(0, registrationAt) + registration + source.slice(registrationAt)
}

// Insert at compiler-provided offsets so existing formatting, comments and logic survive.
export function addToApp(source: string, name: string) {
  const { descriptor, errors } = parse(source, { filename: entry, ignoreEmpty: false })
  const { template, scriptSetup } = descriptor
  const script = scriptSetup ?? descriptor.script
  if (errors.length || !template || !script) throw new Error('Fix App.vue first, or create the file without adding it.')
  const body = scriptSetup ? script.content : registerInOptions(script.content, name, script.lang)
  const updatedScript = `\nimport ${name} from './${name}.vue'\n` + body
  // Catch a conflicting local binding before touching either file.
  parseScript(updatedScript, script.lang)

  const roots = template.ast?.children.filter(node => node.type !== 3)
  const root = roots?.length === 1 ? roots[0] : undefined
  let tagAt = template.loc.end.offset
  let tag = `\n  <${name} />\n`
  if (root?.type === 1 && ['main', 'div', 'section', 'article'].includes(root.tag) && !root.isSelfClosing) {
    tagAt = root.loc.start.offset + root.loc.source.lastIndexOf('</')
    const indent = source.slice(source.lastIndexOf('\n', tagAt - 1) + 1, tagAt)
    tag = /^\s*$/.test(indent) ? `  <${name} />\n${indent}` : `\n    <${name} />\n  `
  }
  const edits = [
    { start: tagAt, end: tagAt, text: tag },
    { start: script.loc.start.offset, end: script.loc.end.offset, text: updatedScript },
  ]
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    source = source.slice(0, edit.start) + edit.text + source.slice(edit.end)
  }
  return source
}

export function createSourceFile(sandbox: VueSandbox, filename: string, insertInApp = true) {
  const name = filename.trim().replace(/\.vue$/, '')
  const module = /\.[jt]s$/.test(name)
  if (!(module ? /^[A-Za-z][\w-]*\.[jt]s$/ : /^[A-Z][A-Za-z0-9]*$/).test(name))
    throw new Error('Use a component name like CounterCard or a module filename like utils.ts.')
  const path = module ? '/src/' + name : '/src/' + name + '.vue'
  if (sandbox.fs.listFiles().includes(path)) throw new Error(path + ' already exists.')
  if (!module && insertInApp) sandbox.fs.writeFile(entry, addToApp(sandbox.fs.readFile(entry), name))
  const annotation = path.endsWith('.ts') ? ': string' : ''
  sandbox.fs.writeFile(path, module ? `export const message${annotation} = 'Hello'\n` : newComponent(name))
  return path
}
