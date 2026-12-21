import { describe, it, expect } from "vitest"
import { getSchema } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import { LayoutTable } from "./table-node"
import type { Node as PMNode } from "@tiptap/pm/model"
import { EditorState, TextSelection, type Command } from "@tiptap/pm/state"
import { TableCellExtended } from "../extensions/table-cell-extended"
import { TableHeaderExtended } from "../extensions/table-header-extended"
import { TableRowExtended } from "../extensions/table-row-extended"
import { cellAlignAttributes, nextAlign } from "./cell-align"
import { tableEdgeClasses } from "./table-edges"
import {
  clampTableSize,
  columnAlign,
  deleteColumnAt,
  deleteRowAt,
  deleteTableAt,
  duplicateRow,
  equalizeColumns,
  isPinned,
  setTableLayout,
  tableLayout,
  togglePin,
  hasHeaderColumn,
  hasHeaderRow,
  insertColumnAt,
  insertRowAt,
  moveColumn,
  moveRow,
  selectCellAt,
  setColumnAlign,
  tableAt,
  toggleHeaderColumnAt,
  toggleHeaderRowAt,
} from "./table-ops"

const schema = getSchema([
  StarterKit,
  LayoutTable,
  TableRowExtended,
  TableHeaderExtended,
  TableCellExtended,
])

type CellSpec = string | { text: string; attrs?: Record<string, unknown> }

const para = (text: string) =>
  schema.nodes.paragraph.create(null, text ? schema.text(text) : undefined)

const makeCell = (type: "tableCell" | "tableHeader") => (spec: CellSpec) => {
  const { text, attrs } = typeof spec === "string" ? { text: spec, attrs: {} } : spec
  return schema.nodes[type].create(attrs, para(text))
}
const td = makeCell("tableCell")
const th = makeCell("tableHeader")

const table = (rows: PMNode[][]) =>
  schema.nodes.table.create(
    null,
    rows.map((cells) => schema.nodes.tableRow.create(null, cells))
  )

const BEFORE = para("before")
// Position right before the table node in every test document.
const TABLE_POS = BEFORE.nodeSize

const stateWith = (tableNode: PMNode) =>
  EditorState.create({
    doc: schema.nodes.doc.create(null, [BEFORE, tableNode, para("after")]),
  })

/** Runs a command and returns whether it applied and the resulting state. */
function run(command: Command, state: EditorState) {
  let next = state
  const ok = command(state, (tr) => {
    next = state.apply(tr)
  })
  return { ok, state: next }
}

/** Table contents as text, header cells marked with an asterisk. */
function grid(state: EditorState): string[][] {
  const node = tableAt(state.doc, TABLE_POS)
  if (!node) throw new Error("no table at TABLE_POS")
  const rows: string[][] = []
  node.forEach((row) => {
    const cells: string[] = []
    row.forEach((cell) => {
      const mark = cell.type.name === "tableHeader" ? "*" : ""
      cells.push(mark + cell.textContent)
    })
    rows.push(cells)
  })
  return rows
}

function cellAttr(state: EditorState, row: number, col: number, name: string) {
  return tableAt(state.doc, TABLE_POS)!.child(row).child(col).attrs[name]
}

// A 3x3 table with a header row:
//   *A *B *C
//    1  2  3
//    4  5  6
const basic = () =>
  table([
    [th("A"), th("B"), th("C")],
    [td("1"), td("2"), td("3")],
    [td("4"), td("5"), td("6")],
  ])

describe("tableAt", () => {
  it("finds the table at its position and nothing elsewhere", () => {
    const state = stateWith(basic())
    expect(tableAt(state.doc, TABLE_POS)?.type.name).toBe("table")
    expect(tableAt(state.doc, 0)).toBeNull()
    expect(tableAt(state.doc, 9999)).toBeNull()
  })
})

