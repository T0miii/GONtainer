import { lintFiles, type LintIssue } from './lint.js'
import { transform } from 'sucrase'
import { babelParse, compileScript, compileTemplate, parse } from 'vue/compiler-sfc'
import { createPackageStore, moduleUrl } from './packages'
import vueRuntime from 'vue/dist/vue.runtime.esm-browser.prod.js?raw'

export const entry = '/src/App.vue'

export interface Diagnostic {
  filename: string
  message: string
  line?: number
  column?: number
}

export type BuildResult =
  | { ok: true; preview: { srcdoc: string } }
  | { ok: false; diagnostics: Diagnostic[] }

function diagnostic(filename: string, error: unknown): Diagnostic {
  if (error instanceof Error) {
    const loc = 'loc' in error ? error.loc as {
      start?: { line: number; column: number }
    } | undefined : undefined
    return { filename, message: error.message, ...loc?.start }
  }
  return { filename, message: String(error) }
}

const vueUrl = moduleUrl(vueRuntime)

const previewPolicy = "default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data:; base-uri 'none'; form-action 'none'"

function preparePage(html?: string) {
  // A document without a browsing context keeps guest markup inert while linking.
  const page = document.implementation.createHTMLDocument('')
  const entries = new Set<string>()
  if (html !== undefined) {
    page.documentElement.innerHTML = html
    const scripts = page.querySelectorAll<HTMLScriptElement>('script[type="module"][src]')
    if (!scripts.length) throw new Error('Provide a module script with a local .js or .ts entry in index.html.')
    for (const script of Array.from(scripts)) {
      const url = new URL(script.getAttribute('src')!, 'https://project.invalid/index.html')
      if (url.origin !== 'https://project.invalid' || !/\.[jt]s$/.test(url.pathname)) {
        throw new Error('The module entry must point to a local JavaScript or TypeScript file.')
      }
      const path = decodeURIComponent(url.pathname)
      entries.add(path)
      script.removeAttribute('src')
      script.textContent = `import ${JSON.stringify(componentId(path))}`
    }
  } else {
    // Preserve the original API for callers mounting only an App.vue.
    entries.add(entry)
    page.body.innerHTML = `<div id="app"></div><script type="module">
import { createApp } from 'vue'
import App from '${componentId(entry)}'
createApp(App).mount('#app')
</script>`
  }
  return { page, entries }
}

function previewDocument(page: Document, imports: Record<string, string>, css: string) {
  const policy = page.createElement('meta')
  policy.httpEquiv = 'Content-Security-Policy'
  policy.content = previewPolicy
  const map = page.createElement('script')
  map.type = 'importmap'
  map.textContent = JSON.stringify({ imports }).replace(/</g, '\\u003c')
  const style = page.createElement('link')
  style.rel = 'stylesheet'
  style.href = 'data:text/css;charset=utf-8,' + encodeURIComponent(css)
  page.head.prepend(policy, map, style)
  return '<!doctype html>\n' + page.documentElement.outerHTML
}

function componentId(filename: string) {
  return '@project/' + encodeURIComponent(filename)
}

interface CompiledFile {
  script: string
  render: string
  css: string
  dependencies: string[]
}

function transpileTS(source: string) {
  return transform(source, { transforms: ['typescript'], disableESTransforms: true }).code
}

function linkImports(linkedScript: string, filename: string, files: Map<string, string>,
  linkPackage: (specifier: string) => boolean, startLine = 1) {
  const program = babelParse(linkedScript, {
    sourceType: 'module', startLine,
  }).program
  if (filename.endsWith('.vue') && !program.body.some(node => node.type === 'ExportDefaultDeclaration')) {
    throw new Error('The component script needs an export default declaration.')
  }
  const dependencies: string[] = []
  // Replace only parsed import literals, from right to left to preserve offsets.
  for (const node of [...program.body].reverse()) {
    if (node.type === 'ExportAllDeclaration' || node.type === 'ExportNamedDeclaration' && node.source) {
      throw new Error('Re-exports from other modules are unsupported.')
    }
    if (node.type !== 'ImportDeclaration' || node.source.value === 'vue') continue
    const specifier = node.source.value
    if (linkPackage(specifier)) continue
    if (!/^(?:\.\.?\/|\/(?!\/))/.test(specifier) || !/\.(?:vue|[jt]s)$/.test(specifier)) {
      throw new Error(`Cannot resolve "${specifier}". Install the package in the terminal or import a local .vue, .js or .ts file.`)
    }
    const base = new URL(filename, 'https://project.invalid')
    const target = decodeURIComponent(new URL(specifier, base).pathname)
    if (!files.has(target)) throw new Error(`Cannot resolve "${specifier}" (${target}).`)
    if (target.endsWith('.vue') && node.specifiers.some(binding => binding.type !== 'ImportDefaultSpecifier')) {
      throw new Error(`Use a default import for "${specifier}".`)
    }
    dependencies.unshift(target)
    linkedScript = linkedScript.slice(0, node.source.start!) + JSON.stringify(componentId(target))
      + linkedScript.slice(node.source.end!)
  }
  return { linkedScript, dependencies }
}

