// @vitest-environment jsdom
import { Blob } from 'node:buffer'
import { gzipSync } from 'node:zlib'
import { expect, test, vi } from 'vitest'
import { openDraft, publishFork, readFork } from '../src/forks'
const snapshot = { files: { '/src/App.vue': 'Hello' }, packages: [] }
const id = '309bce20-83c4-420f-9f35-9b59062c06c4'

test('drafts stay in a separate tab and restore their independent copy', async () => {
  const replace = vi.fn()
  const close = vi.fn()
  const open = vi.spyOn(window, 'open').mockReturnValue({ sessionStorage, location: { replace }, close })
  openDraft(snapshot, '/?panels=editor&explorer=collapsed')
  expect(replace.mock.calls[0][0]).toBe(location.origin + '/#draft')
  expect(await readFork('#draft')).toEqual(snapshot)
  expect(() => openDraft(snapshot, 'https://other.invalid')).toThrow('same-origin')
  open.mockReturnValueOnce(null)
  expect(() => openDraft(snapshot)).toThrow('pop-ups')
  open.mockReturnValueOnce({ close })
  expect(() => openDraft(snapshot)).toThrow()
  expect(close).toHaveBeenCalled()
})

test('short links upload snapshots, validate server replies and restore by ID', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  fetch.mockResolvedValueOnce(Response.json({ id })).mockResolvedValueOnce(Response.json(snapshot))
  expect(await publishFork(snapshot)).toBe(location.origin + '/#fork=' + id)
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(snapshot)
  expect(await readFork('#fork=' + id)).toEqual(snapshot)
  for (const [status, message] of [
    [404, 'not found'],
    [503, 'unavailable'],
  ]) {
    fetch.mockResolvedValueOnce(new Response('', { status }))
    await expect(readFork('#fork=' + id)).rejects.toThrow(message)
  }
  fetch.mockResolvedValueOnce(new Response('')).mockResolvedValueOnce(Response.json({ id: 'invalid' }))
  await expect(publishFork(snapshot)).rejects.toThrow('save')
  await expect(publishFork(snapshot)).rejects.toThrow('invalid ID')
  await expect(publishFork({ files: { '/x': 'a'.repeat(524288) }, packages: [] })).rejects.toThrow('limit')
})

test('legacy links restore zipped JSON and reject oversized or malformed data', async () => {
  vi.stubGlobal('Blob', Blob)
  const link = (value) => '#fork=v1.' + gzipSync(JSON.stringify(value)).toString('base64url')
  expect(await readFork(link(snapshot))).toEqual(snapshot)
  await expect(readFork('#invalid')).rejects.toThrow('Invalid')
  await expect(readFork(link({ files: { '/x': 'x'.repeat(525000) }, packages: [] }))).rejects.toThrow('limit')
})
