"use client"

import { useEffect, useState } from "react"
import type { Editor } from "@tiptap/core"

/**
 * Follows whether the editor can be edited, for node views that show
 * editing controls. Tiptap emits no event when `setEditable` runs, but
 * ProseMirror always updates the `contenteditable` attribute of its root
 * element, so that attribute is observed.
 */
export function useEditable(editor: Editor): boolean {
  const [editable, setEditable] = useState(editor.isEditable)

  useEffect(() => {
    if (editor.isDestroyed) return
    const dom = editor.view.dom
    const sync = () => setEditable(editor.isEditable)
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(dom, { attributes: true, attributeFilter: ["contenteditable"] })
    return () => observer.disconnect()
  }, [editor])

  return editable
}