describe("insertRowAt", () => {
  it("adds a body row below the header row", () => {
    const { ok, state } = run(insertRowAt(TABLE_POS, 1), stateWith(basic()))
    expect(ok).toBe(true)
    expect(grid(state)).toEqual([
      ["*A", "*B", "*C"],
      ["", "", ""],
      ["1", "2", "3"],
      ["4", "5", "6"],
    ])
  })

  it("adds a row at the end", () => {
    const { state } = run(insertRowAt(TABLE_POS, 3), stateWith(basic()))
    expect(grid(state).at(-1)).toEqual(["", "", ""])
    expect(grid(state)).toHaveLength(4)
  })

  it("keeps the alignment of the column for the new cells", () => {
    const tableNode = table([
      [th("A"), th({ text: "N", attrs: { textAlign: "right" } })],
      [td("x"), td({ text: "1", attrs: { textAlign: "right" } })],
    ])
    const { state } = run(insertRowAt(TABLE_POS, 2), stateWith(tableNode))
    expect(cellAttr(state, 2, 0, "textAlign")).toBe("left")
    expect(cellAttr(state, 2, 1, "textAlign")).toBe("right")
  })

  it("rejects an index outside the table", () => {
    expect(run(insertRowAt(TABLE_POS, 4), stateWith(basic())).ok).toBe(false)
    expect(run(insertRowAt(TABLE_POS, -1), stateWith(basic())).ok).toBe(false)
    expect(run(insertRowAt(0, 1), stateWith(basic())).ok).toBe(false)
  })
})

describe("insertColumnAt", () => {
  it("adds a column on the left with a header cell in the header row", () => {
    const { state } = run(insertColumnAt(TABLE_POS, 0), stateWith(basic()))
    expect(grid(state)).toEqual([
      ["*", "*A", "*B", "*C"],
      ["", "1", "2", "3"],
      ["", "4", "5", "6"],
    ])
  })

  it("adds a column at the end", () => {
    const { state } = run(insertColumnAt(TABLE_POS, 3), stateWith(basic()))
    expect(grid(state)[1]).toEqual(["1", "2", "3", ""])
  })
})

describe("deleteRowAt and deleteColumnAt", () => {
  it("deletes the given row", () => {
    const { ok, state } = run(deleteRowAt(TABLE_POS, 1), stateWith(basic()))
    expect(ok).toBe(true)
    expect(grid(state)).toEqual([
      ["*A", "*B", "*C"],
      ["4", "5", "6"],
    ])
  })

  it("deletes the given column", () => {
    const { state } = run(deleteColumnAt(TABLE_POS, 1), stateWith(basic()))
    expect(grid(state)).toEqual([
      ["*A", "*C"],
      ["1", "3"],
      ["4", "6"],
    ])
  })

  it("refuses to delete the only row or the only column", () => {
    const single = table([[td("a"), td("b")]])
    expect(run(deleteRowAt(TABLE_POS, 0), stateWith(single)).ok).toBe(false)
    const narrow = table([[td("a")], [td("b")]])
    expect(run(deleteColumnAt(TABLE_POS, 0), stateWith(narrow)).ok).toBe(false)
  })
})

describe("deleteTableAt", () => {
  it("removes the table and leaves a valid document", () => {
    const { ok, state } = run(deleteTableAt(TABLE_POS), stateWith(basic()))
    expect(ok).toBe(true)
    expect(tableAt(state.doc, TABLE_POS)).toBeNull()
    expect(state.doc.childCount).toBe(2)
    expect(() => state.doc.check()).not.toThrow()
  })

  it("leaves an empty paragraph when the table was the only block", () => {
    const state = EditorState.create({
      doc: schema.nodes.doc.create(null, [basic()]),
    })
    const result = run(deleteTableAt(0), state)
    expect(result.ok).toBe(true)
    expect(result.state.doc.childCount).toBe(1)
    expect(result.state.doc.firstChild?.type.name).toBe("paragraph")
  })
})

