"use client"

import { useEffect, useId, useRef, useState } from "react"
import { ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/input"
import { normalizeLinkUrl, type LinkUrlResult } from "./link-url"

const ERRORS: Record<Extract<LinkUrlResult, { ok: false }>["error"], string> = {
  empty: "Bir bağlantı adresi yaz.",
  invalid: "Bu adres geçerli görünmüyor.",
  protocol: "Yalnızca http, https ve mailto adresleri kullanılabilir.",
}

interface LinkFormProps {
  /** Address of the link being edited; empty for a new link. */
  initialHref: string
  /** True when the selection is already a link (shows open and remove). */
  editing: boolean
  onApply: (href: string) => void
  onRemove: () => void
  onCancel: () => void
}

/** Opens an address the form accepted, never anything else. */
function openAddress(href: string): void {
  if (href.toLowerCase().startsWith("mailto:")) {
    window.location.href = href
    return
  }
  window.open(href, "_blank", "noopener,noreferrer")
}

/**
 * The link panel of the format bar, in place of the browser's prompt: an
 * address field with apply, open and remove.
 */
export function LinkForm({ initialHref, editing, onApply, onRemove, onCancel }: LinkFormProps) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState(initialHref)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.focus()
    input.select()
  }, [])

  const check = (): string | null => {
    const result = normalizeLinkUrl(value)
    if (!result.ok) {
      setError(ERRORS[result.error])
      inputRef.current?.focus()
      return null
    }
    return result.href
  }

  return (
    <form
      noValidate
      aria-label="Bağlantı"
      className="flex w-[min(380px,calc(100vw-16px))] flex-col gap-2.5 p-3"
      onSubmit={(e) => {
        e.preventDefault()
        const href = check()
        if (href) onApply(href)
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault()
          e.stopPropagation()
          onCancel()
        }
      }}
    >
      <Field id={id} label="Bağlantı Adresi" error={error}>
        <Input
          ref={inputRef}
          id={id}
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://ornek.com"
          value={value}
          invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            setValue(e.target.value)
            if (error) setError(null)
          }}
          className="pointer-coarse:h-11"
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" className="pointer-coarse:h-11">
          Uygula
        </Button>
        {editing && (
          <>
            <Button
              variant="ghost"
              icon={ExternalLink}
              className="pointer-coarse:h-11"
              onClick={() => {
                const href = check()
                if (href) openAddress(href)
              }}
            >
              Bağlantıyı Aç
            </Button>
            <Button
              variant="ghost"
              className="text-danger hover:bg-danger/10 pointer-coarse:h-11"
              onClick={onRemove}
            >
              Bağlantıyı Kaldır
            </Button>
          </>
        )}
      </div>
    </form>
  )
}
