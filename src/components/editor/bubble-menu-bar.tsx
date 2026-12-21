"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useEditorState, type Editor } from "@tiptap/react"
import { TextSelection } from "@tiptap/pm/state"
import { Check, ChevronDown, Code, Link } from "lucide-react"
import { cn } from "@/lib/utils"
import { Popover } from "@/components/ui/popover"
import { ColorMenu } from "./menus/color-menu"
import { LinkForm } from "./menus/link-popover"
import {
  BLOCK_TYPES,
  currentBlockType,
  type BlockType,
  type BlockTypeId,
} from "./menus/block-types"
import {
  DEFAULT_HIGHLIGHT_KEY,
  HIGHLIGHT_COLORS,
  TEXT_COLORS,
  findColor,
  paletteKey,
} from "./menus/text-colors"
import {
  floatPanel,
  isCoarsePointer,
  scrollParent,
  selectionReference,
} from "./menus/floating"

interface BubbleMenuBarProps {
  editor: Editor
  /** False in read-only mode; the bar never shows then. */
  editable?: boolean
}

type OpenPanel = "color" | "block" | null

/** Everything the bar shows, read from the editor on each transaction. */
function readBarState(editor: Editor) {
  const { selection, doc } = editor.state
  const { from, to, empty, $from, $to } = selection
  const textSelection =
    selection instanceof TextSelection && !empty && doc.textBetween(from, to, " ").length > 0
  const textStyleColor: unknown = editor.getAttributes("textStyle").color
  const highlightColor: unknown = editor.getAttributes("highlight").color
  const linkHref: unknown = editor.getAttributes("link").href

  // No positions here: the bar re-renders only when what it shows changes,
  // and its placement follows the transactions directly.
  return {
    editable: editor.isEditable,
    focused: editor.isFocused,
    textSelection,
    inCode: Boolean($from.parent.type.spec.code || $to.parent.type.spec.code),
    bold: editor.isActive("bold"),
    italic: editor.isActive("italic"),
    underline: editor.isActive("underline"),
    strike: editor.isActive("strike"),
    code: editor.isActive("code"),
    link: editor.isActive("link"),
    linkHref: typeof linkHref === "string" ? linkHref : "",
    // Palette key; "custom" for a colour that came with pasted content.
    textColor: textStyleColor ? (paletteKey(TEXT_COLORS, textStyleColor) ?? "custom") : null,
    highlight: editor.isActive("highlight")
      ? highlightColor
        ? (paletteKey(HIGHLIGHT_COLORS, highlightColor) ?? "custom")
        : DEFAULT_HIGHLIGHT_KEY
      : null,
    blockType: currentBlockType(editor),
  }
}

function keepSelection(e: React.MouseEvent) {
  // The editor keeps the focus and the selection the button acts on.
  e.preventDefault()
}

const TOOL =
  "inline-flex h-8 min-w-8 shrink-0 items-center justify-center gap-0.5 rounded-md px-1.5 text-sm text-foreground transition-colors hover:bg-foreground/[0.06] pointer-coarse:h-11 pointer-coarse:min-w-11"
const TOOL_ON = "bg-foreground/10 hover:bg-foreground/10"

function Separator() {
  return <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-border" />
}

/**
 * Format bar over a text selection: marks, colour, link and block type. It
 * follows the selection while the page scrolls, flips below it when there is
 * no room above (below by default on touch screens, where the system menu
 * sits above) and never covers the selected text.
 */
