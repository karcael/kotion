// Tab and Shift+Tab inside a code block. Works on the block's plain text and
// offsets into it; the caller turns the edits into document changes.

export const CODE_INDENT = "  "

/** Replace `text.slice(from, to)` with `insert`, in original offsets. */
export interface TextEdit {
  from: number
  to: number
  insert: string
}

export interface IndentResult {
  /** Non-overlapping edits in ascending order. */
  edits: TextEdit[]
  /** The selection after the edits are applied. */
  selection: { from: number; to: number }
}

/** Offsets where the lines touched by the selection start. */
function selectedLineStarts(text: string, from: number, to: number): number[] {
  // A selection that ends at the very start of a line does not include it.
  const end = to > from && text[to - 1] === "\n" ? to - 1 : to
  const starts = [text.lastIndexOf("\n", from - 1) + 1]
  for (let i = text.indexOf("\n", from); i !== -1 && i < end; i = text.indexOf("\n", i + 1)) {
    starts.push(i + 1)
  }
  return starts
}

function lineEnd(text: string, start: number): number {
  const end = text.indexOf("\n", start)
  return end === -1 ? text.length : end
}

/** Moves an offset through edits given in ascending order. */
function mapOffset(edits: TextEdit[], offset: number, keepBeforeInsert: boolean): number {
  let shift = 0
  for (const edit of edits) {
    if (edit.from > offset) break
    if (edit.from === edit.to) {
      if (edit.from === offset && keepBeforeInsert) break
      shift += edit.insert.length
    } else if (offset >= edit.to) {
      shift += edit.insert.length - (edit.to - edit.from)
    } else {
      // Inside a removed range: land where it started.
      return edit.from + shift
    }
  }
  return offset + shift
}

/**
 * Tab: without a selection the indent goes in at the cursor; with one, every
 * selected line is indented (empty lines are left alone when several lines
 * are selected, so no trailing spaces appear).
 */
export function indentCode(
  text: string,
  from: number,
  to: number,
  unit: string = CODE_INDENT
): IndentResult {
  if (from === to) {
    return {
      edits: [{ from, to: from, insert: unit }],
      selection: { from: from + unit.length, to: from + unit.length },
    }
  }

  const starts = selectedLineStarts(text, from, to)
  const edits = starts
    .filter((start) => starts.length === 1 || lineEnd(text, start) > start)
    .map((start) => ({ from: start, to: start, insert: unit }))

  return {
    edits,
    selection: {
      // An indent added right at the selection start becomes part of it.
      from: mapOffset(edits, from, true),
      to: mapOffset(edits, to, false),
    },
  }
}

/** Shift+Tab: removes one level (a tab or up to `unit` spaces) per line. */
export function outdentCode(
  text: string,
  from: number,
  to: number,
  unit: string = CODE_INDENT
): IndentResult {
  const edits: TextEdit[] = []
  for (const start of selectedLineStarts(text, from, to)) {
    let length = 0
    if (text[start] === "\t") {
      length = 1
    } else {
      while (length < unit.length && text[start + length] === " ") length++
    }
    if (length > 0) edits.push({ from: start, to: start + length, insert: "" })
  }

  return {
    edits,
    selection: {
      from: mapOffset(edits, from, false),
      to: mapOffset(edits, to, false),
    },
  }
}

/** Applies edits (ascending, non-overlapping) to a string. */
export function applyEdits(text: string, edits: TextEdit[]): string {
  let out = text
  for (let i = edits.length - 1; i >= 0; i--) {
    const { from, to, insert } = edits[i]
    out = out.slice(0, from) + insert + out.slice(to)
  }
  return out
}
