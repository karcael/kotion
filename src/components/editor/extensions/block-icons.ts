import type { DOMOutputSpec } from "@tiptap/pm/model"

const SVG_NS = "http://www.w3.org/2000/svg"

/** One element of a lucide icon: its tag and attributes. */
export type IconShape = [tag: "path" | "circle", attrs: Record<string, string>]

// Shapes of the lucide icons used in serialised HTML (export and clipboard),
// where React components cannot be rendered. Copied from lucide-react.
export const ICON_INFO: IconShape[] = [
  ["circle", { cx: "12", cy: "12", r: "10" }],
  ["path", { d: "M12 16v-4" }],
  ["path", { d: "M12 8h.01" }],
]
export const ICON_TRIANGLE_ALERT: IconShape[] = [
  ["path", { d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" }],
  ["path", { d: "M12 9v4" }],
  ["path", { d: "M12 17h.01" }],
]
export const ICON_CIRCLE_CHECK: IconShape[] = [
  ["circle", { cx: "12", cy: "12", r: "10" }],
  ["path", { d: "m9 12 2 2 4-4" }],
]
export const ICON_CIRCLE_X: IconShape[] = [
  ["circle", { cx: "12", cy: "12", r: "10" }],
  ["path", { d: "m15 9-6 6" }],
  ["path", { d: "m9 9 6 6" }],
]
export const ICON_CHEVRON_RIGHT: IconShape[] = [["path", { d: "m9 18 6-6-6-6" }]]
export const ICON_FILE_TEXT: IconShape[] = [
  ["path", { d: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" }],
  ["path", { d: "M14 2v5a1 1 0 0 0 1 1h5" }],
  ["path", { d: "M10 9H8" }],
  ["path", { d: "M16 13H8" }],
  ["path", { d: "M16 17H8" }],
]

const svgAttrs = (size: number, className?: string): Record<string, string> => ({
  width: String(size),
  height: String(size),
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "2",
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
  "aria-hidden": "true",
  ...(className ? { class: className } : {}),
})

/** A lucide icon as a ProseMirror output spec, for `renderHTML`. */
export function iconSpec(shapes: IconShape[], size: number, className?: string): DOMOutputSpec {
  return [
    `${SVG_NS} svg`,
    svgAttrs(size, className),
    ...shapes.map(([tag, attrs]): DOMOutputSpec => [`${SVG_NS} ${tag}`, attrs]),
  ]
}

/** A lucide icon as a DOM element, for plain (non-React) node views. */
export function iconElement(shapes: IconShape[], size: number, className?: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg")
  for (const [key, value] of Object.entries(svgAttrs(size, className))) {
    svg.setAttribute(key, value)
  }
  for (const [tag, attrs] of shapes) {
    const shape = document.createElementNS(SVG_NS, tag)
    for (const [key, value] of Object.entries(attrs)) shape.setAttribute(key, value)
    svg.append(shape)
  }
  return svg
}
