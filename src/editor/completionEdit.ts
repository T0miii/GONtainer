import type { Suggestion } from './completions'

// Combine the symbol and import edits into a single native textarea undo step.
export function completionEdit(source: string, item: Suggestion) {
  const edits = [
    ...(item.additionalEdits ?? []),
    { start: item.start, end: item.end, text: item.label },
  ].sort((a, b) => a.start - b.start || a.end - b.end)
  const start = edits[0].start
  let end = start
  let text = ''
  let caret = item.start + item.label.length
  for (const edit of edits) {
    if (edit.start < end || edit.end > source.length) return
    text += source.slice(end, edit.start) + edit.text
    end = edit.end
  }
  for (const edit of item.additionalEdits ?? []) {
    if (edit.end <= item.start) caret += edit.text.length - (edit.end - edit.start)
  }
  return { start, end, text, caret }
}
