import ts from 'typescript'
import vue from '../../node_modules/vue/dist/vue.d.ts?raw'
import dom from '../../node_modules/@vue/runtime-dom/dist/runtime-dom.d.ts?raw'
import core from '../../node_modules/@vue/runtime-core/dist/runtime-core.d.ts?raw'
import reactivity from '../../node_modules/@vue/reactivity/dist/reactivity.d.ts?raw'
import shared from '../../node_modules/@vue/shared/dist/shared.d.ts?raw'

// TypeScript's browser host can only read bundled declarations and the mounted project.
const libraries = import.meta.glob<string>('../../node_modules/typescript/lib/lib.{es5,es201[5-9]*,es202[0-2]*,dom,decorators*}.d.ts', {
  query: '?raw', import: 'default', eager: true,
})
export const declarations = new Map<string, string>()
for (const [path, content] of Object.entries(libraries)) declarations.set('/' + path.split('/').pop(), content)
for (const [name, content] of Object.entries({vue, '@vue/runtime-dom': dom, '@vue/runtime-core': core, '@vue/reactivity': reactivity, '@vue/shared': shared})) {
  declarations.set(`/node_modules/${name}/index.d.ts`, content)
}
export const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true, allowJs: true, moduleDetection: ts.ModuleDetectionKind.Force, lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'], allowImportingTsExtensions: true,
}
