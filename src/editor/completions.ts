import { onBeforeUnmount } from 'vue'

export interface TextEdit { start: number; end: number; text: string }
export interface Suggestion {
  label: string
  kind: string
  start: number
  end: number
  additionalEdits?: TextEdit[]
}
export interface CompletionRequest { id: number; path: string; offset: number; files: Record<string, string> }
export interface CompletionResponse { id: number; items: Suggestion[] }
export type Complete = (path: string, offset: number) => Promise<Suggestion[]>

export interface Problem { path: string; start: number; end: number; origin: string; message: string }
export interface ValidationRequest { id: number; validate: true; files: Record<string, string>; packages: string[] }

export function useEditorTools(files: () => Record<string, string>, createWorker: () => Promise<Worker>) {
  let worker: Worker | undefined
  let starting: Promise<Worker> | undefined
  let closed = false
  let id = 0
  type Reply = CompletionResponse | { id: number; problems: Problem[] } | { id: number; error: string }
  const handlers = new Map<number, (reply: Reply) => void>()
  function dispose() {
    worker?.terminate()
    worker = undefined
    starting = undefined
    for (const [id, handler] of handlers) handler({ id, error: 'The editor worker stopped.' })
    handlers.clear()
  }
  onBeforeUnmount(() => { closed = true; dispose() })
  async function request(data: CompletionRequest | ValidationRequest) {
    if (!worker) {
      starting ??= createWorker().catch(error => { starting = undefined; throw error })
      worker = await starting
      if (closed) { dispose(); return { id: data.id, error: 'The editor was closed.' } as Reply }
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        handlers.get(data.id)?.(data)
        handlers.delete(data.id)
      }
      worker.onerror = dispose
    }
    return new Promise<Reply>(resolve => {
      handlers.set(data.id, resolve)
      worker!.postMessage(data)
    })
  }
  const complete: Complete = async (path, offset) => {
    const reply = await request({ id: ++id, path, offset, files: files() })
    return 'items' in reply ? reply.items : []
  }
  async function validate(packages: string[]) {
    const reply = await request({ id: ++id, validate: true, files: files(), packages })
    if ('problems' in reply) return reply.problems
    throw new Error('error' in reply ? reply.error : 'Unexpected validation response.')
  }
  return { complete, validate }
}