describe("moveRow", () => {
  it("moves a body row down and up", () => {
    const down = run(moveRow(TABLE_POS, 1, 2), stateWith(basic()))
    expect(down.ok).toBe(true)
    expect(grid(down.state).slice(1)).toEqual([
      ["4", "5", "6"],
      ["1", "2", "3"],
    ])
    const up = run(moveRow(TABLE_POS, 2, 1), stateWith(basic()))
    expect(grid(up.state).slice(1)).toEqual([
      ["4", "5", "6"],
      ["1", "2", "3"],
    ])
  })

  it("keeps the header row on top", () => {
    expect(run(moveRow(TABLE_POS, 1, 0), stateWith(basic())).ok).toBe(false)
    expect(run(moveRow(TABLE_POS, 0, 2), stateWith(basic())).ok).toBe(false)
  })

  it("keeps header column cells as headers", () => {
    const tableNode = table([
      [th("A"), td("1")],
      [th("B"), td("2")],
    ])
    const { state } = run(moveRow(TABLE_POS, 0, 1), stateWith(tableNode))
    expect(grid(state)).toEqual([
      ["*B", "2"],
      ["*A", "1"],
    ])
  })

  it("puts the cursor in the moved row", () => {
    const { state } = run(moveRow(TABLE_POS, 1, 2), stateWith(basic()))
    const $from = state.selection.$from
    expect(state.selection).toBeInstanceOf(TextSelection)
    expect($from.parent.textContent).toBe("1")
  })

  it("refuses rows joined by a merged cell", () => {
    const merged = table([
      [th("A"), th("B")],
      [td({ text: "1", attrs: { rowspan: 2 } }), td("2")],
      [td("3")],
    ])
    expect(run(moveRow(TABLE_POS, 1, 2), stateWith(merged)).ok).toBe(false)
    expect(run(moveRow(TABLE_POS, 0, 1), stateWith(merged)).ok).toBe(false)
  })

  it("refuses indexes outside the table", () => {
    expect(run(moveRow(TABLE_POS, 2, 3), stateWith(basic())).ok).toBe(false)
    expect(run(moveRow(TABLE_POS, 1, 1), stateWith(basic())).ok).toBe(false)
  })
})

describe("moveColumn", () => {
  it("moves a column and keeps the header row", () => {
    const { ok, state } = run(moveColumn(TABLE_POS, 0, 2), stateWith(basic()))
    expect(ok).toBe(true)
    expect(grid(state)).toEqual([
      ["*B", "*C", "*A"],
      ["2", "3", "1"],
      ["5", "6", "4"],
    ])
  })

  it("keeps the header column on the left", () => {
    const tableNode = table([
      [th("A"), td("1"), td("x")],
      [th("B"), td("2"), td("y")],
    ])
    expect(run(moveColumn(TABLE_POS, 1, 0), stateWith(tableNode)).ok).toBe(false)
    const { ok, state } = run(moveColumn(TABLE_POS, 2, 1), stateWith(tableNode))
    expect(ok).toBe(true)
    expect(grid(state)).toEqual([
      ["*A", "x", "1"],
      ["*B", "y", "2"],
    ])
  })

  it("moves a cell that spans rows together with its column", () => {
    const tableNode = table([
      [td("a"), td({ text: "b", attrs: { rowspan: 2 } }), td("c")],
      [td("d"), td("f")],
    ])
    const { ok, state } = run(moveColumn(TABLE_POS, 1, 2), stateWith(tableNode))
    expect(ok).toBe(true)
    expect(grid(state)).toEqual([
      ["a", "c", "b"],
      ["d", "f"],
    ])
    expect(() => state.doc.check()).not.toThrow()
  })

  it("refuses columns joined by a merged cell", () => {
    const merged = table([
      [th({ text: "A", attrs: { colspan: 2 } }), th("C")],
      [td("1"), td("2"), td("3")],
    ])
    expect(run(moveColumn(TABLE_POS, 1, 2), stateWith(merged)).ok).toBe(false)
  })
})

describe("duplicateRow", () => {
  it("inserts a copy below the row", () => {
    const { ok, state } = run(duplicateRow(TABLE_POS, 1), stateWith(basic()))
    expect(ok).toBe(true)
    expect(grid(state)).toEqual([
      ["*A", "*B", "*C"],
      ["1", "2", "3"],
      ["1", "2", "3"],
      ["4", "5", "6"],
    ])
  })

  it("turns a copied header row into a body row", () => {
    const { state } = run(duplicateRow(TABLE_POS, 0), stateWith(basic()))
    expect(grid(state).slice(0, 2)).toEqual([
      ["*A", "*B", "*C"],
      ["A", "B", "C"],
    ])
  })

  it("refuses a row joined to another by a merged cell", () => {
    const merged = table([
      [td({ text: "1", attrs: { rowspan: 2 } }), td("2")],
      [td("3")],
    ])
    expect(run(duplicateRow(TABLE_POS, 0), stateWith(merged)).ok).toBe(false)
    expect(run(duplicateRow(TABLE_POS, 1), stateWith(merged)).ok).toBe(false)
  })
})

