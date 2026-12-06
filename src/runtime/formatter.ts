import initOxc, { format as formatScript } from '@wasm-fmt/oxc_fmt/web'
import wasmUrl from '@wasm-fmt/oxc_fmt/wasm?url'
import { parse } from 'vue/compiler-sfc'
import { format as pretty } from 'prettier/standalone'
import html from 'prettier/plugins/html'
import postcss from 'prettier/plugins/postcss'
import babel from 'prettier/plugins/babel'
import estree from 'prettier/plugins/estree'

const prettierOptions = { plugins: [html, postcss, babel, estree], printWidth: 100 }
let initialization: ReturnType<typeof initOxc> | undefined

async function script(code: string, filename: string) {
  initialization ??= initOxc(wasmUrl).catch(error => {
    initialization = undefined
    throw error
  })
  await initialization
  return formatScript(code, filename, { lineWidth: 100 })
}

function vueBlocks(code: string, filename: string) {
  const { descriptor, errors } = parse(code, { filename, ignoreEmpty: false, sourceMap: false })
  if (errors.length) throw errors[0]
  return [descriptor.script, descriptor.scriptSetup, ...descriptor.styles].filter(block => block !== null)
}

async function vue(code: string, filename: string) {
  const blocks = vueBlocks(code, filename)
  const bodies: string[] = []
  for (const block of blocks) {
    if (block.src || !block.content.trim()) {
      bodies.push(block.content)
    } else if (block.type === 'script') {
      const language = block.lang || 'js'
      if (!['js', 'ts'].includes(language)) throw new Error('Unsupported script language: ' + language)
      bodies.push(await script(block.content, filename + '.' + language))
    } else {
      if (block.lang && block.lang !== 'css') throw new Error('Unsupported style language: ' + block.lang)
      bodies.push(await pretty(block.content, { ...prettierOptions, parser: 'css' }))
    }
  }

  // Hide script and style contents from the markup formatter. Restore by parsed
  // block offsets so meaningful whitespace in strings and template literals survives.
  let markup = code
  for (const block of [...blocks].sort((a, b) => b.loc.start.offset - a.loc.start.offset)) {
    if (block.content.trim()) {
      markup = markup.slice(0, block.loc.start.offset) + '/* body */' + markup.slice(block.loc.end.offset)
    }
  }
  markup = await pretty(markup, { ...prettierOptions, parser: 'vue' })
  const formattedBlocks = vueBlocks(markup, filename)
  if (formattedBlocks.length !== bodies.length) throw new Error('Could not preserve all Vue blocks.')
  const edits = formattedBlocks.map((block, i) => ({ block, body: bodies[i] }))
  for (const { block, body } of edits.sort((a, b) => b.block.loc.start.offset - a.block.loc.start.offset)) {
    if (body.trim()) markup = markup.slice(0, block.loc.start.offset) + '\n' + body + markup.slice(block.loc.end.offset)
  }
  return markup
}

export function formatFile(path: string, contents: string): Promise<string> {
  if (/\.[jt]s$/.test(path)) return script(contents, path)
  if (path.endsWith('.vue')) return vue(contents, path)
  const parser = path.endsWith('.html') ? 'html' : path.endsWith('.css') ? 'css' : 'json'
  return pretty(contents, { ...prettierOptions, parser })
}