function compileFile(filename: string, source: string, files: Map<string, string>,
  linkPackage: (specifier: string) => boolean):
  { ok: true; file: CompiledFile } | { ok: false; diagnostics: Diagnostic[] } {
  const { descriptor, errors } = parse(source, { filename, sourceMap: false, ignoreEmpty: false })
  if (errors.length) return { ok: false, diagnostics: errors.map(error => diagnostic(filename, error)) }

  const { template, script, styles, scriptSetup, customBlocks } = descriptor
  const scripts = [script, scriptSetup].filter(block => block !== null)
  if (!template || !scripts.length || customBlocks.length) {
    throw new Error('Provide a <template> and a <script> or <script setup> block.')
  }
  if ([template, ...scripts, ...styles].some(block => block.src !== undefined)
      || (template.lang && template.lang !== 'html')
      || scripts.some(block => block.lang && !['js', 'ts'].includes(block.lang))
      || styles.some(style => (style.lang && style.lang !== 'css') || style.scoped || style.module !== undefined)) {
    throw new Error('Use an inline HTML template, JavaScript or TypeScript, and plain CSS.')
  }

  const componentScript = scriptSetup
    ? compileScript(descriptor, { id: filename, isProd: true, sourceMap: false })
    : scripts[0]
  const isTS = componentScript.lang === 'ts'
  function toJavaScript(code: string) {
    return isTS ? transpileTS(code) : code
  }
  const { linkedScript, dependencies } = linkImports(toJavaScript(componentScript.content), filename, files,
    linkPackage, scriptSetup ? 1 : componentScript.loc.start.line)

  const compiled = compileTemplate({
    id: filename, filename, source: template.content,
    transformAssetUrls: false, isProd: true,
    compilerOptions: {
      bindingMetadata: componentScript.bindings, isTS,
      expressionPlugins: isTS ? ['typescript'] : [],
    },
  })
  if (compiled.errors.length) {
    const diagnostics = compiled.errors.map(error => {
      const result = diagnostic(filename, error)
      if (result.line !== undefined) {
        if (result.line === 1 && result.column !== undefined) result.column += template.loc.start.column - 1
        result.line += template.loc.start.line - 1
      }
      return result
    })
    return { ok: false, diagnostics }
  }
  const css = styles.map(style => style.content).join('\n')
  return { ok: true, file: { script: linkedScript, render: toJavaScript(compiled.code), css, dependencies } }
}

function build(files: Map<string, string>, packages: ReturnType<typeof createPackageStore>): BuildResult {
  const imports: Record<string, string> = { vue: vueUrl }
  const styles: string[] = []
  // A Set iterates newly discovered dependencies and visits shared files once.
  let project: ReturnType<typeof preparePage>
  try {
    project = preparePage(files.get('/index.html'))
  } catch (error) {
    return { ok: false, diagnostics: [diagnostic('/index.html', error)] }
  }
  const pending = project.entries
  for (const filename of pending) {
    try {
      const source = files.get(filename)
      if (source === undefined) throw new Error(`File not found: ${filename}`)
      const linkPackage = (specifier: string) => packages.link(specifier, imports)
      if (/\.[jt]s$/.test(filename)) {
        const { linkedScript, dependencies } = linkImports(filename.endsWith('.ts') ? transpileTS(source) : source, filename, files, linkPackage)
        for (const path of dependencies) pending.add(path)
        imports[componentId(filename)] = moduleUrl(linkedScript) + '#' + encodeURIComponent(filename)
        continue
      }
      const result = compileFile(filename, source, files, linkPackage)
      if (!result.ok) return result
      const { script, render, css, dependencies } = result.file
      for (const path of dependencies) pending.add(path)
      const id = componentId(filename)
      // A unique URL gives every script its own ES module state.
      imports[id + '/script'] = moduleUrl(script) + '#' + encodeURIComponent(filename)
      imports[id + '/template'] = moduleUrl(render)
      imports[id] = moduleUrl(`import options from ${JSON.stringify(id + '/script')}
import { render } from ${JSON.stringify(id + '/template')}
export default Object.assign(options, { render })`)
      styles.push(css)
    } catch (error) {
      return { ok: false, diagnostics: [diagnostic(filename, error)] }
    }
  }
  return { ok: true, preview: { srcdoc: previewDocument(project.page, imports, styles.join('\n')) } }
}