describe("header row and column", () => {
  it("detects a header row and a header column", () => {
    expect(hasHeaderRow(basic())).toBe(true)
    expect(hasHeaderColumn(basic())).toBe(false)
    const side = table([
      [th("A"), td("1")],
      [th("B"), td("2")],
    ])
    expect(hasHeaderRow(side)).toBe(false)
    expect(hasHeaderColumn(side)).toBe(true)
  })

  it("toggles the header row", () => {
    const off = run(toggleHeaderRowAt(TABLE_POS), stateWith(basic()))
    expect(grid(off.state)[0]).toEqual(["A", "B", "C"])
    const on = run(toggleHeaderRowAt(TABLE_POS), off.state)
    expect(grid(on.state)[0]).toEqual(["*A", "*B", "*C"])
  })

  it("keeps the corner cell when the other header stays on", () => {
    const both = run(toggleHeaderColumnAt(TABLE_POS), stateWith(basic()))
    expect(grid(both.state).map((r) => r[0])).toEqual(["*A", "*1", "*4"])
    const rowOff = run(toggleHeaderRowAt(TABLE_POS), both.state)
    expect(grid(rowOff.state)[0]).toEqual(["*A", "B", "C"])
    expect(hasHeaderColumn(tableAt(rowOff.state.doc, TABLE_POS)!)).toBe(true)
  })
})

describe("column alignment", () => {
  it("reads the alignment most cells of a column share", () => {
    const tableNode = table([
      [th("A"), th("N")],
      [td("x"), td({ text: "1", attrs: { textAlign: "right" } })],
      [td("y"), td({ text: "2", attrs: { textAlign: "right" } })],
    ])
    expect(columnAlign(tableNode, 0)).toBe("left")
    expect(columnAlign(tableNode, 1)).toBe("right")
  })

  it("cycles left, center, right", () => {
    expect(nextAlign("left")).toBe("center")
    expect(nextAlign("center")).toBe("right")
    expect(nextAlign("right")).toBe("left")
  })

  it("aligns every cell of the column, the header included", () => {
    const { ok, state } = run(
      setColumnAlign(TABLE_POS, 2, "right"),
      stateWith(basic())
    )
    expect(ok).toBe(true)
    expect([0, 1, 2].map((r) => cellAttr(state, r, 2, "textAlign"))).toEqual([
      "right",
      "right",
      "right",
    ])
    expect(cellAttr(state, 1, 1, "textAlign")).toBe("left")
  })
})

describe("equalizeColumns", () => {
  it("clears stored column widths", () => {
    const tableNode = table([
      [th({ text: "A", attrs: { colwidth: [200] } }), th("B")],
      [td({ text: "1", attrs: { colwidth: [200] } }), td("2")],
    ])
    const { ok, state } = run(equalizeColumns(TABLE_POS), stateWith(tableNode))
    expect(ok).toBe(true)
    expect(cellAttr(state, 0, 0, "colwidth")).toBeNull()
    expect(cellAttr(state, 1, 0, "colwidth")).toBeNull()
  })

  it("does nothing when no width is stored", () => {
    expect(run(equalizeColumns(TABLE_POS), stateWith(basic())).ok).toBe(false)
  })
})

describe("clampTableSize", () => {
  it("keeps sizes between 1 and 20", () => {
    expect(clampTableSize(3, 4)).toEqual({ rows: 3, cols: 4 })
    expect(clampTableSize(0, -2)).toEqual({ rows: 1, cols: 1 })
    expect(clampTableSize(50, 21)).toEqual({ rows: 20, cols: 20 })
    expect(clampTableSize(Number.NaN, 2.7)).toEqual({ rows: 1, cols: 2 })
  })
})

