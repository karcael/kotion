"use client"

import { GripVertical } from "lucide-react"
import type { Editor } from "@tiptap/react"
import { BlockMenu } from "./block-menu"
import { useBlockHandle } from "./use-block-handle"

interface DragHandleProps {
  editor: Editor
  /** The positioned element around the editor; the handle is drawn in it. */
  containerRef: React.RefObject<HTMLDivElement | null>
}

/**
 * Handle beside the block under the pointer (or the block with the cursor on
 * touch screens and for keyboard users). Drag it to move the block; click it
 * for the block menu. Not shown when the page cannot be edited.
 */
export function DragHandle({ editor, containerRef }: DragHandleProps) {
  const {
    handle,
    dropLine,
    dragging,
    menuOpen,
    handleRef,
    onHandlePointerDown,
    onMenuOpenChange,
    consumeClick,
    getTarget,
  } = useBlockHandle(editor, containerRef)

  if (!editor.isEditable || !handle) return null

  const visible = handle.mode === "hover" || dragging || menuOpen

  return (
    <>
      <BlockMenu
        editor={editor}
        getTarget={getTarget}
        onOpenChange={onMenuOpenChange}
        trigger={(props) => (
          <button
            type="button"
            ref={(el) => {
              props.ref.current = el
              handleRef.current = el
            }}
            aria-haspopup={props["aria-haspopup"]}
            aria-expanded={props["aria-expanded"]}
            aria-label="Bloğu Taşı ya da Menüyü Aç"
            title="Bloğu Taşı ya da Menüyü Aç"
            className="drag-handle"
            data-mode={handle.mode}
            data-visible={visible}
            style={{ top: handle.top, left: handle.left }}
            onPointerDown={onHandlePointerDown}
            // Keep the text selection where it is while pressing the handle.
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              if (consumeClick()) return
              props.onClick(e)
            }}
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      />

      {dropLine && (
        <div
          className="drop-indicator"
          aria-hidden="true"
          style={{
            position: "absolute",
            top: dropLine.top,
            left: dropLine.left,
            width: dropLine.width,
            zIndex: 10,
          }}
        />
      )}
    </>
  )
}
