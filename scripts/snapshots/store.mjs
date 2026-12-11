import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { mkdir, open, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'

const limit = 512 * 1024
const route = /^\/api\/forks(?:\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}))?$/

export function snapshotApi(directory, allowedOrigin) {
  const root = resolve(directory)
  return async (req, res, next) => {
    const match = route.exec(req.url?.split('?')[0])
    if (!match) return next()
    const reply = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      res.end(JSON.stringify(data))
    }
    const origin = req.headers.origin
    if (origin && origin !== allowedOrigin && (allowedOrigin || !['http://', 'https://'].some(s => origin === s + req.headers.host))) {
      return reply(403, { error: 'Origin is not allowed.' })
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
    }
    try {
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
        res.writeHead(204).end()
        return
      }
      if (req.method === 'GET' && match[1]) {
        const path = resolve(root, basename(match[1]))
        if (dirname(path) !== root) return reply(404, { error: 'Snapshot not found.' })
        // Open the validated leaf directly so a symlink cannot redirect a read on POSIX.
        const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW)
        try {
          return reply(200, JSON.parse(await file.readFile('utf8')))
        } finally {
          await file.close()
        }
      }
      if (req.method !== 'POST' || match[1]) return reply(405, { error: 'Unsupported method.' })
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reply(415, { error: 'Expected JSON.' })
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > limit) return reply(413, { error: 'Snapshot exceeds 512 KiB.' })
        chunks.push(chunk)
      }
      const project = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if (!project?.files || typeof project.files['/src/App.vue'] !== 'string' ||
          !Object.entries(project.files).every(([path, value]) => path.startsWith('/') && typeof value === 'string') ||
          !Array.isArray(project.packages) || project.packages.length > 128 ||
          !project.packages.every(spec => typeof spec === 'string')) return reply(400, { error: 'Invalid snapshot.' })
      const id = randomUUID()
      await mkdir(root, { recursive: true })
      await writeFile(join(root, id), JSON.stringify({ files: project.files, packages: project.packages }), { flag: 'wx' })
      reply(201, { id })
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ELOOP') return reply(404, { error: 'Snapshot not found.' })
      if (error instanceof SyntaxError) return reply(400, { error: 'Invalid JSON.' })
      reply(500, { error: 'Snapshot storage unavailable.' })
    }
  }
}
