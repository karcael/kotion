"use client"

import { useEffect, useState } from "react"
import { Node, mergeAttributes, type Editor } from "@tiptap/core"
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps,
} from "@tiptap/react"
import { CircleCheck, CircleX, Info, TriangleAlert, type LucideIcon } from "lucide-react"
import { Menu, MenuItem } from "@/components/ui/menu"
import {
  ICON_CIRCLE_CHECK,
  ICON_CIRCLE_X,
  ICON_INFO,
  ICON_TRIANGLE_ALERT,
  iconSpec,
  type IconShape,
} from "./block-icons"

export type CalloutTone = "info" | "warning" | "success" | "danger"

interface CalloutToneInfo {
  tone: CalloutTone
  /** Name shown in the tone menu. */
  label: string
  icon: LucideIcon
  /** The same icon for serialised HTML. */
  shapes: IconShape[]
}

/** The four callout tones in menu order. */
export const CALLOUT_TONES: CalloutToneInfo[] = [
  { tone: "info", label: "Bilgi", icon: Info, shapes: ICON_INFO },
  { tone: "warning", label: "Dikkat", icon: TriangleAlert, shapes: ICON_TRIANGLE_ALERT },
  { tone: "success", label: "Tamamlandı", icon: CircleCheck, shapes: ICON_CIRCLE_CHECK },
  { tone: "danger", label: "Önemli", icon: CircleX, shapes: ICON_CIRCLE_X },
]

/** A stored tone, or "info" for anything unknown (old or foreign content). */
export function toCalloutTone(value: unknown): CalloutTone {
  return CALLOUT_TONES.some((t) => t.tone === value) ? (value as CalloutTone) : "info"
}

function toneInfo(tone: unknown): CalloutToneInfo {
  const known = toCalloutTone(tone)
  return CALLOUT_TONES.find((t) => t.tone === known) ?? CALLOUT_TONES[0]
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    callout: {
      /** Wraps the selected blocks in a callout. */
      setCallout: (attrs?: { tone?: CalloutTone }) => ReturnType
      /** Wraps the selected blocks in a callout, or unwraps them. */
      toggleCallout: (attrs?: { tone?: CalloutTone }) => ReturnType
      /** Lifts the selected blocks out of their callout. */
      unsetCallout: () => ReturnType
      /** Changes the tone of the callout around the selection. */
      setCalloutTone: (tone: CalloutTone) => ReturnType
    }
  }
}

/**
 * Follows whether the editor can be edited. Tiptap emits no event when
 * `setEditable` runs, but ProseMirror always updates the `contenteditable`
 * attribute of its root element, so that attribute is observed.
 */
function useEditable(editor: Editor): boolean {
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

function CalloutView({ node, editor, updateAttributes }: ReactNodeViewProps) {
  const current = toneInfo(node.attrs.tone)
  const editable = useEditable(editor)
  const Icon = current.icon

  const pickTone = (tone: CalloutTone) => {
    // The menu may outlive a switch to read-only; never change the page then.
    if (!editor.isEditable || tone === current.tone) return
    updateAttributes({ tone })
  }

  return (
    <NodeViewWrapper
      data-type="callout"
      data-tone={current.tone}
      className="callout"
    >
      <div className="callout-icon" contentEditable={false}>
        {editable ? (
          <Menu
            label="Kutu Türü"
            placement="bottom-start"
            className="min-w-44"
            trigger={(props) => (
              <button
                {...props}
                type="button"
                className="callout-icon-button"
                aria-label={`Kutu Türü: ${current.label}`}
                title="Kutu Türünü Değiştir"
              >
                <Icon aria-hidden="true" />
              </button>
            )}
          >
            {CALLOUT_TONES.map((t) => (
              <MenuItem
                key={t.tone}
                icon={t.icon}
                iconClassName={`callout-tone-icon callout-tone-${t.tone}`}
                detail={t.tone === current.tone ? "Seçili" : undefined}
                onSelect={() => pickTone(t.tone)}
              >
                {t.label}
              </MenuItem>
            ))}
          </Menu>
        ) : (
          <span className="callout-icon-static" role="img" aria-label={current.label}>
            <Icon aria-hidden="true" />
          </span>
        )}
      </div>
      <NodeViewContent className="callout-content" />
    </NodeViewWrapper>
  )
}

export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      tone: {
        default: "info",
        parseHTML: (element) => toCalloutTone(element.getAttribute("data-tone")),
        renderHTML: (attributes) => ({ "data-tone": toCalloutTone(attributes.tone) }),
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="callout"]',
        // Content lives in its own element next to the icon; foreign HTML
        // without it is read as a whole.
        contentElement: (node) => {
          const element = node as HTMLElement
          return element.querySelector<HTMLElement>(":scope > .callout-content") ?? element
        },
      },
    ]
  },

  renderHTML({ node, HTMLAttributes }) {
    const tone = toneInfo(node.attrs.tone)
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "callout",
        class: `callout callout-${tone.tone}`,
      }),
      ["span", { class: "callout-icon" }, iconSpec(tone.shapes, 18)],
      ["div", { class: "callout-content" }, 0],
    ]
  },

  addCommands() {
    return {
      setCallout:
        (attrs) =>
        ({ commands }) =>
          commands.wrapIn(this.name, { tone: toCalloutTone(attrs?.tone) }),
      toggleCallout:
        (attrs) =>
        ({ commands }) =>
          commands.toggleWrap(this.name, { tone: toCalloutTone(attrs?.tone) }),
      unsetCallout:
        () =>
        ({ commands }) =>
          commands.lift(this.name),
      setCalloutTone:
        (tone) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, { tone: toCalloutTone(tone) }),
    }
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutView)
  },
})
