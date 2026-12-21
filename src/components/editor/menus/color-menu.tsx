"use client"

import { cn } from "@/lib/utils"
import { HIGHLIGHT_COLORS, TEXT_COLORS, type PaletteColor } from "./text-colors"

interface ColorMenuProps {
  /**
   * Palette key of the selection's text colour; null for the default and
   * "custom" for a pasted colour outside the palette (nothing is pressed).
   */
  textColor: string | null
  /** Palette key of the selection's highlight, as above; null for none. */
  highlight: string | null
  onTextColor: (key: string | null) => void
  onHighlight: (key: string | null) => void
}

const SWATCH =
  "grid h-6 w-6 place-items-center rounded-md border border-input p-0 text-[13px] font-bold leading-none transition-shadow pointer-coarse:h-11 pointer-coarse:w-11"
const PRESSED = "ring-2 ring-foreground ring-offset-2 ring-offset-popover"

/** Palette values for both themes; `styles/menus.css` picks the right one. */
function swatchStyle(color: PaletteColor | undefined): React.CSSProperties | undefined {
  if (!color) return undefined
  return {
    "--swatch-light": color.light,
    "--swatch-dark": color.dark,
  } as React.CSSProperties
}

function Swatch({
  label,
  pressed,
  className,
  style,
  onPick,
  children,
}: {
  label: string
  pressed: boolean
  className?: string
  style?: React.CSSProperties
  onPick: () => void
  children?: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      // Keeps the editor's selection, which the colour is applied to.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPick}
      className={cn(SWATCH, pressed && PRESSED, className)}
      style={style}
    >
      {children}
    </button>
  )
}

/** Two rows of swatches: text colour and highlight colour. */
export function ColorMenu({ textColor, highlight, onTextColor, onHighlight }: ColorMenuProps) {
  return (
    <div className="flex flex-wrap gap-6 px-3.5 py-3">
      <div role="group" aria-label="Metin Rengi" className="flex flex-col gap-1.5">
        <span className="text-[13px] text-muted-foreground">Metin Rengi</span>
        <div className="flex gap-1.5">
          <Swatch
            label="Varsayılan"
            pressed={textColor === null}
            className="bg-background text-foreground"
            onPick={() => onTextColor(null)}
          >
            A
          </Swatch>
          {TEXT_COLORS.map((color) => (
            <Swatch
              key={color.key}
              label={color.label}
              pressed={textColor === color.key}
              className="color-swatch-text bg-background"
              style={swatchStyle(color)}
              onPick={() => onTextColor(color.key)}
            >
              A
            </Swatch>
          ))}
        </div>
      </div>
      <div role="group" aria-label="Vurgu Rengi" className="flex flex-col gap-1.5">
        <span className="text-[13px] text-muted-foreground">Vurgu Rengi</span>
        <div className="flex gap-1.5">
          <Swatch
            label="Yok"
            pressed={highlight === null}
            className="bg-background"
            onPick={() => onHighlight(null)}
          />
          {HIGHLIGHT_COLORS.map((color) => (
            <Swatch
              key={color.key}
              label={color.label}
              pressed={highlight === color.key}
              className="color-swatch-fill"
              style={swatchStyle(color)}
              onPick={() => onHighlight(color.key)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
