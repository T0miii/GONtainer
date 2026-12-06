import ts from 'typescript'
import { componentMembers, kebab, registeredComponents } from './componentMetadata'
import { parse, type SFCBlock } from 'vue/compiler-sfc'
import { declarations, options } from './libraries'
import { validate } from './validation'
import type { CompletionRequest, CompletionResponse, Suggestion, TextEdit, ValidationRequest } from './completions'
const texts = new Map(declarations)
const project = new Set<string>(['/node_modules/vue/index.d.ts'])
const revisions = new Map<string, number>()
const host: ts.LanguageServiceHost = {
  getCompilationSettings: () => options, getCurrentDirectory: () => '/', getDefaultLibFileName: () => '/lib.es2022.d.ts',
  getScriptFileNames: () => [...project], getScriptVersion: path => String(revisions.get(path) ?? 0),
  getScriptSnapshot: path => { const text = texts.get(path); return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text) },
  fileExists: path => texts.has(path), readFile: path => texts.get(path), readDirectory: () => [],
}
const service = ts.createLanguageService(host)
function update(path: string, text: string) {
  project.add(path)
  if (texts.get(path) === text) return
  texts.set(path, text)
  revisions.set(path, (revisions.get(path) ?? 0) + 1)
}

const tags = 'a article aside button div em fieldset form h1 h2 h3 header img input label li main nav ol option p section select span strong template textarea ul slot component Transition Teleport'.split(' ')
const attributes = 'id class style title type name value placeholder disabled src alt ref key v-if v-else v-else-if v-for v-show v-model v-bind v-on v-slot v-html v-text @click @input @change @submit :class :style :key :value'.split(' ')

function contains(block: SFCBlock | null, offset: number) {
  return !!block && offset >= block.loc.start.offset && offset <= block.loc.end.offset
}

function descriptorFor(text: string, filename: string, caret?: number) {
  const options = { filename, ignoreEmpty: false, sourceMap: false }
  const { descriptor } = parse(text, options)
  if (caret === undefined || !descriptor.template || contains(descriptor.template, caret) ||
      contains(descriptor.script, caret) || contains(descriptor.scriptSetup, caret) ||
      descriptor.styles.some(style => contains(style, caret))) return descriptor
  // While a start tag is being typed, the SFC parser can consume the rest of the
  // template and lose a following setup block. Close only the analysis copy.
  const before = text.slice(0, caret)
  if (caret >= descriptor.template.loc.start.offset && /<[\w-]*(?:\s[^<>]*)?$/.test(before)) {
    const close = before.endsWith('<') ? 'div />' : ' />'
    return parse(before + close + text.slice(caret), options).descriptor
  }
  return descriptor
}

interface ScriptRange { virtualStart: number; sourceStart: number; length: number }

function vueImportEdits(path: string, position: number, entry: ts.CompletionEntry,
  ranges: ScriptRange[], source: string, preferences: ts.UserPreferences): TextEdit[] | undefined {
  const format = { newLineCharacter: source.includes('\r\n') ? '\r\n' : '\n', semicolons: ts.SemicolonPreference.Remove }
  const details = service.getCompletionEntryDetails(path, position, entry.name, format, entry.source, preferences, entry.data)
  const edits: TextEdit[] = []
  for (const action of details?.codeActions ?? []) {
    for (const change of action.changes) {
      if (change.fileName !== path || change.isNewFile) return
      for (const { span, newText } of change.textChanges) {
        const range = ranges.find(r => span.start >= r.virtualStart && span.start + span.length <= r.virtualStart + r.length)
        if (!range) return
        const start = range.sourceStart + span.start - range.virtualStart
        let text = newText
        // At the start of an SFC block, keep the opening tag on its own line.
        if (range.sourceStart > 0 && start === range.sourceStart && !span.length && !/^\s/.test(text)) {
          text = format.newLineCharacter + text.trimEnd() + format.newLineCharacter
        }
        edits.push({ start, end: start + span.length, text })
      }
    }
  }
  return edits.length ? edits : undefined
}

