import { createHighlighterCore } from 'shiki/core'
import { createOnigurumaEngine } from 'shiki/engine/oniguruma'
import vue from 'shiki/langs/vue.mjs'
import darkPlus from 'shiki/themes/dark-plus.mjs'
import lightPlus from 'shiki/themes/light-plus.mjs'
import wasm from 'shiki/wasm'

// The Vue grammar includes its embedded TypeScript, HTML and CSS grammars.
export const highlighter = createHighlighterCore({
  langs: [vue],
  themes: [darkPlus, lightPlus],
  engine: createOnigurumaEngine(wasm),
})
