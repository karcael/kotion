import { describe, it, expect } from "vitest"
import { getSchema } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import TaskList from "@tiptap/extension-task-list"
import TaskItem from "@tiptap/extension-task-item"
import { convertBlock, convertTargets } from "./block-convert"

const schema = getSchema([StarterKit, TaskList, TaskItem])
const node = (json: object) => schema.nodeFromJSON(json)

const boldText = { type: "text", text: "Kalın", marks: [{ type: "bold" }] }
const paragraph = node({ type: "paragraph", content: [boldText] })

describe("convertTargets", () => {
  it("offers every other text block type for a paragraph", () => {
    const targets = convertTargets(paragraph)
    expect(targets).not.toContain("paragraph")
    expect(targets).toContain("heading1")
    expect(targets).toContain("codeBlock")
  })

  it("leaves the current heading level out", () => {
    const h2 = node({ type: "heading", attrs: { level: 2 }, content: [boldText] })
    expect(convertTargets(h2)).not.toContain("heading2")
    expect(convertTargets(h2)).toContain("heading1")
  })

  it("offers nothing for blocks that would lose content", () => {
    const twoItems = node({
      type: "bulletList",
      content: [
        { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }] },
        { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "b" }] }] },
      ],
    })
    const twoParagraphs = node({
      type: "blockquote",
      content: [{ type: "paragraph" }, { type: "paragraph" }],
    })
    expect(convertTargets(twoItems)).toEqual([])
    expect(convertTargets(twoParagraphs)).toEqual([])
    expect(convertTargets(node({ type: "horizontalRule" }))).toEqual([])
  })

  it("offers conversion for a list with a single item", () => {
    const oneItem = node({
      type: "orderedList",
      content: [{ type: "listItem", content: [{ type: "paragraph", content: [boldText] }] }],
    })
    expect(convertTargets(oneItem)).toContain("paragraph")
    expect(convertTargets(oneItem)).not.toContain("orderedList")
  })
})

describe("convertBlock", () => {
  it("keeps the formatting when a paragraph becomes a heading", () => {
    const result = convertBlock(paragraph, "heading2", schema)
    expect(result?.toJSON()).toEqual({
      type: "heading",
      attrs: { level: 2 },
      content: [boldText],
    })
  })

  it("wraps the text in a list item", () => {
    const result = convertBlock(paragraph, "taskList", schema)
    expect(result?.type.name).toBe("taskList")
    expect(result?.firstChild?.type.name).toBe("taskItem")
    expect(result?.firstChild?.attrs.checked).toBe(false)
    expect(result?.textContent).toBe("Kalın")
  })

  it("turns text into plain code", () => {
    const withBreak = node({
      type: "paragraph",
      content: [boldText, { type: "hardBreak" }, { type: "text", text: "satır" }],
    })
    const result = convertBlock(withBreak, "codeBlock", schema)
    expect(result?.type.name).toBe("codeBlock")
    expect(result?.textContent).toBe("Kalın\nsatır")
    expect(result?.firstChild?.marks).toEqual([])
  })

  it("turns code lines into line breaks", () => {
    const code = node({ type: "codeBlock", content: [{ type: "text", text: "a\nb" }] })
    const result = convertBlock(code, "paragraph", schema)
    expect(result?.toJSON()).toEqual({
      type: "paragraph",
      content: [
        { type: "text", text: "a" },
        { type: "hardBreak" },
        { type: "text", text: "b" },
      ],
    })
  })

  it("converts an empty block", () => {
    const result = convertBlock(node({ type: "paragraph" }), "blockquote", schema)
    expect(result?.toJSON()).toEqual({
      type: "blockquote",
      content: [{ type: "paragraph" }],
    })
  })

  it("refuses blocks that would lose content", () => {
    expect(convertBlock(node({ type: "horizontalRule" }), "paragraph", schema)).toBeNull()
  })
})