export function BubbleMenuBar({ editor, editable = true }: BubbleMenuBarProps) {
  const bar = useEditorState({ editor, selector: ({ editor }) => readBarState(editor) })
  const [mode, setMode] = useState<"tools" | "link">("tools")
  const [panel, setPanel] = useState<OpenPanel>(null)
  const [selecting, setSelecting] = useState(false)
  const layerRef = useRef<HTMLDivElement>(null)
  const colorRef = useRef<HTMLButtonElement>(null)
  const blockRef = useRef<HTMLButtonElement>(null)

  const available = editable && bar.editable && bar.textSelection && !bar.inCode
  const visible = available && !selecting && (bar.focused || mode === "link" || panel !== null)

  // Back to the plain bar whenever it goes away.
  useEffect(() => {
    if (!available) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the bar when it goes away
      setMode("tools")
      setPanel(null)
    }
  }, [available])

  // Wait until a mouse selection is finished before showing the bar.
  useEffect(() => {
    const dom = editor.view.dom
    const down = (e: PointerEvent) => {
      if (e.button === 0) setSelecting(true)
    }
    const up = () => setSelecting(false)
    dom.addEventListener("pointerdown", down)
    document.addEventListener("pointerup", up)
    document.addEventListener("pointercancel", up)
    return () => {
      dom.removeEventListener("pointerdown", down)
      document.removeEventListener("pointerup", up)
      document.removeEventListener("pointercancel", up)
    }
  }, [editor])

  // Escape closes an open panel; Mod+K opens the link field.
  useEffect(() => {
    if (!visible) return
    const dom = editor.view.dom
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && panel) {
        e.preventDefault()
        setPanel(null)
        return
      }
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPanel(null)
        setMode("link")
      }
    }
    dom.addEventListener("keydown", onKeyDown, true)
    return () => dom.removeEventListener("keydown", onKeyDown, true)
  }, [editor, visible, panel])

  // A click outside the link field closes it; the click goes on as usual.
  useEffect(() => {
    if (mode !== "link") return
    const onPointerDown = (e: PointerEvent) => {
      if (!layerRef.current?.contains(e.target as Node)) setMode("tools")
    }
    document.addEventListener("pointerdown", onPointerDown, true)
    return () => document.removeEventListener("pointerdown", onPointerDown, true)
  }, [mode])

  // Placement: measured, follows scrolling and every editor change.
  useLayoutEffect(() => {
    const layer = layerRef.current
    if (!visible || !layer) return
    const below = isCoarsePointer()
    const floating = floatPanel(selectionReference(editor), layer, {
      placement: below ? "bottom" : "top",
      fallbackPlacements: [below ? "top" : "bottom"],
      gap: 8,
      boundary: scrollParent(editor.view.dom),
      hideWhenDetached: true,
    })
    editor.on("transaction", floating.update)
    return () => {
      editor.off("transaction", floating.update)
      floating.stop()
    }
    // The layer stays mounted when the link field replaces the buttons; its
    // size change is picked up by the observer.
  }, [editor, visible])

  if (!visible || typeof document === "undefined") return null

  // Focus goes back to the editor at once (the focus command waits a frame),
  // so the bar does not blink while the field closes.
  const closeLink = (change?: () => void) => {
    editor.view.focus()
    change?.()
    setMode("tools")
  }

  return createPortal(
    <div ref={layerRef} className="format-bar-layer z-[60]">
      <div className="animate-scale-in rounded-[10px] border border-border bg-popover text-popover-foreground shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
        {mode === "link" ? (
          <LinkForm
            initialHref={bar.linkHref}
            editing={bar.link}
            onApply={(href) =>
              closeLink(() => editor.chain().focus().extendMarkRange("link").setLink({ href }).run())
            }
            onRemove={() =>
              closeLink(() => editor.chain().focus().extendMarkRange("link").unsetLink().run())
            }
            onCancel={() => closeLink()}
          />
        ) : (
          <Tools
            editor={editor}
            bar={bar}
            panel={panel}
            colorRef={colorRef}
            blockRef={blockRef}
            onTogglePanel={(next) => setPanel((current) => (current === next ? null : next))}
            onLink={() => {
              setPanel(null)
              setMode("link")
            }}
          />
        )}
      </div>

      {panel === "color" && mode === "tools" && (
        <Popover
          anchor={colorRef}
          onClose={() => setPanel(null)}
          placement="bottom-start"
          label="Metin ve Vurgu Rengi"
          role="dialog"
          className="rounded-[10px]"
        >
          <div onMouseDown={keepSelection}>
            <ColorMenu
              textColor={bar.textColor}
              highlight={bar.highlight}
              onTextColor={(key) => {
                if (key) editor.chain().focus().setColor(key).run()
                else editor.chain().focus().unsetColor().run()
                setPanel(null)
              }}
              onHighlight={(key) => {
                if (key) editor.chain().focus().setHighlight({ color: key }).run()
                else editor.chain().focus().unsetHighlight().run()
                setPanel(null)
              }}
            />
          </div>
        </Popover>
      )}

      {panel === "block" && mode === "tools" && (
        <Popover
          anchor={blockRef}
          onClose={() => setPanel(null)}
          placement="bottom-start"
          label="Blok Türü"
          role="menu"
          className="min-w-52"
        >
          <BlockTypeList
            current={bar.blockType}
            onPick={(type) => {
              if (type.id !== bar.blockType) type.apply(editor)
              setPanel(null)
            }}
          />
        </Popover>
      )}
    </div>,
    document.body
  )
}

type BarState = ReturnType<typeof readBarState>

