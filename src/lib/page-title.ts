/** Shown wherever a page has no title of its own. */
export const UNTITLED = "Adsız"

/** The title to display for a page; never empty. */
export function displayTitle(title: string | null | undefined): string {
  const trimmed = title?.trim()
  return trimmed ? trimmed : UNTITLED
}