function complete({ files, path, offset }: CompletionRequest): Suggestion[] {
  const source = files[path]
  if (source === undefined) return []
  const virtual = path.endsWith('.vue') ? path + '.ts' : path
  let position = offset
  let isScript = /\.[jt]s$/.test(path)
  const ranges: ScriptRange[] = isScript ? [{ virtualStart: 0, sourceStart: 0, length: source.length }] : []
  let setup = false
  let templateStart = -1
  let script = ''
  for (const [name, text] of Object.entries(files)) {
    if (/\.[jt]s$/.test(name)) { update(name, text); continue }
    if (!name.endsWith('.vue')) continue
    const descriptor = descriptorFor(text, name, name === path ? offset : undefined)
    const blocks = [descriptor.script, descriptor.scriptSetup].filter(block => block !== null)
    let body = ''
    for (const block of blocks) {
      const start = block.loc.start.offset
      if (name === path) ranges.push({ virtualStart: body.length, sourceStart: start, length: block.content.length })
      if (name === path && offset >= start && offset <= block.loc.end.offset) {
        position = body.length + offset - start
        isScript = true
      }
      body += block.content + '\n'
    }
    if (name === path) {
      script = body
      setup = !!descriptor.scriptSetup
      const template = descriptor.template
      if (template && offset >= template.loc.start.offset && offset <= template.loc.end.offset) templateStart = template.loc.start.offset
    }
    update(name + '.ts', body + (descriptor.script ? '\nexport {}' : '\nexport default {}'))
  }

  const before = source.slice(0, offset)
  const prefix = before.match(/[\w$]*$/)![0]
  let start = offset - prefix.length
  let end = offset + (source.slice(offset).match(/^[\w$]*/)![0].length)
  function choices(names: string[], kind: string, fragment: string): Suggestion[] {
    return [...new Set(names)].filter(n => n.toLowerCase().startsWith(fragment.toLowerCase()) && n !== fragment)
      .map(label => ({ label, kind, start, end }))
  }
  if (isScript) {
    const imported = before.match(/(?:\bfrom\s*|\bimport\s*)['"](\.{1,2}\/[^'"\n]*)$/)
    if (imported) {
      const fragment = imported[1]
      start = offset - fragment.length
      end = offset + source.slice(offset).match(/^[^'"\n]*/)![0].length
      const directory = path.split('/').slice(1, -1)
      const names = Object.keys(files).filter(name => path !== name).map(name => {
        const parts = name.split('/').slice(1)
        let i = 0
        while (i < directory.length && parts[i] === directory[i]) i++
        const relative = '../'.repeat(directory.length - i) || './'
        return relative + parts.slice(i).join('/')
      })
      return choices(names, 'file', fragment)
    }
  } else {
    if (templateStart < 0) return []
    const template = before.slice(templateStart)
    const program = service.getProgram()
    const tree = program?.getSourceFile(virtual)
    const registered = tree ? registeredComponents(tree, path, setup) : new Map<string, string>()
    const tag = template.match(/<\/?([\w-]*)$/)
    if (tag) {
      const components = [...registered.keys()].map(name => tag[1].includes('-') ? kebab(name) : name)
      end = offset + source.slice(offset).match(/^[\w-]*/)![0].length
      start = offset - tag[1].length
      return [...choices(components, 'component', tag[1]), ...choices(tags, 'tag', tag[1])]
    }
    const expression = template.match(/\{\{((?:(?!\}\})[\s\S])*)$/) ?? template.match(/(?:[:@][\w.-]+|v-[\w:.-]+)\s*=\s*["']([^"']*)$/)
    if (expression && setup) {
      // Query an expression in the same lexical scope as the component's setup script.
      const context = script + '\n;('
      position = context.length + expression[1].length
      update(virtual, context + expression[1] + ')\nexport default {}')
    } else {
      const attr = template.match(/<([\w.-]+)(?:\s+(?:[^<>"']|"[^"]*"|'[^']*')*)?\s+([:@\w-]*)$/)
      if (!attr) return []
      const [, tagName, fragment] = attr
      start = offset - fragment.length
      end = offset + source.slice(offset).match(/^[:@\w-]*/)![0].length
      const childPath = registered.get(tagName) ?? [...registered].find(([name]) => kebab(name) === tagName)?.[1]
      const child = childPath && program?.getSourceFile(childPath + '.ts')
      const results: Suggestion[] = []
      if (child && program) {
        const members = componentMembers(child, program.getTypeChecker())
        const spelling = (name: string) => /[A-Z]/.test(fragment) ? name : kebab(name)
        const bind = fragment.startsWith('v-bind:') ? 'v-bind:' : fragment.startsWith(':') ? ':' : ''
        const listen = fragment.startsWith('v-on:') ? 'v-on:' : '@'
        results.push(...choices([...members.props].map(n => bind + spelling(n)), 'prop', fragment))
        results.push(...choices([...members.events].map(n => listen + spelling(n)), 'event', fragment))
      }
      const labels = new Set(results.map(item => item.label))
      return results.concat(choices(attributes, 'attribute', fragment).filter(item => !labels.has(item.label)))
    }
  }
  const preferences: ts.UserPreferences = {
    includeCompletionsForModuleExports: isScript && prefix.length > 0,
    quotePreference: 'single',
  }
  const list = service.getCompletionsAtPosition(virtual, position, preferences)
  if (!list) return []
  const matches = list.entries.filter(e => (!e.hasAction || e.source === 'vue') &&
    e.name.toLowerCase().startsWith(prefix.toLowerCase()))
  matches.sort((a, b) => Number(b.name === prefix) - Number(a.name === prefix) ||
    a.sortText.localeCompare(b.sortText) || a.name.localeCompare(b.name))
  const items: Suggestion[] = []
  for (const entry of matches.slice(0, 60)) {
    if (entry.hasAction) {
      const additionalEdits = vueImportEdits(virtual, position, entry, ranges, source, preferences)
      if (additionalEdits) items.push({ label: entry.name, kind: 'Auto-import · vue', start, end, additionalEdits })
    } else {
      items.push({ label: entry.name, kind: entry.kind, start, end })
    }
  }
  return items
}
self.onmessage = ({ data }: MessageEvent<CompletionRequest | ValidationRequest>) => {
  if ('validate' in data) {
    try {
      self.postMessage({ id: data.id, problems: validate(data.files, data.packages) })
    } catch (error) {
      self.postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) })
    }
    return
  }
  const response: CompletionResponse = { id: data.id, items: complete(data) }
  self.postMessage(response)
}
