/**
 * Text and highlight colours offered in the format bar.
 *
 * A mark stores the palette key ("blue"), not a colour value, so the page
 * looks right in both themes and the palette can change later without
 * touching saved pages. The light value is written inline, which keeps the
 * colour in exported files and when pasting into other programs; the dark
 * value travels in a custom property that `styles/menus.css` applies under
 * `.dark`. Colours that come from pasted content (not palette keys) are kept
 * as they are, after a safety check.
 */

export interface PaletteColor {
  key: string
  /** Name shown in the menu. */
  label: string
  /** Value in the light theme and in exported files. */
  light: string
  /** Value in the dark theme: same hue, readable on the dark background. */
  dark: string
}

/** "Varsayılan" (no colour) comes first in the menu and is not listed here. */
export const TEXT_COLORS: readonly PaletteColor[] = [
  { key: "gray", label: "Gri", light: "#6f6e69", dark: "#a3a29e" },
  { key: "blue", label: "Mavi", light: "#1a6ec0", dark: "#74b3e8" },
  { key: "green", label: "Yeşil", light: "#2f7a4d", dark: "#6fc08f" },
  { key: "orange", label: "Turuncu", light: "#b25a09", dark: "#e89a52" },
  { key: "red", label: "Kırmızı", light: "#c2362b", dark: "#f08379" },
]

/** "Yok" (no highlight) comes first in the menu and is not listed here. */
export const HIGHLIGHT_COLORS: readonly PaletteColor[] = [
  { key: "yellow", label: "Sarı", light: "#fbf0d9", dark: "#4a3f1f" },
  { key: "blue", label: "Mavi", light: "#e7f0fa", dark: "#1d3145" },
  { key: "green", label: "Yeşil", light: "#e3f2e8", dark: "#1f3b2a" },
  { key: "pink", label: "Pembe", light: "#f9e4ef", dark: "#4a2236" },
  { key: "red", label: "Kırmızı", light: "#fbe6e3", dark: "#4f2420" },
]

/** Highlight colour a mark without a colour attribute shows (older pages). */
export const DEFAULT_HIGHLIGHT_KEY = "yellow"

/**
 * Returns the palette key for a stored value: the key itself, or the light
 * value of a palette colour (content pasted from an exported file).
 */
export function paletteKey(
  palette: readonly PaletteColor[],
  value: unknown
): string | null {
  if (typeof value !== "string") return null
  const v = value.trim().toLowerCase()
  const found = palette.find((c) => c.key === v || c.light === v)
  return found ? found.key : null
}

export function findColor(
  palette: readonly PaletteColor[],
  key: string | null | undefined
): PaletteColor | undefined {
  return key ? palette.find((c) => c.key === key) : undefined
}

// A single colour value: hex, a colour name or a colour function with plain
// numeric arguments. Anything else (semicolons, url(), var()) is refused so a
// stored value cannot add other declarations to the style attribute.
const SAFE_COLOR =
  /^(?:#[0-9a-f]{3,8}|[a-z]{3,30}|(?:rgb|rgba|hsl|hsla)\(\s*[\d\s.,%/+-]*(?:deg)?[\d\s.,%/+-]*\))$/i

export function isSafeCssColor(value: string): boolean {
  return SAFE_COLOR.test(value.trim())
}

/** HTML attributes of a text colour (the `color` attribute of `textStyle`). */
export function textColorAttributes(value: unknown): Record<string, string> {
  if (typeof value !== "string" || !value) return {}
  const color = findColor(TEXT_COLORS, value)
  if (color) {
    return {
      "data-text-color": color.key,
      style: `color: ${color.light}; --text-color-dark: ${color.dark}`,
    }
  }
  return isSafeCssColor(value) ? { style: `color: ${value.trim()}` } : {}
}

/** HTML attributes of a highlight colour (the `color` attribute of `highlight`). */
export function highlightColorAttributes(value: unknown): Record<string, string> {
  if (typeof value !== "string" || !value) return {}
  const color = findColor(HIGHLIGHT_COLORS, value)
  if (color) {
    return {
      "data-color": color.key,
      style: `background-color: ${color.light}; color: inherit; --highlight-dark: ${color.dark}`,
    }
  }
  if (!isSafeCssColor(value)) return {}
  // The dark-theme rule reads the custom property from every coloured mark,
  // so a colour outside the palette repeats its own value there.
  const safe = value.trim()
  return {
    "data-color": safe,
    style: `background-color: ${safe}; color: inherit; --highlight-dark: ${safe}`,
  }
}
