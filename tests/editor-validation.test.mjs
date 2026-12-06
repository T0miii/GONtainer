// Exercise shipped worker code, including its Vue declarations and WASM asset.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

const assets = new URL('../dist/assets/', import.meta.url)
function worker(prefix) {
  const name = readdirSync(assets).find(name => name.startsWith(prefix + '.worker-') && name.endsWith('.js'))
  let response
  const self = { location: new URL(name, assets), postMessage: result => { response = result } }
  runInNewContext(readFileSync(self.location, 'utf8'), {
    self, URL, console, performance, TextDecoder, TextEncoder, setTimeout, clearTimeout, crypto,
    fetch: async url => new Response(readFileSync(new URL(url))),
  })
  return async request => {
    await self.onmessage({ data: { id: 1, ...request } })
    assert.equal(response.error, undefined)
    return response
  }
}

test('type checks TypeScript, compact Vue script setup and cross-file template bindings at original offsets', async () => {
  const check = worker('completions')
  const files = {
    '/src/Card.vue': '<script setup lang="ts">defineProps<{age:number}>()</script><template>{{age}}</template>',
    '/src/App.vue': '<script setup lang="ts">import Card from "./Card.vue"</script>\n<template><Card :age="true"/>{{missing}}</template>',
    '/src/utils.ts': 'export const count: number = "wrong"',
  }
  async function problems() { return (await check({ validate: true, files, packages: [] })).problems }
  const issues = await problems()
  const labels = issues.map(issue => files[issue.path].slice(issue.start, issue.end))
  for (const token of ['age', 'missing', 'count']) assert.ok(labels.includes(token), token + ': ' + JSON.stringify(issues))
  files['/src/App.vue'] = files['/src/App.vue'].replace('"true"', '"3"').replace('{{missing}}', '')
  files['/src/utils.ts'] = 'export const count: number = 3'
  assert.equal((await problems()).length, 0)
  files['/src/App.vue'] = '<template>\n<div></template>'
  const broken = await problems()
  assert.equal(broken.length, 1)
  assert.match(broken[0].message, /missing end tag/i)
  assert.equal(broken[0].start, files['/src/App.vue'].indexOf('<div>'))
})

test('Oxlint reports original Vue UTF-16 offsets and applies only safe script fixes', async () => {
  const lint = worker('lint')
  const path = '/src/App.vue'
  const source = '<template>🌱 {{count}}</template>\n<script setup lang="ts">\nimport { ref as ref } from "vue"\nconst count = ref(3)\ndebugger\n</script>'
  const files = { [path]: source }
  const [check] = (await lint({ files, fix: false })).results
  assert.equal(check.text, source)
  const debuggerIssue = check.issues.find(i => i.code.includes('no-debugger'))
  assert.equal(source.slice(debuggerIssue.start, debuggerIssue.end), 'debugger')
  assert.ok(check.issues.some(i => i.code.includes('no-useless-rename')))
  const [fixed] = (await lint({ files, fix: true })).results
  assert.equal(fixed.text, source.replace('ref as ref', 'ref'))
})
