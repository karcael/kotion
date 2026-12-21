import {
  autoUpdate,
  computePosition,
  flip,
  hide,
  offset,
  shift,
  size,
  type Middleware,
  type Placement,
  type ReferenceElement,
  type VirtualElement,
} from "@floating-ui/dom"
import { posToDOMRect, type Editor } from "@tiptap/core"

export interface FloatingOptions {
  placement: Placement
  /** Sides tried, in order, when the preferred one has no room. */
  fallbackPlacements?: Placement[]
  /** Distance from the reference in pixels. */
  gap?: number
  /** Keeps the panel inside this element instead of the viewport. */
  boundary?: Element
  /** Receives the room left on the chosen side, to limit the panel height. */
  fitHeight?: (availableHeight: number) => void
  /** Hides the panel while its reference is scrolled out of view. */
  hideWhenDetached?: boolean
}

export interface FloatingHandle {
  /** Places the panel again, for changes the observers cannot see. */
  update: () => void
  stop: () => void
}

const EDGE = 8

/**
 * Keeps a fixed-position panel next to its reference: it measures the panel's
 * real size, flips to the other side when there is no room, stays inside the
 * viewport (or the boundary) and follows every scrolling ancestor, resize and
 * layout shift. The panel is transparent until it has been placed once.
 */
export function floatPanel(
  reference: ReferenceElement,
  panel: HTMLElement,
  options: FloatingOptions
): FloatingHandle {
  let stopped = false
  const area = options.boundary ? { boundary: options.boundary } : {}

  // Transparent rather than hidden while not placed (or while the reference
  // is out of view): a hidden element drops the focus of a field inside it.
  const show = (shown: boolean) => {
    panel.style.opacity = shown ? "1" : "0"
    panel.style.pointerEvents = shown ? "" : "none"
  }

  panel.style.position = "fixed"
  panel.style.left = "0px"
  panel.style.top = "0px"
  show(false)

  const middleware: Middleware[] = [
    offset(options.gap ?? 6),
    flip({ padding: EDGE, fallbackPlacements: options.fallbackPlacements, ...area }),
    shift({ padding: EDGE, ...area }),
  ]
  if (options.fitHeight) {
    const fitHeight = options.fitHeight
    middleware.push(
      size({
        padding: EDGE,
        ...area,
        apply: ({ availableHeight }) => fitHeight(Math.floor(availableHeight)),
      })
    )
  }
  if (options.hideWhenDetached) {
    middleware.push(hide({ strategy: "referenceHidden" }))
  }

  const update = () => {
    if (stopped) return
    computePosition(reference, panel, {
      strategy: "fixed",
      placement: options.placement,
      middleware,
    })
      .then(({ x, y, middlewareData }) => {
        if (stopped) return
        panel.style.left = `${Math.round(x)}px`
        panel.style.top = `${Math.round(y)}px`
        show(!middlewareData.hide?.referenceHidden)
      })
      .catch(() => {
        // The reference left the document while measuring; the next update
        // (or the owner's cleanup) settles it.
      })
  }

  const cleanup = autoUpdate(reference, panel, update)

  return {
    update,
    stop: () => {
      stopped = true
      cleanup()
    },
  }
}

/** A reference that follows the editor's current selection. */
export function selectionReference(editor: Editor): VirtualElement {
  let last = new DOMRect()
  return {
    getBoundingClientRect: () => {
      try {
        const { from, to } = editor.state.selection
        last = posToDOMRect(editor.view, from, to)
      } catch {
        // Positions can be briefly invalid while the document changes; keep
        // the last known rectangle until the next update.
      }
      return last
    },
    contextElement: editor.view.dom,
  }
}

/** The nearest ancestor that scrolls vertically, such as the page area. */
export function scrollParent(element: Element): Element | undefined {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    if (overflowY === "auto" || overflowY === "scroll") return node
  }
  return undefined
}

/** True on touch screens, where the system menu sits above a selection. */
export function isCoarsePointer(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches
}
