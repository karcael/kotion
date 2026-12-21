import { FilePlus, Info, ListCollapse } from "lucide-react"
import type { SlashItem } from "./slash-item"
import { insertSubPage } from "./extensions/sub-page"

const GROUP = "Yeni Bloklar"

/** Slash menu entries of the blocks added in v1.8.0. */
export const newBlockItems: SlashItem[] = [
  {
    title: "Bilgi Kutusu",
    description: "Renkli bir kutuda öne çıkan not.",
    icon: Info,
    group: GROUP,
    keywords: ["bilgi", "kutu", "not", "uyarı", "dikkat", "ipucu", "önemli"],
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).setCallout({ tone: "info" }).run()
    },
  },
  {
    title: "Açılır Liste",
    description: "Başlığına tıklayınca açılıp kapanan içerik.",
    icon: ListCollapse,
    group: GROUP,
    keywords: ["açılır", "kapanır", "katlanır", "gizle", "ayrıntı", "detay", "sss"],
    run: (editor, range) => {
      // A new toggle is open; the caret lands in its summary line.
      editor.chain().focus().deleteRange(range).setDetails().run()
    },
  },
  {
    title: "Alt Sayfa",
    description: "Bu sayfanın altında yeni bir sayfa açar ve bağlantısını ekler.",
    icon: FilePlus,
    group: GROUP,
    keywords: ["alt", "sayfa", "yeni sayfa", "iç sayfa", "bağlantı"],
    run: (editor, range) => {
      void insertSubPage(editor, range)
    },
  },
]
