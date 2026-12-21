import { describe, expect, it } from "vitest"
import { isPageEdit } from "./edit-tracking"

const paragraph = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
})

const page = { title: "Plan", content: paragraph("Merhaba") }

describe("isPageEdit", () => {
  it("counts a changed title", () => {
    expect(isPageEdit(page, { title: "Yeni plan" })).toBe(true)
  })

  it("does not count the same title sent again", () => {
    expect(isPageEdit(page, { title: "Plan" })).toBe(false)
  })

  it("counts changed content", () => {
    expect(isPageEdit(page, { content: paragraph("Merhaba dünya") })).toBe(true)
  })

  it("does not count identical content sent again", () => {
    expect(isPageEdit(page, { content: paragraph("Merhaba") })).toBe(false)
  })

  it("ignores the key order the database may return", () => {
    const stored = {
      content: [{ content: [{ text: "Merhaba", type: "text" }], type: "paragraph" }],
      type: "doc",
    }
    expect(
      isPageEdit({ title: "Plan", content: stored }, { content: paragraph("Merhaba") })
    ).toBe(false)
  })

  it("counts a change of attributes or marks", () => {
    const bold = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Merhaba", marks: [{ type: "bold" }] }],
        },
      ],
    }
    expect(isPageEdit(page, { content: bold })).toBe(true)
  })

  it("counts reordered blocks", () => {
    const two = {
      type: "doc",
      content: [paragraph("Bir").content[0], paragraph("İki").content[0]],
    }
    const swapped = {
      type: "doc",
      content: [paragraph("İki").content[0], paragraph("Bir").content[0]],
    }
    expect(isPageEdit({ title: "Plan", content: two }, { content: swapped })).toBe(true)
  })

  it("counts clearing the content and filling an empty page", () => {
    expect(isPageEdit(page, { content: null })).toBe(true)
    expect(isPageEdit({ title: "Plan", content: null }, { content: paragraph("") })).toBe(true)
  })

  it("does not count clearing content that is already empty", () => {
    expect(isPageEdit({ title: "Plan", content: null }, { content: null })).toBe(false)
    expect(isPageEdit({ title: "Plan", content: undefined }, { content: null })).toBe(false)
  })

  it("does not count updates that leave title and content alone", () => {
    expect(isPageEdit(page, {})).toBe(false)
    expect(isPageEdit(page, { isFavorite: true })).toBe(false)
    expect(isPageEdit(page, { isArchived: true })).toBe(false)
    expect(isPageEdit(page, { showOutline: true })).toBe(false)
    expect(isPageEdit(page, { icon: "Star", coverImage: "/api/files/u/a.png" })).toBe(false)
    expect(isPageEdit(page, { baseVersion: 3 })).toBe(false)
  })

  it("counts an edit that comes with other fields", () => {
    expect(isPageEdit(page, { title: "Yeni", isFavorite: true })).toBe(true)
  })

  it("does not count a title that is not a string", () => {
    expect(isPageEdit(page, { title: 42 })).toBe(false)
  })
})
