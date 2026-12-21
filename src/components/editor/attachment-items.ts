import { Paperclip } from "lucide-react"
import type { SlashItem } from "./slash-item"
import { openAttachmentChooser } from "./extensions/attachment"

/** Slash menu entry of the file attachment block. */
export const attachmentItems: SlashItem[] = [
  {
    title: "Dosya Eki",
    description: "PDF, Office belgesi veya başka bir dosya ekle.",
    icon: Paperclip,
    // Listed with the image and page link entries.
    group: "Medya ve Bağlantılar",
    keywords: [
      "dosya",
      "ek",
      "belge",
      "yükle",
      "indir",
      "pdf",
      "word",
      "excel",
      "powerpoint",
      "sunu",
      "tablo",
      "arşiv",
      "zip",
    ],
    run: (editor, range) => {
      // The slash text goes first, so closing the chooser leaves nothing.
      editor.chain().focus().deleteRange(range).run()
      openAttachmentChooser(editor)
    },
  },
]
