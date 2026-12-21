"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { Editor } from "@tiptap/react"
import type { Node as PMNode } from "@tiptap/pm/model"
import { NodeSelection, type Transaction } from "@tiptap/pm/state"
import type { EditorView } from "@tiptap/pm/view"
import { moveBlockTo, type BlockTarget } from "./block-actions"

const HANDLE_SIZE = 24
const HANDLE_GAP = 4
const DRAG_THRESHOLD = 5
/** How far above or below a block the pointer may be and still count. */
const HOVER_SLACK = 8

/**
 * "hover": the pointer is over the block. "selection": the block holds the
 * cursor; the handle is then shown on touch screens and to keyboard users.
 */
export type HandleMode = "hover" | "selection"

export interface HandleState {
  target: BlockTarget
  mode: HandleMode
  /** Position inside the editor container, in pixels. */
  top: number
  left: number
}

export interface DropLine {
  top: number
  left: number
  width: number
}

const LIST_WRAPPERS = new Set([
  "bulletList",
  "orderedList",
  "taskList",
  "listItem",
  "taskItem",
  "blockquote",
])

/** Left and right edge of the text column, in viewport pixels. */
function contentBox(view: EditorView) {
  const rect = view.dom.getBoundingClientRect()
  const style = getComputedStyle(view.dom)
  return {
    left: rect.left + parseFloat(style.paddingLeft),
    right: rect.right - parseFloat(style.paddingRight),
  }
}

/** The top-level block that contains `pos` (or starts at it). */
function topLevelBlockAt(doc: PMNode, pos: number): BlockTarget | null {
  const $pos = doc.resolve(pos)
  const start = $pos.depth > 0 ? $pos.before(1) : pos
  const node = doc.nodeAt(start)
  return node ? { pos: start, node } : null
}

function blockDom(view: EditorView, pos: number): HTMLElement | null {
  const dom = view.nodeDOM(pos)
  return dom instanceof HTMLElement ? dom : null
}

/** The top-level block under the pointer, found through the editor's positions. */
function blockAtCoords(view: EditorView, x: number, y: number): BlockTarget | null {
  const box = contentBox(view)
  // The pointer may be in the margin beside the text; look at the text column.
  const left = Math.min(Math.max(x, box.left + 1), box.right - 1)
  const found = view.posAtCoords({ left, top: y })
  if (!found) return null
  const block = topLevelBlockAt(view.state.doc, found.inside >= 0 ? found.inside : found.pos)
  if (!block) return null
  const rect = blockDom(view, block.pos)?.getBoundingClientRect()
  if (!rect || y < rect.top - HOVER_SLACK || y > rect.bottom + HOVER_SLACK) return null
  return block
}

/** Vertical centre of the block's first line of text, when it starts with text. */
function firstLineCenter(view: EditorView, { pos, node }: BlockTarget): number | null {
  let inner = node
  let at = pos
  while (!inner.isTextblock) {
    if (!LIST_WRAPPERS.has(inner.type.name) || !inner.firstChild) return null
    inner = inner.firstChild
    at += 1
  }
  if (inner.type.spec.code) return null
  const coords = view.coordsAtPos(at + 1)
  return (coords.top + coords.bottom) / 2
}

function handleCoords(
  view: EditorView,
  container: HTMLElement,
  target: BlockTarget
): { top: number; left: number } | null {
  const rect = blockDom(view, target.pos)?.getBoundingClientRect()
  if (!rect) return null
  const containerRect = container.getBoundingClientRect()
  const center =
    firstLineCenter(view, target) ?? rect.top + Math.min(rect.height, HANDLE_SIZE) / 2
  // Beside the text column, but never off the screen (narrow phones).
  const left = Math.max(contentBox(view).left - HANDLE_SIZE - HANDLE_GAP, 2)
  return { top: center - HANDLE_SIZE / 2 - containerRect.top, left: left - containerRect.left }
}

