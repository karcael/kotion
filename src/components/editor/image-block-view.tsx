"use client"

import { useEffect, useRef, useState } from "react"
import { NodeViewWrapper } from "@tiptap/react"
import type { NodeViewProps } from "@tiptap/react"
import { Selection } from "@tiptap/pm/state"
import { AlignCenter, AlignLeft, AlignRight, ImageOff } from "lucide-react"
import TextareaAutosize from "react-textarea-autosize"
import { Button, IconButton } from "@/components/ui/button"
import { Menu, MenuItem } from "@/components/ui/menu"
import { ImageUploadDialog } from "@/components/image-upload-dialog"
import { cn } from "@/lib/utils"
import { resizedImageWidth, type ImageAlign } from "@/lib/image-layout"

const ALIGN_BUTTONS = [
  { align: "left", label: "Sola Hizala", icon: AlignLeft },
  { align: "center", label: "Ortala", icon: AlignCenter },
  { align: "right", label: "Sağa Hizala", icon: AlignRight },
] as const

/** Size presets: the keyboard alternative to dragging a corner. */
const SIZES: { label: string; width: number | null }[] = [
  { label: "Küçük", width: 33 },
  { label: "Orta", width: 50 },
  { label: "Büyük", width: 75 },
  { label: "Tam Genişlik", width: 100 },
  { label: "Özgün Boyut", width: null },
]

const CORNERS = [
  { corner: "top-left", side: "left" },
  { corner: "top-right", side: "right" },
  { corner: "bottom-left", side: "left" },
  { corner: "bottom-right", side: "right" },
] as const

const toolbarButton = "h-7 px-2 font-normal"
const pressedClass = "bg-accent-soft text-accent hover:bg-accent-soft hover:text-accent"

