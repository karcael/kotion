import { describe, it, expect } from "vitest"
import { applyEdits, indentCode, outdentCode } from "./code-indent"

function run(
  fn: typeof indentCode,
  text: string,
  from: number,
  to: number
): { text: string; from: number; to: number } {
  const result = fn(text, from, to)
  return { text: applyEdits(text, result.edits), ...result.selection }
}

describe("indentCode", () => {
  it("inserts the indent at the cursor when nothing is selected", () => {
    expect(run(indentCode, "ab", 1, 1)).toEqual({ text: "a  b", from: 3, to: 3 })
  })

  it("indents the whole line when a part of it is selected", () => {
    expect(run(indentCode, "let x\nlet y", 4, 5)).toEqual({
      text: "  let x\nlet y",
      from: 6,
      to: 7,
    })
  })

  it("indents every selected line and keeps the selection on them", () => {
    expect(run(indentCode, "a\nb\nc", 0, 3)).toEqual({
      text: "  a\n  b\nc",
      from: 0,
      to: 7,
    })
  })

  it("leaves out a line the selection only touches at its start", () => {
    expect(run(indentCode, "a\nb\nc", 0, 2)).toEqual({
      text: "  a\nb\nc",
      from: 0,
      to: 4,
    })
  })

  it("leaves empty lines of a multi-line selection without trailing spaces", () => {
    expect(run(indentCode, "a\n\nb", 0, 4)).toEqual({
      text: "  a\n\n  b",
      from: 0,
      to: 8,
    })
  })

  it("returns edits in ascending order", () => {
    const { edits } = indentCode("a\nb\nc", 0, 5)
    expect(edits.map((e) => e.from)).toEqual([0, 2, 4])
  })
})

describe("outdentCode", () => {
  it("removes up to two leading spaces from the cursor's line", () => {
    expect(run(outdentCode, "    x", 5, 5)).toEqual({ text: "  x", from: 3, to: 3 })
  })

  it("removes a single leading space", () => {
    expect(run(outdentCode, " x", 2, 2)).toEqual({ text: "x", from: 1, to: 1 })
  })

  it("removes a leading tab", () => {
    expect(run(outdentCode, "\tx", 2, 2)).toEqual({ text: "x", from: 1, to: 1 })
  })

  it("changes nothing on a line without indentation", () => {
    expect(outdentCode("x", 1, 1)).toEqual({
      edits: [],
      selection: { from: 1, to: 1 },
    })
  })

  it("moves a cursor inside the removed indentation to the line start", () => {
    expect(run(outdentCode, "    x", 1, 1)).toEqual({ text: "  x", from: 0, to: 0 })
  })

  it("outdents every selected line", () => {
    expect(run(outdentCode, "  a\n    b\nc", 0, 9)).toEqual({
      text: "a\n  b\nc",
      from: 0,
      to: 5,
    })
  })

  it("only touches the cursor's line", () => {
    expect(run(outdentCode, "  a\n  b", 6, 6)).toEqual({
      text: "  a\nb",
      from: 4,
      to: 4,
    })
  })
})
