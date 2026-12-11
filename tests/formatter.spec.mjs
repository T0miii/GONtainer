import { readFile } from 'node:fs/promises'
import { expect, test, vi } from 'vitest'
import { formatFile } from '../src/runtime/formatter'

test('formats Vue scripts, markup and styles with the shipped formatters', async () => {
  const bytes = await readFile(import.meta.resolve('@wasm-fmt/oxc_fmt/wasm').replace('file://', ''))
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(bytes, { headers: { 'Content-Type': 'application/wasm' } })),
  )
  const input =
    '<script setup lang="ts">const n:number=1</script><template><div>{{n}}</div></template><style>p{color:red}</style>'
  const result = await formatFile('/App.vue', input)
  expect(result).toContain('const n: number = 1')
  expect(result).toContain('color: red')
  expect(await formatFile('/App.vue', result)).toBe(result)
  expect(await formatFile('/test.js', 'let x=2')).toContain('let x = 2')
  expect(await formatFile('/page.html', '<p>hello</p>')).toContain('<p>hello</p>')
  for (const source of [
    '<script lang="coffee">x</script>',
    '<style lang="scss">p{}</style>',
    '<template><p></template>',
  ])
    await expect(formatFile('/App.vue', source)).rejects.toThrow()
})
