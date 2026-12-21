import type { Editor, Range } from "@tiptap/core"
import { Bookmark, MonitorPlay } from "lucide-react"
import type { SlashItem } from "./slash-item"
import { openUrlPrompt, type UrlPromptMode } from "./menus/url-prompt"

// Same group as "Görsel" and "Sayfa Bağlantısı" in menus/slash-items.ts.
const GROUP = "Medya ve Bağlantılar"

/**
 * Removes the typed slash text, then asks for the address at that spot.
 * Cancelling the form leaves nothing behind.
 */
function askForAddress(editor: Editor, range: Range, mode: UrlPromptMode): void {
  editor.chain().focus().deleteRange(range).run()
  openUrlPrompt(editor, mode, { from: range.from, to: range.from })
}

/** Slash menu entries of the link card and embed blocks (v1.9.0). */
export const urlBlockItems: SlashItem[] = [
  {
    title: "Bağlantı Kartı",
    description: "Bir web sayfasını başlığı ve görseliyle göster.",
    icon: Bookmark,
    group: GROUP,
    keywords: ["bağlantı", "kart", "yer imi", "önizleme", "web", "site", "link", "bookmark"],
    run: (editor, range) => askForAddress(editor, range, "card"),
  },
  {
    title: "Video veya Harita",
    description: "YouTube veya Vimeo videosu ya da harita göm.",
    icon: MonitorPlay,
    group: GROUP,
    keywords: [
      "video",
      "youtube",
      "vimeo",
      "harita",
      "google haritalar",
      "openstreetmap",
      "göm",
      "gömme",
      "embed",
      "konum",
    ],
    run: (editor, range) => askForAddress(editor, range, "embed"),
  },
]