function projectPackages(files: Map<string, string>, notify: (path: string) => void) {
  return createPackageStore(added => {
    const contents = files.get('/package.json')
    if (contents === undefined) return
    try {
      const manifest = JSON.parse(contents)
      manifest.dependencies = { ...manifest.dependencies, ...added }
      files.set('/package.json', JSON.stringify(manifest, null, 2) + '\n')
      notify('/package.json')
    } catch (error) {
      throw new Error(`/package.json: ${error instanceof Error ? error.message : error}`)
    }
  })
}

export function boot() {
  let files = new Map<string, string>()
  const listeners = new Set<(path?: string) => void>()
  function notify(path?: string) { for (const listener of listeners) listener(path) }
  let packages = projectPackages(files, notify)
  const fs = {
    onChange(listener: (path?: string) => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    listFiles: () => [...files.keys()],
    readFile(path: string) {
      const contents = files.get(path)
      if (contents === undefined) throw new Error(`File not found: ${path}`)
      return contents
    },
    writeFile(path: string, contents: string) {
      files.set(path, contents)
      notify(path)
    },
  }
  async function processFiles(mode: 'format' | 'lint' | 'fix', path?: string) {
    const lintable = /\.(?:vue|[jt]s)$/
    const supported = mode === 'format' ? /\.(?:vue|[jt]s|html|css|json)$/ : lintable
    const mounted = files
    const targets = path === undefined ? fs.listFiles().filter(name => supported.test(name)) : [path]
    const originals = new Map(targets.map(name => {
      if (!supported.test(name)) throw new Error(`Unsupported file for ${mode}: ${name}`)
      return [name, fs.readFile(name)] as const
    }))
    const results = await lintFiles(Object.fromEntries([...originals].filter(([name]) => lintable.test(name))), mode !== 'lint')
    const fixed = new Map(results.map(result => [result.path, result.text]))
    const issues: (LintIssue & { path: string })[] = results.flatMap(result => result.issues.map(issue => ({ ...issue, path: result.path })))
    const changes = new Map<string, string>()
    const formatter = mode === 'format' ? await import('./formatter') : undefined
    for (const [name, contents] of originals) {
      let output = fixed.get(name) ?? contents
      if (formatter) {
        try {
          output = await formatter.formatFile(name, output)
        } catch (error) {
          throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
      if (mode !== 'lint' && output !== contents) changes.set(name, output)
    }
    if (mode !== 'lint' && (mounted !== files || [...originals].some(([name, text]) => files.get(name) !== text))) {
      throw new Error('Project files changed while processing. Try again.')
    }
    for (const [name, text] of changes) fs.writeFile(name, text)
    return { changed: [...changes.keys()], issues }
  }
  return {
    fs,
    install: (...specs: string[]) => packages.install(...specs),
    listPackages: () => packages.list(),
    mount(project: Record<string, string>) {
      files = new Map(Object.entries(project))
      packages = projectPackages(files, notify)
      notify()
    },
    format: async (path?: string) => (await processFiles('format', path)).changed,
    lint: (path?: string, fix = false) => processFiles(fix ? 'fix' : 'lint', path),
    run(command: 'build'): BuildResult {
      if (command !== 'build') {
        return { ok: false, diagnostics: [diagnostic(entry, `Unsupported command: ${command}`)] }
      }
      return build(files, packages)
    },
  }
}
