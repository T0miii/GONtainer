export interface LintIssue { start: number; end: number; code: string; message: string }
export interface LintResult { path: string; text: string; issues: LintIssue[] }
export interface LintRequest { id: number; files: Record<string, string>; fix: boolean }
type Reply = { id: number; results: LintResult[] } | { id: number; error: string }

let worker: Worker | undefined
let sequence = 0
let idle: ReturnType<typeof setTimeout>
const pending = new Map<number, (reply: Reply) => void>()

export function lintFiles(files: Record<string, string>, fix = false): Promise<LintResult[]> {
  if (!Object.keys(files).length) return Promise.resolve([])
  clearTimeout(idle)
  if (!worker) {
    worker = new Worker(new URL('./lint.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      pending.get(data.id)?.(data)
      pending.delete(data.id)
      if (!pending.size) idle = setTimeout(() => { worker?.terminate(); worker = undefined }, 60_000)
    }
    worker.onerror = event => {
      for (const [id, handler] of pending) handler({ id, error: event.message || 'Oxlint worker stopped.' })
      pending.clear()
      worker?.terminate()
      worker = undefined
    }
  }
  const request: LintRequest = { id: ++sequence, files, fix }
  return new Promise((resolve, reject) => {
    pending.set(request.id, reply => 'error' in reply ? reject(new Error(reply.error)) : resolve(reply.results))
    worker!.postMessage(request)
  })
}
