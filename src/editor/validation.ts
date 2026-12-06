import type {} from '@volar/typescript'
import ts from 'typescript'
import { createLanguage, shouldReportDiagnostics, type Mapper } from '@volar/language-core'
import { createVueLanguagePlugin, getDefaultCompilerOptions, type VueVirtualCode } from '@vue/language-core'
import { compileTemplate, parse } from 'vue/compiler-sfc'
import { declarations, options } from './libraries'
import templateHelpers from '../../node_modules/@vue/language-core/types/template-helpers.d.ts?raw'
import jsx from '../../node_modules/vue/jsx-runtime/index.d.ts?raw'
import type { Problem } from './completions'

const settings = { ...options, checkJs: true, skipLibCheck: true, noEmit: true }
const typesRoot = '/node_modules/@vue/language-core/types'
const plugin = createVueLanguagePlugin<string>(ts, settings, getDefaultCompilerOptions(3.5, 'vue', true, typesRoot), id => id)
const language = createLanguage([plugin], new Map(), () => {})
const libs = new Map(declarations)
libs.set(typesRoot + '/template-helpers.d.ts', templateHelpers)
libs.set('/node_modules/vue/jsx-runtime/index.d.ts', jsx)
const snapshots = new Map<string, ts.IScriptSnapshot>()
const versions = new Map<string, number>()
let clock = 0
function update(path: string, snapshot: ts.IScriptSnapshot) {
  snapshots.set(path, snapshot)
  versions.set(path, ++clock)
}
for (const [path, text] of libs) update(path, ts.ScriptSnapshot.fromString(text))
const project = new Map<string, { source: string; virtual: string; map?: Mapper; padding?: number[]; errors: Problem[] }>()
const ambient = '/gontainer-packages.d.ts'
let installed: string | undefined
const service = ts.createLanguageService({
  getCompilationSettings: () => settings,
  getCurrentDirectory: () => '/',
  getDefaultLibFileName: () => '/lib.es2022.d.ts',
  getScriptFileNames: () => [ambient, ...Array.from(project.values(), file => file.virtual)],
  getScriptVersion: path => String(versions.get(path) ?? 0),
  getScriptSnapshot: path => snapshots.get(path),
  fileExists: path => snapshots.has(path),
  readFile: path => { const s = snapshots.get(path); return s?.getText(0, s.getLength()) },
  readDirectory: () => [],
})

export function validate(files: Record<string, string>, packages: string[]): Problem[] {
  const modules = ['vite', '@vitejs/plugin-vue', ...packages].map(name => 'declare module ' + JSON.stringify(name)).join('\n')
  if (modules !== installed) {
    update(ambient, ts.ScriptSnapshot.fromString(modules))
    installed = modules
  }
  for (const [path, file] of project) {
    if (path in files) continue
    snapshots.delete(file.virtual)
    language.scripts.delete(path)
    project.delete(path)
  }
  for (const [path, source] of Object.entries(files)) {
    const previous = project.get(path)
    if (previous?.source === source) continue
    if (previous) snapshots.delete(previous.virtual)
    const snapshot = ts.ScriptSnapshot.fromString(source)
    if (!path.endsWith('.vue')) {
      update(path, snapshot)
      project.set(path, { source, virtual: path, errors: [] })
      continue
    }
    const parsed = parse(source, { filename: path, sourceMap: false })
    // Volar appends helper declarations to script blocks. A compact SFC can
    // end in a token or a line comment with no newline before </script>.
    const padding = [parsed.descriptor.script, parsed.descriptor.scriptSetup]
      .filter(block => block?.content && !block.content.endsWith('\n'))
      .map(block => block!.loc.end.offset).sort((a, b) => a - b)
    let analysis = source
    for (const index of [...padding].reverse()) analysis = analysis.slice(0, index) + '\n' + analysis.slice(index)
    const script = language.scripts.set(path, padding.length ? ts.ScriptSnapshot.fromString(analysis) : snapshot, 'vue')!
    const root = script.generated!.root as VueVirtualCode
    const embedded = plugin.typescript!.getServiceScript(root)!
    const virtual = path + embedded.extension
    update(virtual, embedded.code.snapshot)
    const errors: Problem[] = []
    function report(error: string | SyntaxError, base = 0) {
      const loc = typeof error === 'object' && 'loc' in error ? error.loc as { start: { offset: number }; end: { offset: number } } : undefined
      errors.push({ path, start: base + (loc?.start.offset ?? 0), end: base + (loc?.end.offset ?? 0),
        origin: 'Vue', message: typeof error === 'string' ? error : error.message })
    }
    for (const error of parsed.errors) report(error)
    const template = parsed.descriptor.template
    if (template && !errors.length) {
      const typed = [parsed.descriptor.scriptSetup, parsed.descriptor.script].some(block => block?.lang === 'ts')
      const compiled = compileTemplate({ source: template.content, filename: path, id: 'editor',
        compilerOptions: { expressionPlugins: typed ? ['typescript'] : [] } })
      for (const error of compiled.errors) report(error, template.loc.start.offset)
    }
    project.set(path, { source, virtual, padding, map: language.maps.get(embedded.code, script), errors })
  }
  const problems: Problem[] = []
  for (const [path, file] of project) {
    problems.push(...file.errors)
    const diagnostics = [...service.getSyntacticDiagnostics(file.virtual), ...service.getSemanticDiagnostics(file.virtual)]
    for (const diagnostic of diagnostics) {
      if (diagnostic.start === undefined) continue
      let start = diagnostic.start
      let end = start + (diagnostic.length ?? 0)
      if (file.map) {
        const range = file.map.toSourceRange(start, end, true, info => shouldReportDiagnostics(info, 'ts', diagnostic.code)).next().value
        if (!range) continue
        const sourceOffset = (offset: number) => offset - file.padding!.filter((point, i) => point + i < offset).length
        start = sourceOffset(range[0])
        end = sourceOffset(range[1])
      }
      problems.push({ path, start, end, origin: 'TS' + diagnostic.code, message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n') })
    }
  }
  return problems.filter((item, index) => problems.findIndex(p => p.path === item.path && p.start === item.start && p.message === item.message) === index)
}
