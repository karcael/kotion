"use client"

import { useEffect, useId, useRef, useState } from "react"
import type { Editor, Range } from "@tiptap/core"
import type { Transaction } from "@tiptap/pm/state"
import { ReactRenderer } from "@tiptap/react"
import { Bookmark, Link as LinkIcon, MonitorPlay, type LucideIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/input"
import { Popover } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { parseEmbedInput } from "@/lib/embed-providers"
import { toHttpUrl } from "@/lib/link-preview/address-rules"
import { insertEmbed } from "../extensions/embed"
import { insertLinkCard } from "../extensions/link-card"
import { normalizeLinkUrl, type LinkUrlResult } from "./link-url"

export type UrlPromptMode = "card" | "embed"

const NOT_EMBEDDABLE =
  "Bu adres gömülemiyor. YouTube, Vimeo, Google Haritalar ve OpenStreetMap desteklenir."
const INSERT_FAILED = "Blok buraya eklenemedi."

const ADDRESS_ERRORS: Record<Extract<LinkUrlResult, { ok: false }>["error"], string> = {
  empty: "Bir bağlantı adresi yaz.",
  invalid: "Bu adres geçerli görünmüyor.",
  protocol: "Yalnızca http ve https adresleri kullanılabilir.",
}

const TEXT = {
  card: {
    label: "Bağlantı Adresi",
    hint: "Sayfanın başlığı, açıklaması ve görseli kartta gösterilir.",
    placeholder: "https://ornek.com",
    submit: "Kart Ekle",
    dialog: "Bağlantı Kartı",
  },
  embed: {
    label: "Video veya Harita Adresi",
    hint: "Adresi ya da sağlayıcının verdiği gömme kodunu yapıştır.",
    placeholder: "https://www.youtube.com/watch?v=",
    submit: "Göm",
    dialog: "Video veya Harita",
  },
} as const

/** The typed text as an http or https address for a card, or why not. */
function cardAddress(value: string): { href: string } | { error: string } {
  const result = normalizeLinkUrl(value)
  if (!result.ok) return { error: ADDRESS_ERRORS[result.error] }
  const href = toHttpUrl(result.href)
  return href ? { href } : { error: ADDRESS_ERRORS.protocol }
}

/** The block element holding the position, for placing the form under it. */
function blockAt(editor: Editor, pos: number): HTMLElement {
  try {
    const { node } = editor.view.domAtPos(pos)
    const element = node instanceof HTMLElement ? node : node.parentElement
    return (
      element?.closest<HTMLElement>("p, h1, h2, h3, h4, h5, h6, li, td, th") ?? editor.view.dom
    )
  } catch {
    // The position can point outside the rendered document for a moment.
    return editor.view.dom
  }
}

interface UrlPromptProps {
  editor: Editor
  mode: UrlPromptMode
  /** Current insert position (follows edits made while the form is open). */
  position: () => number
  onClose: () => void
}

/**
 * The small address form of the "Bağlantı Kartı" and "Video veya Harita"
 * entries. It opens under the block where the slash was typed; the block is
 * inserted there.
 */
function UrlPrompt({ editor, mode, position, onClose }: UrlPromptProps) {
  const id = useId()
  const text = TEXT[mode]
  const anchor = useRef<HTMLElement | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [ready, setReady] = useState(false)
  const [value, setValue] = useState("")
  const [error, setError] = useState<string | null>(null)
  // For an address that cannot be embedded: offer a card instead.
  const [cardOffer, setCardOffer] = useState<string | null>(null)

  useEffect(() => {
    anchor.current = blockAt(editor, position())
    // eslint-disable-next-line react-hooks/set-state-in-effect -- shows the form once its anchor is known
    setReady(true)
  }, [editor, position])

  useEffect(() => {
    if (ready) inputRef.current?.focus()
  }, [ready])

  const cancel = () => {
    onClose()
    editor.commands.focus()
  }

  const at = (): Range => {
    const pos = Math.min(position(), editor.state.doc.content.size)
    return { from: pos, to: pos }
  }

  const finish = (inserted: boolean) => {
    onClose()
    if (!inserted) {
      toast.error(INSERT_FAILED)
      editor.commands.focus()
    }
  }

  const submit = () => {
    if (mode === "card") {
      const address = cardAddress(value)
      if ("error" in address) {
        setError(address.error)
        inputRef.current?.focus()
        return
      }
      finish(insertLinkCard(editor, address.href, at()))
      return
    }

    if (!value.trim()) {
      setError("Bir video veya harita adresi yaz.")
      inputRef.current?.focus()
      return
    }
    if (!parseEmbedInput(value)) {
      const address = cardAddress(value)
      setError(NOT_EMBEDDABLE)
      setCardOffer("href" in address ? address.href : null)
      inputRef.current?.focus()
      return
    }
    finish(insertEmbed(editor, value, at()))
  }

  if (!ready) return null

  return (
    <Popover
      anchor={anchor}
      onClose={cancel}
      placement="bottom-start"
      role="dialog"
      label={text.dialog}
      className="w-[min(400px,calc(100vw-16px))]"
    >
      <form
        noValidate
        className="flex flex-col gap-2.5 p-3"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <Field id={id} label={text.label} hint={text.hint} error={error}>
          <Input
            ref={inputRef}
            id={id}
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder={text.placeholder}
            value={value}
            invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : `${id}-hint`}
            onChange={(e) => {
              setValue(e.target.value)
              if (error) setError(null)
              if (cardOffer) setCardOffer(null)
            }}
            className="pointer-coarse:h-11"
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" className="pointer-coarse:h-11">
            {text.submit}
          </Button>
          {cardOffer && (
            <Button
              variant="soft"
              icon={Bookmark}
              className="pointer-coarse:h-11"
              onClick={() => finish(insertLinkCard(editor, cardOffer, at()))}
            >
              Bağlantı Kartı Ekle
            </Button>
          )}
          <Button variant="ghost" className="pointer-coarse:h-11" onClick={cancel}>
            Vazgeç
          </Button>
        </div>
      </form>
    </Popover>
  )
}

