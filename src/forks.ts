export interface Fork {
  files: Record<string, string>
  packages: string[]
}

const prefix = '#fork=v1.'
const maxLink = 64_000
const maxSource = 512 * 1024

const api = (import.meta.env.VITE_SNAPSHOT_API || '/api/forks').replace(/\/$/, '')
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/

function playgroundUrl(hash: string) {
  const url = new URL(location.href)
  url.searchParams.delete('panels')
  url.searchParams.delete('explorer')
  url.hash = hash
  return url.href
}

export function openDraft(project: Fork) {
  const tab = window.open('about:blank', '_blank')
  if (!tab) throw new Error('Allow pop-ups to open a fork in a new tab.')
  try {
    tab.opener = null
    tab.sessionStorage.setItem('gontainer-draft', JSON.stringify(project))
    tab.location.replace(playgroundUrl('draft'))
  } catch (error) {
    tab.close()
    throw error
  }
}

export async function publishFork(project: Fork) {
  const body = JSON.stringify(project)
  if (new Blob([body]).size > maxSource) throw new Error('Project exceeds the 512 KiB sharing limit.')
  const response = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Could not save this snapshot. Check the snapshot service and try again.')
  }
  const { id } = await response.json()
  if (!idPattern.test(id)) throw new Error('Snapshot service returned an invalid ID.')
  return playgroundUrl('fork=' + id)
}

export async function readFork(hash: string): Promise<Fork> {
  if (hash === '#draft') return validate(JSON.parse(sessionStorage.getItem('gontainer-draft') || 'null'))
  const id = hash.slice('#fork='.length)
  if (hash.startsWith('#fork=') && idPattern.test(id)) {
    const response = await fetch(api + '/' + id)
    if (!response.ok) throw new Error(response.status === 404 ? 'Snapshot not found.' : 'Snapshot service unavailable.')
    return validate(await response.json())
  }
  if (!hash.startsWith(prefix) || hash.length > maxLink) throw new Error('Invalid fork link.')
  const packed = atob(hash.slice(prefix.length).replaceAll('-', '+').replaceAll('_', '/'))
  const stream = new Blob([Uint8Array.from(packed, char => char.charCodeAt(0))]).stream()
    .pipeThrough(new DecompressionStream('gzip'))
  const reader = stream.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let length = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.length
    if (length > maxSource) {
      await reader.cancel()
      throw new Error('Fork exceeds the size limit.')
    }
    chunks.push(value)
  }
  return validate(JSON.parse(await new Blob(chunks).text()))
}

function validate(project: ReturnType<typeof JSON.parse>): Fork {
  if (!project?.files || typeof project.files !== 'object' || Array.isArray(project.files) ||
      typeof project.files['/src/App.vue'] !== 'string' ||
      !Object.entries(project.files).every(([path, text]) => path.startsWith('/') && typeof text === 'string') ||
      !Array.isArray(project.packages) || project.packages.length > 128 ||
      !project.packages.every((spec: unknown) => typeof spec === 'string')) throw new Error('Invalid project files.')
  return { files: project.files, packages: project.packages }
}
