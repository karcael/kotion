import { Fragment, type Node as PMNode, type Schema } from "@tiptap/pm/model"

// "Dönüştür" in the block menu. Only blocks that hold a single run of text
// can be converted; anything else (images, tables, several list items or
// paragraphs) would lose content, so it is not offered.

export type ConvertTarget =
  | "paragraph"
  | "heading1"
  | "heading2"
  | "heading3"
  | "bulletList"
  | "orderedList"
  | "taskList"
  | "codeBlock"
  | "blockquote"

export const CONVERT_TARGETS: ConvertTarget[] = [
  "paragraph",
  "heading1",
  "heading2",
  "heading3",
  "bulletList",
  "orderedList",
  "taskList",
  "codeBlock",
  "blockquote",
]

/** Wrappers that may hold exactly one item or paragraph to be convertible. */
const WRAPPERS = new Set(["bulletList", "orderedList", "taskList", "listItem", "taskItem", "blockquote"])

/** The block's single text block, or null when it holds anything else. */
function soleTextblock(node: PMNode): PMNode | null {
  if (node.type.name === "paragraph" || node.type.name === "heading" || node.type.name === "codeBlock") {
    return node
  }
  if (WRAPPERS.has(node.type.name) && node.childCount === 1 && node.firstChild) {
    return soleTextblock(node.firstChild)
  }
  return null
}

function currentTarget(node: PMNode): ConvertTarget | null {
  if (node.type.name === "heading") {
    const level = node.attrs.level as number
    return level >= 1 && level <= 3 ? (`heading${level}` as ConvertTarget) : null
  }
  return CONVERT_TARGETS.includes(node.type.name as ConvertTarget)
    ? (node.type.name as ConvertTarget)
    : null
}

/** Types the block can be turned into; empty when conversion is not safe. */
export function convertTargets(node: PMNode): ConvertTarget[] {
  if (!soleTextblock(node)) return []
  const current = currentTarget(node)
  return CONVERT_TARGETS.filter((t) => t !== current)
}

/** Inline content of a text block; code lines become line breaks. */
function inlineContent(textblock: PMNode, schema: Schema): Fragment {
  if (textblock.type.name !== "codeBlock") return textblock.content
  const hardBreak = schema.nodes.hardBreak
  const nodes: PMNode[] = []
  textblock.textContent.split("\n").forEach((line, i) => {
    if (i > 0 && hardBreak) nodes.push(hardBreak.create())
    if (line) nodes.push(schema.text(line))
  })
  return Fragment.from(nodes)
}

/** Plain text of a text block; line breaks become new lines. */
function plainText(textblock: PMNode): string {
  let text = ""
  textblock.forEach((child) => {
    if (child.isText) text += child.text
    else if (child.type.name === "hardBreak") text += "\n"
  })
  return text
}

/** The converted block, or null when the block cannot be converted. */
export function convertBlock(node: PMNode, target: ConvertTarget, schema: Schema): PMNode | null {
  const textblock = soleTextblock(node)
  if (!textblock) return null

  const { nodes } = schema
  const inline = inlineContent(textblock, schema)
  const paragraph = () => nodes.paragraph.create(null, inline)

  switch (target) {
    case "paragraph":
      return paragraph()
    case "heading1":
    case "heading2":
    case "heading3":
      return nodes.heading.create({ level: Number(target.slice(-1)) }, inline)
    case "bulletList":
    case "orderedList":
      return nodes[target].create(null, nodes.listItem.create(null, paragraph()))
    case "taskList":
      return nodes.taskList.create(null, nodes.taskItem.create({ checked: false }, paragraph()))
    case "blockquote":
      return nodes.blockquote.create(null, paragraph())
    case "codeBlock": {
      const text =
        textblock.type.name === "codeBlock" ? textblock.textContent : plainText(textblock)
      return nodes.codeBlock.create(null, text ? schema.text(text) : null)
    }
  }
}