export function ImageBlockView({
  node,
  updateAttributes,
  deleteNode,
  selected,
  editor,
  getPos,
}: NodeViewProps) {
  const attrs = node.attrs as {
    src: string | null
    alt: string | null
    title: string | null
    width: number | null
    align: ImageAlign
    caption: string | null
  }
  const editable = editor.isEditable
  const showControls = editable && selected

  const [draftWidth, setDraftWidth] = useState<number | null>(null)
  const [replacing, setReplacing] = useState(false)
  const [broken, setBroken] = useState(false)
  const figureRef = useRef<HTMLElement>(null)
  const captionRef = useRef<HTMLTextAreaElement>(null)
  const focusCaptionRef = useRef(false)
  const stopResizeRef = useRef<(() => void) | null>(null)

  // A new address deserves a new attempt.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the error when the address changes
  useEffect(() => setBroken(false), [attrs.src])

  // End a resize that is still running when the view goes away.
  useEffect(() => () => stopResizeRef.current?.(), [])

  // Focus the caption field right after "Alt Yazı" added it.
  useEffect(() => {
    if (attrs.caption !== null && focusCaptionRef.current) {
      focusCaptionRef.current = false
      captionRef.current?.focus()
    }
  }, [attrs.caption])

  const startResize = (side: "left" | "right") => (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const figure = figureRef.current
    // The node view's own element spans the column the image sits in.
    const column = figure?.parentElement
    if (!figure || !column) return

    const startX = e.clientX
    const startPx = figure.getBoundingClientRect().width
    const containerPx = column.getBoundingClientRect().width
    let latest: number | null = null

    const onMove = (ev: PointerEvent) => {
      latest = resizedImageWidth({
        startPx,
        containerPx,
        deltaX: ev.clientX - startX,
        side,
        align: attrs.align,
      })
      setDraftWidth(latest)
    }
    const stop = (commit: boolean) => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onCancel)
      document.body.style.userSelect = ""
      stopResizeRef.current = null
      if (commit && latest !== null) updateAttributes({ width: latest })
      setDraftWidth(null)
    }
    const onUp = () => stop(true)
    const onCancel = () => stop(false)

    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onCancel)
    document.body.style.userSelect = "none"
    stopResizeRef.current = () => stop(false)
  }

  const toggleCaption = () => {
    if (attrs.caption === null) {
      focusCaptionRef.current = true
      updateAttributes({ caption: "" })
    } else {
      updateAttributes({ caption: null })
    }
  }

  /** The node view's outer element (made draggable by ProseMirror). */
  const setBlockDraggable = (draggable: boolean) => {
    const dom = figureRef.current?.parentElement
    if (dom) dom.draggable = draggable
  }

  /** Leaves the caption and puts the cursor after the image. */
  const leaveCaption = () => {
    const pos = getPos()
    if (typeof pos !== "number") return
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        tr.setSelection(Selection.near(tr.doc.resolve(pos + node.nodeSize)))
        return true
      })
      .run()
  }

  const width = draftWidth ?? attrs.width
  const showCaption = attrs.caption !== null && (editable || attrs.caption !== "")

  return (
    <NodeViewWrapper
      as="figure"
      ref={figureRef}
      className="image-block"
      data-align={attrs.align}
      style={{ width: width ? `${width}%` : undefined }}
    >
      <div className={cn("image-block-frame", showControls && "is-selected")}>
        {broken ? (
          <div className="image-block-broken" role="img" aria-label={attrs.alt || "Görsel"}>
            <ImageOff className="h-5 w-5" aria-hidden="true" />
            <span>Görsel yüklenemedi.</span>
          </div>
        ) : (
          // Dragging the picture moves the block (see Tiptap's NodeView).
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={attrs.src ?? undefined}
            alt={attrs.alt ?? ""}
            title={attrs.title ?? undefined}
            draggable={false}
            data-drag-handle=""
            onError={() => setBroken(true)}
          />
        )}

        {showControls &&
          CORNERS.map(({ corner, side }) => (
            <span
              key={corner}
              aria-hidden="true"
              data-corner={corner}
              className="image-block-handle"
              onPointerDown={startResize(side)}
              // No text selection and no native drag of the block.
              onMouseDown={(e) => e.preventDefault()}
            />
          ))}

        {showControls && (
          <div
            role="toolbar"
            aria-label="Görsel"
            contentEditable={false}
            data-align={attrs.align}
            className="image-block-toolbar"
            // Clicks keep the editor's focus and the image selected.
            onMouseDown={(e) => e.preventDefault()}
          >
            {ALIGN_BUTTONS.map(({ align, label, icon }) => (
              <IconButton
                key={align}
                size="sm"
                icon={icon}
                label={label}
                aria-pressed={attrs.align === align}
                onClick={() => updateAttributes({ align })}
                className={attrs.align === align ? pressedClass : undefined}
              />
            ))}
            <span aria-hidden="true" className="image-block-toolbar-separator" />
            <Menu
              label="Görsel Boyutu"
              placement="bottom-start"
              trigger={(props) => (
                <Button {...props} variant="ghost" size="sm" className={toolbarButton}>
                  Boyut
                </Button>
              )}
            >
              {SIZES.map((size) => (
                <MenuItem
                  key={size.label}
                  detail={size.width ? `%${size.width}` : undefined}
                  onSelect={() => updateAttributes({ width: size.width })}
                >
                  {size.label}
                </MenuItem>
              ))}
            </Menu>
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={attrs.caption !== null}
              onClick={toggleCaption}
              className={cn(toolbarButton, attrs.caption !== null && pressedClass)}
            >
              Alt Yazı
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setReplacing(true)}
              className={toolbarButton}
            >
              Değiştir
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => deleteNode()}
              className={cn(toolbarButton, "text-danger hover:bg-danger/10")}
            >
              Sil
            </Button>
          </div>
        )}
      </div>

      {showCaption && (
        <figcaption className="image-block-caption">
          {editable ? (
            <TextareaAutosize
              ref={captionRef}
              rows={1}
              value={attrs.caption ?? ""}
              placeholder="Alt yazı ekle"
              aria-label="Alt Yazı"
              spellCheck
              onChange={(e) =>
                // A caption is one paragraph; line breaks become spaces.
                updateAttributes({ caption: e.target.value.replace(/\n/g, " ") })
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Escape") {
                  e.preventDefault()
                  leaveCaption()
                }
              }}
              // The block is draggable; while the caption is edited, pressing
              // and moving selects its text instead of dragging the block.
              onFocus={() => setBlockDraggable(false)}
              onBlur={() => {
                setBlockDraggable(true)
                if (!attrs.caption?.trim()) updateAttributes({ caption: null })
              }}
            />
          ) : (
            attrs.caption
          )}
        </figcaption>
      )}

      {replacing && (
        <ImageUploadDialog
          title="Görseli Değiştir"
          onSelect={(url) => {
            setReplacing(false)
            updateAttributes({ src: url })
          }}
          onClose={() => setReplacing(false)}
        />
      )}
    </NodeViewWrapper>
  )
}