interface ToolsProps {
  editor: Editor
  bar: BarState
  panel: OpenPanel
  colorRef: React.RefObject<HTMLButtonElement | null>
  blockRef: React.RefObject<HTMLButtonElement | null>
  onTogglePanel: (panel: Exclude<OpenPanel, null>) => void
  onLink: () => void
}

/** The row of buttons, in the order of the approved design. */
function Tools({ editor, bar, panel, colorRef, blockRef, onTogglePanel, onLink }: ToolsProps) {
  const chain = () => editor.chain().focus()
  const marks = [
    { label: "Kalın", active: bar.bold, run: () => chain().toggleBold().run(), glyph: <span className="font-bold">B</span> },
    { label: "İtalik", active: bar.italic, run: () => chain().toggleItalic().run(), glyph: <span className="italic">I</span> },
    { label: "Altı Çizili", active: bar.underline, run: () => chain().toggleUnderline().run(), glyph: <span className="underline underline-offset-2">U</span> },
    { label: "Üstü Çizili", active: bar.strike, run: () => chain().toggleStrike().run(), glyph: <span className="line-through">S</span> },
    { label: "Kod", active: bar.code, run: () => chain().toggleCode().run(), glyph: <Code className="h-4 w-4" aria-hidden="true" /> },
  ]
  const textColor = findColor(TEXT_COLORS, bar.textColor)
  const highlight = findColor(HIGHLIGHT_COLORS, bar.highlight)
  const blockType = BLOCK_TYPES.find((t) => t.id === bar.blockType) ?? BLOCK_TYPES[0]

  return (
    <div
      role="toolbar"
      aria-label="Biçim"
      className="flex max-w-[calc(100vw-16px)] items-center gap-0.5 overflow-x-auto p-1"
    >
      {marks.map((mark) => (
        <button
          key={mark.label}
          type="button"
          aria-label={mark.label}
          title={mark.label}
          aria-pressed={mark.active}
          onMouseDown={keepSelection}
          onClick={mark.run}
          className={cn(TOOL, mark.active && TOOL_ON)}
        >
          {mark.glyph}
        </button>
      ))}
      <Separator />
      <button
        ref={colorRef}
        type="button"
        aria-label="Metin ve Vurgu Rengi"
        title="Metin ve Vurgu Rengi"
        aria-haspopup="dialog"
        aria-expanded={panel === "color"}
        onMouseDown={keepSelection}
        onClick={() => onTogglePanel("color")}
        className={cn(TOOL, panel === "color" && TOOL_ON)}
      >
        <span
          className={cn(
            "color-indicator rounded-sm px-0.5 font-bold leading-[1.1]",
            textColor && "color-indicator-text",
            highlight && "color-indicator-fill"
          )}
          style={
            {
              "--text-light": textColor?.light,
              "--text-dark": textColor?.dark,
              "--fill-light": highlight?.light,
              "--fill-dark": highlight?.dark,
            } as React.CSSProperties
          }
        >
          A
        </span>
        <ChevronDown className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Bağlantı"
        title="Bağlantı"
        aria-pressed={bar.link}
        onMouseDown={keepSelection}
        onClick={onLink}
        className={cn(TOOL, bar.link && TOOL_ON)}
      >
        <Link className="h-4 w-4" aria-hidden="true" />
      </button>
      <Separator />
      <button
        ref={blockRef}
        type="button"
        aria-label={`Blok Türü: ${blockType.label}`}
        title="Blok Türü"
        aria-haspopup="menu"
        aria-expanded={panel === "block"}
        onMouseDown={keepSelection}
        onClick={() => onTogglePanel("block")}
        className={cn(TOOL, "gap-1 px-2", panel === "block" && TOOL_ON)}
      >
        <span className="whitespace-nowrap">{blockType.label}</span>
        <ChevronDown className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
      </button>
    </div>
  )
}

function BlockTypeList({
  current,
  onPick,
}: {
  current: BlockTypeId
  onPick: (type: BlockType) => void
}) {
  return (
    <div onMouseDown={keepSelection} className="flex flex-col gap-px p-1">
      {BLOCK_TYPES.map((type) => {
        const Icon = type.icon
        const checked = type.id === current
        return (
          <button
            key={type.id}
            type="button"
            role="menuitemradio"
            aria-checked={checked}
            tabIndex={-1}
            onClick={() => onPick(type)}
            className="flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors hover:bg-foreground/[0.06] pointer-coarse:min-h-11"
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{type.label}</span>
            {checked && <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}
