// Width and alignment of image blocks. The width is a percentage of the text
// column (or of the column the image sits in), so it follows the screen size;
// null means the image's natural size, capped at the column width.

export type ImageAlign = "left" | "center" | "right"

export const IMAGE_ALIGNS: ImageAlign[] = ["left", "center", "right"]
export const DEFAULT_IMAGE_ALIGN: ImageAlign = "center"

/** Narrowest an image can be made, in percent. */
export const IMAGE_MIN_WIDTH = 10

const round1 = (n: number) => Math.round(n * 10) / 10
const clampWidth = (w: number) => Math.min(100, Math.max(IMAGE_MIN_WIDTH, w))

export function parseImageWidth(value: string | null): number | null {
  if (value === null || value.trim() === "") return null
  const n = Number(value)
  return Number.isFinite(n) ? round1(clampWidth(n)) : null
}

export function parseImageAlign(value: string | null): ImageAlign | null {
  return IMAGE_ALIGNS.includes(value as ImageAlign) ? (value as ImageAlign) : null
}

/**
 * New width in percent while a corner handle is dragged by `deltaX` pixels.
 * A centred image grows on both sides, so it changes twice as fast.
 */
export function resizedImageWidth(opts: {
  startPx: number
  containerPx: number
  deltaX: number
  side: "left" | "right"
  align: ImageAlign
}): number {
  const { startPx, containerPx, deltaX, side, align } = opts
  if (!(containerPx > 0)) return 100
  const growth = (side === "right" ? deltaX : -deltaX) * (align === "center" ? 2 : 1)
  return round1(clampWidth(((startPx + growth) / containerPx) * 100))
}