/**
 * Opens the address form at `range` (the slash text must already be gone).
 * The insert position follows edits made while the form is open.
 */
export function openUrlPrompt(editor: Editor, mode: UrlPromptMode, range: Range): void {
  let pos = range.from
  const follow = ({
    transaction,
    appendedTransactions,
  }: {
    transaction: Transaction
    appendedTransactions: Transaction[]
  }) => {
    for (const tr of [transaction, ...appendedTransactions]) pos = tr.mapping.map(pos)
  }
  editor.on("transaction", follow)

  let prompt: ReactRenderer | null = null
  const position = () => pos
  prompt = new ReactRenderer(UrlPrompt, {
    editor,
    props: {
      editor,
      mode,
      position,
      onClose: () => {
        editor.off("transaction", follow)
        prompt?.destroy()
        prompt = null
      },
    },
  })
}

// ---------------------------------------------------------------------------
// The menu under a pasted address (see extensions/url-paste.ts)

export type PasteChoice = "link" | "card" | "embed"

const PASTE_CHOICES: Record<PasteChoice, { label: string; icon: LucideIcon }> = {
  link: { label: "Bağlantı Olarak Bırak", icon: LinkIcon },
  card: { label: "Kart Yap", icon: Bookmark },
  embed: { label: "Göm", icon: MonitorPlay },
}

export interface UrlPasteMenuProps {
  choices: PasteChoice[]
  /** Highlighted entry (arrow keys), or -1. */
  active: number
  onChoose: (choice: PasteChoice) => void
}

/**
 * Choices for a pasted address. The editor keeps the focus: arrow keys move
 * the highlight, Enter picks, Escape or typing closes (handled by the
 * plugin).
 */
export function UrlPasteMenu({ choices, active, onChoose }: UrlPasteMenuProps) {
  return (
    <div
      role="menu"
      aria-label="Yapıştırma Seçenekleri"
      data-floating=""
      className="animate-fade-in flex min-w-52 flex-col gap-px rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl"
    >
      {choices.map((choice, index) => {
        const { label, icon: Icon } = PASTE_CHOICES[choice]
        return (
          <button
            key={choice}
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-active={index === active || undefined}
            // The editor keeps the focus and the caret.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onChoose(choice)}
            className={cn(
              "flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors pointer-coarse:min-h-11",
              index === active ? "bg-accent-soft" : "hover:bg-foreground/[0.06]"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{label}</span>
          </button>
        )
      })}
    </div>
  )
}
