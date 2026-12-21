import type { Editor, Range } from "@tiptap/core"
import type { LucideIcon } from "lucide-react"

/** One entry of the slash menu. */
export interface SlashItem {
  /** Shown as the entry's name, in title case. */
  title: string
  /** One short sentence that ends with a period. */
  description: string
  icon: LucideIcon
  /** Heading the entry is listed under. */
  group: string
  /**
   * Extra Turkish search words, lower case. Matching folds case and Turkish
   * letters, so write them naturally ("çizelge").
   */
  keywords: string[]
  /** Inserts the block. `range` covers the typed slash text and must be removed. */
  run: (editor: Editor, range: Range) => void
}