describe("cellAlignAttributes", () => {
  const attrs = cellAlignAttributes()
  const el = (style: Record<string, string>) =>
    ({ style } as unknown as HTMLElement)

  it("reads the alignment from the cell style", () => {
    expect(attrs.textAlign.parseHTML(el({ textAlign: "right" }))).toBe("right")
    expect(attrs.textAlign.parseHTML(el({ textAlign: "" }))).toBe("left")
    expect(attrs.textAlign.parseHTML(el({ textAlign: "justify" }))).toBe("left")
    expect(attrs.verticalAlign.parseHTML(el({ verticalAlign: "middle" }))).toBe(
      "middle"
    )
  })

  it("writes tabular figures for right-aligned cells only", () => {
    expect(attrs.textAlign.renderHTML({ textAlign: "left" })).toEqual({})
    expect(attrs.textAlign.renderHTML({ textAlign: "center" })).toEqual({
      style: "text-align: center",
    })
    expect(attrs.textAlign.renderHTML({ textAlign: "right" })).toEqual({
      style: "text-align: right; font-variant-numeric: tabular-nums",
    })
  })
})

describe("tableEdgeClasses", () => {
  it("marks the cells on the outer edges", () => {
    const tableNode = basic()
    const classes = [...tableEdgeClasses(tableNode).values()]
    expect(classes).toEqual([
      "is-first-row is-first-col",
      "is-first-row",
      "is-first-row is-last-col",
      "is-first-col",
      "is-last-col",
      "is-last-row is-first-col",
      "is-last-row",
      "is-last-row is-last-col",
    ])
  })

  it("puts a cell that reaches the right edge from above on that edge", () => {
    // a b
    // c b   (b spans two rows; c is the last cell of its row but not on the edge)
    const tableNode = table([
      [td("a"), td({ text: "b", attrs: { rowspan: 2 } })],
      [td("c")],
    ])
    const byText = new Map<string, string>()
    for (const [pos, className] of tableEdgeClasses(tableNode)) {
      byText.set(tableNode.nodeAt(pos)!.textContent, className)
    }
    expect(byText.get("b")).toBe("is-first-row is-last-row is-last-col")
    expect(byText.get("c")).toBe("is-last-row is-first-col")
  })
})

describe("selectCellAt", () => {
  it("puts the cursor in the given cell", () => {
    const { ok, state } = run(selectCellAt(TABLE_POS, 2, 1), stateWith(basic()))
    expect(ok).toBe(true)
    expect(state.selection.$from.parent.textContent).toBe("5")
  })

  it("refuses a cell outside the table", () => {
    expect(run(selectCellAt(TABLE_POS, 3, 0), stateWith(basic())).ok).toBe(false)
  })
})

describe("setTableLayout", () => {
  it("stores the width setting on the table and reads it back", () => {
    const start = stateWith(basic())
    expect(tableLayout(start.doc.nodeAt(TABLE_POS)!)).toBe("auto")
    const { ok, state } = run(setTableLayout(TABLE_POS, "wide"), start)
    expect(ok).toBe(true)
    expect(tableLayout(state.doc.nodeAt(TABLE_POS)!)).toBe("wide")
  })

  it("does nothing when the setting is already there", () => {
    expect(run(setTableLayout(TABLE_POS, "auto"), stateWith(basic())).ok).toBe(false)
  })
})

describe("togglePin", () => {
  it("switches the pinned first row and first column separately", () => {
    let state = stateWith(basic())
    expect(isPinned(state.doc.nodeAt(TABLE_POS)!, "pinRow")).toBe(false)
    state = run(togglePin(TABLE_POS, "pinRow"), state).state
    expect(isPinned(state.doc.nodeAt(TABLE_POS)!, "pinRow")).toBe(true)
    expect(isPinned(state.doc.nodeAt(TABLE_POS)!, "pinColumn")).toBe(false)
    state = run(togglePin(TABLE_POS, "pinColumn"), state).state
    state = run(togglePin(TABLE_POS, "pinRow"), state).state
    expect(isPinned(state.doc.nodeAt(TABLE_POS)!, "pinRow")).toBe(false)
    expect(isPinned(state.doc.nodeAt(TABLE_POS)!, "pinColumn")).toBe(true)
  })
})
