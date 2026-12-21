"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { NodeViewContent, NodeViewWrapper } from "@tiptap/react"
import type { NodeViewProps } from "@tiptap/react"
import { Check, ChevronDown, Copy } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { foldForSearch } from "@/lib/text-fold"
import {
  AUTO_LANGUAGE_LABEL,
  codeLanguageLabel,
  filterCodeLanguages,
} from "@/lib/code-languages"

const COPIED_MS = 2000

/** Toolbar buttons are a little smaller than the shared default (28 px). */
const toolbarButton = "h-7 px-2 font-normal text-muted-foreground hover:text-foreground"

export function CodeBlockComponent({ node, updateAttributes, editor }: NodeViewProps) {
  const language: string | null = node.attrs.language || null
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current)
    },
    []
  )

  const handleCopy = async () => {
    try {
      // Missing outside secure contexts (plain http on a local address).
      if (!navigator.clipboard) throw new Error("Clipboard API unavailable")
      await navigator.clipboard.writeText(node.textContent)
      setCopied(true)
      if (copiedTimer.current) clearTimeout(copiedTimer.current)
      copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS)
    } catch {
      toast.error("Kod kopyalanamadı.")
    }
  }

  return (
    <NodeViewWrapper className="code-block-wrapper">
      <div className="code-block-toolbar" contentEditable={false}>
        {editor.isEditable ? (
          <LanguagePicker
            value={language}
            onChange={(next) => updateAttributes({ language: next })}
          />
        ) : (
          <span className="code-block-language">{codeLanguageLabel(language)}</span>
        )}
        <span className="flex-1" />
        <Button
          variant="ghost"
          size="sm"
          icon={copied ? Check : Copy}
          onClick={handleCopy}
          className={toolbarButton}
        >
          <span aria-live="polite">{copied ? "Kopyalandı" : "Kopyala"}</span>
        </Button>
      </div>
      <pre spellCheck={false}>
        {/* Long lines scroll inside the block instead of wrapping. */}
        <NodeViewContent<"code"> as="code" style={{ whiteSpace: "pre" }} />
      </pre>
    </NodeViewWrapper>
  )
}

interface LanguagePickerProps {
  value: string | null
  onChange: (value: string | null) => void
}

function LanguagePicker({ value, onChange }: LanguagePickerProps) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const label = codeLanguageLabel(value)

  return (
    <>
      <Button
        ref={triggerRef}
        variant="ghost"
        size="sm"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Kod Dili: ${label}`}
        onClick={() => setOpen((o) => !o)}
        className={toolbarButton}
      >
        {label}
        <ChevronDown className="h-3 w-3" aria-hidden="true" />
      </Button>
      {open && (
        <LanguageList
          anchor={triggerRef}
          value={value}
          onSelect={(next) => {
            setOpen(false)
            onChange(next)
            triggerRef.current?.focus()
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

interface LanguageListProps {
  anchor: React.RefObject<HTMLButtonElement | null>
  value: string | null
  onSelect: (value: string | null) => void
  onClose: () => void
}

function LanguageList({ anchor, value, onSelect, onClose }: LanguageListProps) {
  const [query, setQuery] = useState("")
  const listId = useId()
  const optionId = (index: number) => `${listId}-${index}`

  const options = useMemo(() => {
    const folded = foldForSearch(query.trim())
    const auto =
      !folded || foldForSearch(AUTO_LANGUAGE_LABEL).includes(folded)
        ? [{ value: null as string | null, label: AUTO_LANGUAGE_LABEL }]
        : []
    return [...auto, ...filterCodeLanguages(query)]
  }, [query])

  const [active, setActive] = useState(() =>
    Math.max(0, options.findIndex((o) => (o.value ?? null) === value))
  )

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" })
  }, [active, listId])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (options.length === 0) return
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setActive((i) => (i + 1) % options.length)
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActive((i) => (i - 1 + options.length) % options.length)
    } else if (e.key === "Enter") {
      e.preventDefault()
      const option = options[active]
      if (option) onSelect(option.value)
    }
  }

  return (
    <Popover
      anchor={anchor}
      onClose={onClose}
      placement="bottom-start"
      role="dialog"
      label="Kod Dili"
      className="flex w-56 flex-col gap-1 overflow-hidden p-1"
    >
      <Input
        autoFocus
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
        }}
        onKeyDown={handleKeyDown}
        placeholder="Dil ara..."
        aria-label="Dil Ara"
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={options.length > 0 ? optionId(active) : undefined}
        className="h-8 shrink-0 text-[13px]"
      />
      {options.length === 0 ? (
        <p className="px-2 py-1.5 text-[13px] text-muted-foreground">Eşleşen dil yok.</p>
      ) : (
        <ul
          id={listId}
          role="listbox"
          aria-label="Diller"
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {options.map((option, index) => {
            const selected = (option.value ?? null) === value
            return (
              <li
                key={option.value ?? "auto"}
                id={optionId(index)}
                role="option"
                aria-selected={selected}
                // Keep the focus in the search field.
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => setActive(index)}
                onClick={() => onSelect(option.value)}
                className={cn(
                  "flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] pointer-coarse:min-h-11",
                  index === active && "bg-foreground/[0.06]",
                  selected && "font-medium"
                )}
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {selected && <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />}
              </li>
            )
          })}
        </ul>
      )}
    </Popover>
  )
}