/** Where a dragged block would land: before block `index`, drawn at `y`. */
function dropTargetAt(view: EditorView, y: number): { index: number; y: number } | null {
  const { doc } = view.state
  let offset = 0
  let previousBottom: number | null = null
  for (let index = 0; index < doc.childCount; index++) {
    const rect = blockDom(view, offset)?.getBoundingClientRect()
    offset += doc.child(index).nodeSize
    if (!rect) continue
    if (y < rect.top + rect.height / 2) {
      return { index, y: previousBottom === null ? rect.top : (previousBottom + rect.top) / 2 }
    }
    previousBottom = rect.bottom
  }
  return previousBottom === null ? null : { index: doc.childCount, y: previousBottom }
}

/**
 * Controller of the block handle: which block it belongs to, where it is
 * drawn, and dragging it. The block is always taken from the editor's
 * positions and mapped through every change, so the handle and its menu
 * act on the block they were shown for.
 */
export function useBlockHandle(
  editor: Editor,
  containerRef: React.RefObject<HTMLDivElement | null>
) {
  const [handle, setHandle] = useState<HandleState | null>(null)
  const [dropLine, setDropLine] = useState<DropLine | null>(null)
  const [dragging, setDragging] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const handleRef = useRef<HTMLButtonElement | null>(null)
  const stateRef = useRef<HandleState | null>(null)
  // While the menu is open or a block is dragged, the handle stays put.
  const frozenRef = useRef(false)
  const menuOpenRef = useRef(false)
  const suppressClickRef = useRef(false)
  const endDragRef = useRef<(() => void) | null>(null)

  const show = useCallback(
    (target: BlockTarget | null, mode: HandleMode) => {
      const container = containerRef.current
      const coords =
        target && container && !editor.isDestroyed
          ? handleCoords(editor.view, container, target)
          : null
      const next = target && coords ? { target, mode, ...coords } : null
      const prev = stateRef.current
      if (
        prev === next ||
        (prev &&
          next &&
          prev.target.pos === next.target.pos &&
          prev.target.node === next.target.node &&
          prev.mode === next.mode &&
          Math.abs(prev.top - next.top) < 0.5 &&
          Math.abs(prev.left - next.left) < 0.5)
      ) {
        return
      }
      stateRef.current = next
      setHandle(next)
      // The block went away (deleted here or elsewhere): without a handle
      // the menu is gone too, so the handle must not stay frozen.
      if (!next && menuOpenRef.current) {
        menuOpenRef.current = false
        frozenRef.current = false
        setMenuOpen(false)
      }
    },
    [editor, containerRef]
  )

  /** The top-level block holding the selection. */
  const selectionBlock = useCallback((): BlockTarget | null => {
    const { selection, doc } = editor.state
    if (selection instanceof NodeSelection && selection.$from.depth === 0) {
      return { pos: selection.from, node: selection.node }
    }
    return selection.$head.depth > 0 ? topLevelBlockAt(doc, selection.$head.pos) : null
  }, [editor])

  const followSelection = useCallback(() => {
    const keep = editor.isFocused || handleRef.current === document.activeElement
    show(keep ? selectionBlock() : null, "selection")
  }, [editor, show, selectionBlock])

  // Pointer over the editor.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let frame = 0

    const onMove = (e: MouseEvent) => {
      if (frozenRef.current || !editor.isEditable) return
      if (handleRef.current?.contains(e.target as Node)) return
      const { clientX, clientY } = e
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (frozenRef.current || editor.isDestroyed) return
        const block = blockAtCoords(editor.view, clientX, clientY)
        if (block) show(block, "hover")
        else followSelection()
      })
    }
    const onLeave = () => {
      if (frozenRef.current) return
      cancelAnimationFrame(frame)
      followSelection()
    }

    container.addEventListener("mousemove", onMove)
    container.addEventListener("mouseleave", onLeave)
    return () => {
      cancelAnimationFrame(frame)
      container.removeEventListener("mousemove", onMove)
      container.removeEventListener("mouseleave", onLeave)
    }
  }, [editor, containerRef, show, followSelection])

  // Document and selection changes.
  useEffect(() => {
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      const current = stateRef.current
      if (!current || !transaction.docChanged) return
      const mapped = transaction.mapping.mapResult(current.target.pos, 1)
      const { doc } = editor.state
      const node =
        !mapped.deleted && doc.resolve(mapped.pos).depth === 0 ? doc.nodeAt(mapped.pos) : null
      show(node ? { pos: mapped.pos, node } : null, current.mode)
    }
    // Measured once per frame, not on every keystroke.
    let frame = 0
    const onSelection = () => {
      if (frozenRef.current || stateRef.current?.mode === "hover") return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (frozenRef.current || editor.isDestroyed || stateRef.current?.mode === "hover") return
        followSelection()
      })
    }
    const onBlur = ({ event }: { event: FocusEvent }) => {
      if (frozenRef.current || stateRef.current?.mode !== "selection") return
      // Shift+Tab from the text moves to the handle: keep it then.
      if (event.relatedTarget === handleRef.current) return
      cancelAnimationFrame(frame)
      show(null, "selection")
    }

    editor.on("transaction", onTransaction)
    editor.on("selectionUpdate", onSelection)
    editor.on("focus", onSelection)
    editor.on("blur", onBlur)
    return () => {
      cancelAnimationFrame(frame)
      editor.off("transaction", onTransaction)
      editor.off("selectionUpdate", onSelection)
      editor.off("focus", onSelection)
      editor.off("blur", onBlur)
    }
  }, [editor, show, followSelection])

  // A drag still running when the editor goes away is ended.
  useEffect(() => () => endDragRef.current?.(), [])

  const onMenuOpenChange = useCallback((open: boolean) => {
    menuOpenRef.current = open
    frozenRef.current = open
    setMenuOpen(open)
  }, [])

  /** Starts a possible drag; a press without movement stays a click. */
  const onHandlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 || !editor.isEditable || frozenRef.current || !stateRef.current) return
      const startX = e.clientX
      const startY = e.clientY
      let moved = false
      let sourceDom: HTMLElement | null = null

      const onMove = (ev: PointerEvent) => {
        if (!moved) {
          if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) < DRAG_THRESHOLD) {
            return
          }
          moved = true
          frozenRef.current = true
          setDragging(true)
          const target = stateRef.current?.target
          sourceDom = target ? blockDom(editor.view, target.pos) : null
          sourceDom?.classList.add("dragging-block")
          document.body.style.cursor = "grabbing"
          document.body.style.userSelect = "none"
        }
        const container = containerRef.current
        const drop = dropTargetAt(editor.view, ev.clientY)
        if (!container || !drop) return
        const box = contentBox(editor.view)
        const containerRect = container.getBoundingClientRect()
        setDropLine({
          top: drop.y - containerRect.top - 1.5,
          left: box.left - containerRect.left,
          width: box.right - box.left,
        })
      }

      const finish = (ev: PointerEvent | null) => {
        window.removeEventListener("pointermove", onMove)
        window.removeEventListener("pointerup", onUp)
        window.removeEventListener("pointercancel", onCancel)
        endDragRef.current = null
        if (!moved) return

        sourceDom?.classList.remove("dragging-block")
        document.body.style.cursor = ""
        document.body.style.userSelect = ""
        frozenRef.current = false
        setDragging(false)
        setDropLine(null)
        // The click that follows the release must not open the menu.
        suppressClickRef.current = true
        setTimeout(() => {
          suppressClickRef.current = false
        }, 0)

        const target = stateRef.current?.target
        if (!ev || !target || editor.isDestroyed) return
        const drop = dropTargetAt(editor.view, ev.clientY)
        if (drop) moveBlockTo(editor, target, drop.index)
      }
      const onUp = (ev: PointerEvent) => finish(ev)
      const onCancel = () => finish(null)

      window.addEventListener("pointermove", onMove)
      window.addEventListener("pointerup", onUp)
      window.addEventListener("pointercancel", onCancel)
      endDragRef.current = () => finish(null)
    },
    [editor, containerRef]
  )

  /** True when a click on the handle only ended a drag. */
  const consumeClick = useCallback(() => suppressClickRef.current, [])

  /** The block the handle currently belongs to, mapped through all changes. */
  const getTarget = useCallback(() => stateRef.current?.target ?? null, [])

  return {
    handle,
    dropLine,
    dragging,
    menuOpen,
    handleRef,
    onHandlePointerDown,
    onMenuOpenChange,
    consumeClick,
    getTarget,
  }
}
