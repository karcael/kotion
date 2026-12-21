import { describe, expect, it } from "vitest"
import { getSchema } from "@tiptap/core"
import { icons } from "lucide-react"
import { getEditorExtensions } from "@/components/editor/extensions"
import { isCellAlign } from "@/components/editor/table/cell-align"
import { ICON_COLORS, parseIcon } from "@/components/page-icon"
import { normalizeColumnWidths } from "./column-widths"
import { templates, type Template } from "./templates"

const schema = getSchema(getEditorExtensions())

interface JsonNode {
  type: string
  attrs?: Record<string, unknown>
  text?: string
  content?: JsonNode[]
}

/** The node and every node inside it, depth first. */
const nodesOf = (node: JsonNode): JsonNode[] => [
  node,
  ...(node.content ?? []).flatMap(nodesOf),
]

const allNodes = (template: Template) => nodesOf(template.content as JsonNode)

const nodesOfType = (template: Template, type: string) =>
  allNodes(template).filter((n) => n.type === type)

/** Everything a template shows: its name, description and all its text. */
const textsOf = (template: Template): string[] => [
  template.name,
  template.description,
  ...allNodes(template).flatMap((n) => (n.text === undefined ? [] : [n.text])),
]

const byId = templates.map((t) => [t.id, t] as const)

// Emoji, including the variation selector and keycap that turn plain
// characters into emoji.
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{20E3}]/u
// Dash punctuation (em, en and the like) and the minus sign. The plain
// hyphen stays allowed: "E-posta" is correct Turkish.
const DASH = /(?!-)\p{Pd}|\u2212/u

// The text column is about 660 pixels wide while editing on a desktop, and a
// table column is at least 120 pixels (extensions/index.ts), so a template
// table with more than five columns would scroll sideways on a desktop.
const MAX_TABLE_COLUMNS = 5

describe("templates", () => {
  it("have unique ids and names", () => {
    expect(new Set(templates.map((t) => t.id)).size).toBe(templates.length)
    expect(new Set(templates.map((t) => t.name)).size).toBe(templates.length)
  })

  it.each(byId)("%s is a valid document in the editor schema", (_, template) => {
    expect(() => schema.nodeFromJSON(template.content).check()).not.toThrow()
  })

  it.each(byId)("%s only uses attributes the schema knows", (_, template) => {
    for (const node of allNodes(template)) {
      // nodeFromJSON drops unknown attributes silently, so check() alone
      // would not notice a misspelled one.
      const known = Object.keys(schema.nodes[node.type]?.spec.attrs ?? {})
      for (const name of Object.keys(node.attrs ?? {})) {
        expect(known, `${node.type}.${name}`).toContain(name)
      }
    }
  })

  it.each(byId)("%s has no emoji or dashes in its text", (_, template) => {
    for (const value of textsOf(template)) {
      expect(value, value).not.toMatch(EMOJI)
      expect(value, value).not.toMatch(DASH)
    }
  })

  it.each(byId)("%s has a Lucide icon in an icon picker colour", (_, template) => {
    const parsed = parseIcon(template.icon)
    expect(parsed.type).toBe("lucide")
    if (parsed.type !== "lucide") return
    // The map holds no aliases, and a missing name falls back silently.
    expect(parsed.iconName in icons, parsed.iconName).toBe(true)
    expect(ICON_COLORS.map((c) => c.value)).toContain(parsed.color)
  })

  it.each(byId)("%s has tables with one header row and equal rows", (_, template) => {
    for (const table of nodesOfType(template, "table")) {
      const rows = table.content ?? []
      expect(rows.length).toBeGreaterThan(1)
      const width = rows[0].content?.length ?? 0
      expect(width).toBeGreaterThan(0)
      expect(width).toBeLessThanOrEqual(MAX_TABLE_COLUMNS)
      rows.forEach((row, index) => {
        const cells = row.content ?? []
        expect(cells).toHaveLength(width)
        const type = index === 0 ? "tableHeader" : "tableCell"
        expect(cells.every((c) => c.type === type)).toBe(true)
      })
    }
  })

  it.each(byId)("%s aligns every cell of a table column alike", (_, template) => {
    for (const table of nodesOfType(template, "table")) {
      const rows = (table.content ?? []).map((row) =>
        (row.content ?? []).map((cell) => cell.attrs?.textAlign ?? "left")
      )
      for (const row of rows) {
        row.forEach((align, col) => {
          expect(isCellAlign(align)).toBe(true)
          // The header sets the alignment for its column.
          expect(align).toBe(rows[0][col])
        })
      }
    }
  })

  it.each(byId)("%s has columns blocks that match their count", (_, template) => {
    for (const block of nodesOfType(template, "columns")) {
      const count = block.attrs?.count
      expect(block.content).toHaveLength(count as number)
      const widths = block.attrs?.widths
      if (widths !== undefined && widths !== null) {
        expect(normalizeColumnWidths(widths, count as number)).toEqual(widths)
      }
    }
  })
})

describe("template tables", () => {
  const find = (id: string) => templates.find((t) => t.id === id)!

  it("right-align the amount columns of the budget tables", () => {
    for (const id of ["budget", "travel-plan"]) {
      for (const table of nodesOfType(find(id), "table")) {
        const header = table.content?.[0].content ?? []
        const aligns = header.map((cell) => cell.attrs?.textAlign ?? "left")
        expect(aligns[0]).toBe("left")
        expect(aligns.slice(1).every((a) => a === "right")).toBe(true)
      }
    }
  })

  it("end the budget tables with a total row", () => {
    for (const id of ["budget", "travel-plan"]) {
      for (const table of nodesOfType(find(id), "table")) {
        const last = table.content?.at(-1)
        const label = last ? nodesOf(last).find((n) => n.text !== undefined) : undefined
        expect(label?.text).toBe("Toplam")
      }
    }
  })

  it("give the Cornell cue column less room than the notes", () => {
    const [block] = nodesOfType(find("cornell-notes"), "columns")
    expect(block.attrs?.widths).toEqual([30, 70])
  })
})
