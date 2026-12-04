import { babelParse, walk } from 'vue/compiler-sfc'

const cdn = 'https://cdn.jsdelivr.net'
const specPattern = /^((?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*)(?:@([A-Za-z0-9~^][A-Za-z0-9.+~^-]*))?$/

export function moduleUrl(source: string) {
  return 'data:text/javascript;charset=utf-8,' + encodeURIComponent(source)
}

interface InstalledPackage {
  name: string
  version: string
  requested: string
  entry: string
  modules: Map<string, string>
}

type Literal = { type: string; value: string; start: number; end: number }
type ImportNode = { type: string; source?: Literal }

// Data modules have no directory to resolve relative imports against. Rewrite
// each dependency to its CDN URL, which the preview import map resolves locally.
function linkPackageModule(source: string, url: string, pending: Set<string>) {
  const tree = babelParse(source, { sourceType: 'module', createImportExpressions: true })
  const edits: { start: number; end: number; replacement: string }[] = []
  walk(tree.program, {
    enter(node: ImportNode) {
      if (!['ImportDeclaration', 'ExportAllDeclaration', 'ExportNamedDeclaration', 'ImportExpression'].includes(node.type)) return
      const literal = node.source
      if (!literal) return
      if (literal.type !== 'StringLiteral') throw new Error('This package computes module paths at runtime.')
      const specifier = literal.value
      if (specifier === 'vue') return
      if (!/^(?:https:\/\/|\/|\.\.?\/)/.test(specifier)) throw new Error(`Unsupported package dependency "${specifier}".`)
      const target = new URL(specifier, url)
      if (target.origin !== cdn || !target.pathname.startsWith('/npm/')) {
        throw new Error(`Unsupported package dependency "${specifier}".`)
      }
      const bundledVue = /^\/npm\/vue@3\.[^/]+\/\+esm$/.test(target.pathname)
      const replacement = bundledVue ? 'vue' : target.href
      if (!bundledVue) pending.add(target.href)
      edits.push({ start: literal.start, end: literal.end, replacement })
    },
  })
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    source = source.slice(0, edit.start) + JSON.stringify(edit.replacement) + source.slice(edit.end)
  }
  return source
}

async function download(name: string, requested: string): Promise<InstalledPackage> {
  const entry = `${cdn}/npm/${name}@${encodeURIComponent(requested)}/+esm`
  const pending = new Set([entry])
  const modules = new Map<string, string>()
  let version = requested
  for (const url of pending) {
    const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(30000) })
    if (!response.ok) throw new Error(`Could not install ${name} (HTTP ${response.status} for ${url}).`)
    if (url === entry) version = response.headers.get('x-jsd-version') || requested
    const source = linkPackageModule(await response.text(), url, pending)
    modules.set(url, moduleUrl(source))
  }
  return { name, version, requested, entry, modules }
}

export function createPackageStore(onInstall: (packages: Record<string, string>) => void) {
  const installed = new Map<string, InstalledPackage>()
  let queue = Promise.resolve()

  async function install(specs: string[]) {
    const staged = new Map<string, InstalledPackage>()
    for (const spec of specs) {
      const match = specPattern.exec(spec)
      if (!match) throw new Error(`Invalid package "${spec}". Use a package name or name@version.`)
      const [, name, selector] = match
      if (name === 'vue') throw new Error('Vue is already provided by the playground.')
      const current = staged.get(name) || installed.get(name)
      const requested = selector || 'latest'
      if (current && (!selector || current.requested === requested || current.version === requested)) {
        staged.set(name, current)
      } else {
        try {
          staged.set(name, await download(name, requested))
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          throw new Error(`${spec}: ${message}`)
        }
      }
    }
    onInstall(Object.fromEntries([...staged].map(([name, pkg]) => [name, pkg.version])))
    for (const [name, pkg] of staged) installed.set(name, pkg)
    return [...staged.values()].map(pkg => `${pkg.name}@${pkg.version}`)
  }

  return {
    install(...specs: string[]) {
      const result = queue.then(() => install(specs))
      queue = result.then(() => {}, () => {})
      return result
    },
    list: () => [...installed.values()].map(pkg => `${pkg.name}@${pkg.version}`).sort(),
    link(name: string, imports: Record<string, string>) {
      const pkg = installed.get(name)
      if (!pkg) return false
      for (const [url, contents] of pkg.modules) imports[url] = contents
      imports[name] = pkg.modules.get(pkg.entry)!
      return true
    },
  }
}
