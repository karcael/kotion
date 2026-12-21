// Page templates with Tiptap JSON content

import type { CellAlign } from "@/components/editor/table/cell-align"

export type TemplateCategory = "work" | "personal" | "planning" | "education" | "creative"

export interface Template {
  id: string
  name: string
  description: string
  // `lucide:<Name>:<colour>`, rendered by PageIcon. The name must be a key of
  // the `icons` map exported by lucide-react; aliases are not in that map.
  icon: string
  category: TemplateCategory
  content: object
}

export const categoryLabels: Record<TemplateCategory, string> = {
  work: "İş",
  personal: "Kişisel",
  planning: "Planlama",
  education: "Eğitim",
  creative: "Yaratıcılık",
}

// --- Helpers ---
// Note: ProseMirror rejects empty text nodes ({"type":"text","text":""}),
// so `p("")` must produce an empty paragraph without a content array.

const text = (t: string, marks?: { type: string }[]): object =>
  marks ? { type: "text", text: t, marks } : { type: "text", text: t }

const p = (...content: (string | object)[]): object => {
  const nodes = content
    .map((c) => (typeof c === "string" ? (c ? text(c) : null) : c))
    .filter((n): n is object => n !== null)
  return nodes.length > 0
    ? { type: "paragraph", content: nodes }
    : { type: "paragraph" }
}

const emptyP = (): object => ({ type: "paragraph" })

const h = (level: number, t: string): object => ({
  type: "heading",
  attrs: { level },
  content: [text(t)],
})

const bullet = (...items: string[]): object => ({
  type: "bulletList",
  content: items.map((item) => ({
    type: "listItem",
    content: [p(item)],
  })),
})

const ordered = (...items: string[]): object => ({
  type: "orderedList",
  attrs: { start: 1 },
  content: items.map((item) => ({
    type: "listItem",
    content: [p(item)],
  })),
})

const tasks = (...items: string[]): object => ({
  type: "taskList",
  content: items.map((item) => ({
    type: "taskItem",
    attrs: { checked: false },
    content: [p(item)],
  })),
})

const hr = (): object => ({ type: "horizontalRule" })

const quote = (t: string): object => ({
  type: "blockquote",
  content: [p(t)],
})

const bold = (t: string): object => text(t, [{ type: "bold" }])

// A table column: its header label, or the label with an alignment that
// every cell of the column takes, header included (as the column menu does).
type TableColumn = string | { label: string; align: CellAlign }

// Cell content: plain text, or an inline node such as bold text.
type TableCell = string | object

/** A right-aligned column, for amounts and other numbers. */
const numeric = (label: string): TableColumn => ({ label, align: "right" })

const tableRow = (
  cells: TableCell[],
  header = false,
  aligns: (CellAlign | undefined)[] = []
): object => ({
  type: "tableRow",
  content: cells.map((cell, i) => {
    const align = aligns[i]
    return {
      type: header ? "tableHeader" : "tableCell",
      // "left" is the schema default, so only other alignments are written.
      ...(align && align !== "left" ? { attrs: { textAlign: align } } : {}),
      content: [p(cell)],
    }
  }),
})

const table = (cols: TableColumn[], ...rows: TableCell[][]): object => {
  const labels = cols.map((c) => (typeof c === "string" ? c : c.label))
  const aligns = cols.map((c) => (typeof c === "string" ? undefined : c.align))
  return {
    type: "table",
    content: [tableRow(labels, true, aligns), ...rows.map((r) => tableRow(r, false, aligns))],
  }
}

/**
 * Budget table: a label column, right-aligned amount columns left empty to
 * fill in, and a closing total row.
 */
const amountTable = (label: string, amounts: string[], items: string[]): object => {
  const empty = amounts.map(() => "")
  return table(
    [label, ...amounts.map(numeric)],
    ...items.map((item) => [item, ...empty]),
    [bold("Toplam"), ...empty],
  )
}

const WEEK_DAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]

/** One row per day of the week, with `emptyCells` empty cells after the day. */
const weekRows = (emptyCells: number): string[][] =>
  WEEK_DAYS.map((day) => [day, ...Array.from({ length: emptyCells }, () => "")])

const columnsNode = (attrs: { count: number; widths?: number[] }, cols: object[][]): object => ({
  type: "columns",
  attrs,
  content: cols.map((col) => ({
    type: "column",
    content: col,
  })),
})

const columns = (count: number, ...cols: object[][]): object => columnsNode({ count }, cols)

/**
 * Columns with set widths, one per column: percentages that add up to 100
 * (see lib/column-widths.ts). On phones the columns still stack.
 */
const sizedColumns = (widths: number[], ...cols: object[][]): object =>
  columnsNode({ count: widths.length, widths }, cols)

const doc = (...nodes: object[]): object => ({
  type: "doc",
  content: nodes,
})

// --- Templates ---

export const templates: Template[] = [
  // --- Work ---
  {
    id: "meeting-notes",
    name: "Toplantı Notları",
    description: "Gündem, katılımcılar, kararlar ve görevler.",
    icon: "lucide:ClipboardList:#337EA9",
    category: "work",
    content: doc(
      h(2, "Toplantı Bilgileri"),
      bullet("Tarih: ", "Katılımcılar: ", "Süre: "),
      h(2, "Gündem"),
      ordered("Birinci madde", "İkinci madde", "Üçüncü madde"),
      h(2, "Notlar"),
      emptyP(),
      h(2, "Alınan Kararlar"),
      bullet("Karar 1", "Karar 2"),
      h(2, "Görevler ve Sorumlular"),
      table(
        ["Görev", "Sorumlu", "Son Tarih"],
        ["Görev 1", "", ""],
        ["Görev 2", "", ""],
        ["Görev 3", "", ""],
      ),
    ),
  },
  {
    id: "project-plan",
    name: "Proje Planı",
    description: "Hedefler, zaman çizelgesi ve görev takibi.",
    icon: "lucide:Target:#337EA9",
    category: "work",
    content: doc(
      h(2, "Proje Özeti"),
      p("Projenin kısa bir açıklamasını buraya yaz."),
      h(2, "Hedefler"),
      bullet("Hedef 1", "Hedef 2", "Hedef 3"),
      h(2, "Zaman Çizelgesi"),
      table(
        ["Aşama", "Başlangıç", "Bitiş", "Durum"],
        ["Planlama", "", "", "Devam ediyor"],
        ["Geliştirme", "", "", "Beklemede"],
        ["Test", "", "", "Beklemede"],
        ["Yayına alma", "", "", "Beklemede"],
      ),
      h(2, "Görevler"),
      tasks("Görev 1", "Görev 2", "Görev 3"),
      h(2, "Riskler ve Önlemler"),
      table(
        ["Risk", "Olasılık", "Etki", "Önlem"],
        ["Risk 1", "Orta", "Yüksek", ""],
        ["Risk 2", "Düşük", "Orta", ""],
      ),
    ),
  },
  {
    id: "weekly-report",
    name: "Haftalık Rapor",
    description: "Tamamlananlar, devam edenler ve gelecek haftanın planı.",
    icon: "lucide:ChartColumn:#337EA9",
    category: "work",
    content: doc(
      h(2, "Bu Hafta Tamamlananlar"),
      bullet("Tamamlanan iş 1", "Tamamlanan iş 2"),
      h(2, "Devam Eden İşler"),
      tasks("Devam eden iş 1", "Devam eden iş 2"),
      h(2, "Engeller / Sorunlar"),
      emptyP(),
      h(2, "Gelecek Hafta Planı"),
      bullet("Plan maddesi 1", "Plan maddesi 2"),
    ),
  },
  {
    id: "retrospective",
    name: "Retrospektif",
    description: "Neler iyi gitti, neler geliştirilebilir.",
    icon: "lucide:RefreshCw:#337EA9",
    category: "work",
    content: doc(
      h(2, "Neler İyi Gitti?"),
      bullet("Olumlu nokta 1", "Olumlu nokta 2"),
      h(2, "Neler Geliştirilebilir?"),
      bullet("Geliştirme alanı 1", "Geliştirme alanı 2"),
      h(2, "Denenecek Yeni Fikirler"),
      bullet("Yeni fikir 1", "Yeni fikir 2"),
      h(2, "Yapılacaklar"),
      tasks("Yapılacak 1", "Yapılacak 2"),
    ),
  },
  {
    id: "product-requirements",
    name: "Ürün Gereksinimleri",
    description: "Problem, çözüm ve gereksinimler.",
    icon: "lucide:ListChecks:#337EA9",
    category: "work",
    content: doc(
      h(2, "Özet"),
      p("Ürünün ne olduğunu ve neden yapıldığını birkaç cümleyle özetle."),
      h(2, "Problem Tanımı"),
      emptyP(),
      h(2, "Hedef Kitle"),
      emptyP(),
      h(2, "Çözüm Önerisi"),
      emptyP(),
      h(2, "Gereksinimler"),
      table(
        ["Gereksinim", "Öncelik", "Durum"],
        ["Gereksinim 1", "Yüksek", "Beklemede"],
        ["Gereksinim 2", "Orta", "Beklemede"],
        ["Gereksinim 3", "Düşük", "Beklemede"],
      ),
      h(2, "Başarı Kriterleri"),
      bullet("Kriter 1", "Kriter 2"),
    ),
  },
  {
    id: "swot-analysis",
    name: "SWOT Analizi",
    description: "Güçlü ve zayıf yönler, fırsatlar ve tehditler.",
    icon: "lucide:Grid2x2:#337EA9",
    category: "work",
    content: doc(
      h(2, "Konu"),
      emptyP(),
      hr(),
      columns(
        2,
        [h(3, "Güçlü Yönler"), bullet("Güçlü yön 1", "Güçlü yön 2", "Güçlü yön 3")],
        [h(3, "Zayıf Yönler"), bullet("Zayıf yön 1", "Zayıf yön 2", "Zayıf yön 3")],
      ),
      columns(
        2,
        [h(3, "Fırsatlar"), bullet("Fırsat 1", "Fırsat 2", "Fırsat 3")],
        [h(3, "Tehditler"), bullet("Tehdit 1", "Tehdit 2", "Tehdit 3")],
      ),
      hr(),
      h(2, "Değerlendirme"),
      emptyP(),
    ),
  },

  // --- Personal ---
  {
    id: "daily-journal",
    name: "Günlük",
    description: "Günün değerlendirmesi, minnettar oldukların ve notların.",
    icon: "lucide:NotebookPen:#448361",
    category: "personal",
    content: doc(
      h(2, "Bugün Nasıl Hissediyorum?"),
      emptyP(),
      h(2, "Minnettar Olduklarım"),
      bullet("Minnettar olduğum şey 1", "Minnettar olduğum şey 2", "Minnettar olduğum şey 3"),
      h(2, "Bugünün Notları"),
      emptyP(),
      h(2, "Yarın İçin"),
      tasks("Yapılacak 1", "Yapılacak 2"),
    ),
  },
  {
    id: "goals",
    name: "Hedefler",
    description: "Kısa ve uzun vadeli hedefler, eylem planı.",
    icon: "lucide:Trophy:#448361",
    category: "personal",
    content: doc(
      h(2, "Kısa Vadeli Hedefler"),
      tasks("Hedef 1", "Hedef 2", "Hedef 3"),
      h(2, "Uzun Vadeli Hedefler"),
      tasks("Hedef 1", "Hedef 2"),
      h(2, "Eylem Planı"),
      table(
        ["Hedef", "Adım", "Hedef Tarih"],
        ["", "İlk adım", ""],
        ["", "İkinci adım", ""],
      ),
    ),
  },
  {
    id: "habit-tracker",
    name: "Alışkanlık Takibi",
    description: "Haftalık alışkanlık izleme tablosu.",
    icon: "lucide:CalendarCheck:#448361",
    category: "personal",
    content: doc(
      h(2, "Bu Hafta"),
      // Days run down the rows and habits across: five columns fit the text
      // column at the 120 pixel minimum, where seven day columns would not.
      table(["Gün", "Egzersiz", "Kitap Okuma", "Su İçme", "Meditasyon"], ...weekRows(4)),
      h(2, "Notlar"),
      emptyP(),
    ),
  },
  {
    id: "reading-list",
    name: "Okuma Listesi",
    description: "Okudukların, okuyacakların ve notların.",
    icon: "lucide:LibraryBig:#448361",
    category: "personal",
    content: doc(
      h(2, "Şu An Okuduklarım"),
      tasks("Kitap adı, yazar"),
      h(2, "Okuyacaklarım"),
      tasks("Kitap adı, yazar", "Kitap adı, yazar", "Kitap adı, yazar"),
      h(2, "Okuduklarım"),
      table(
        ["Kitap", "Yazar", numeric("Puan"), "Notlar"],
        ["", "", "", ""],
        ["", "", "", ""],
      ),
    ),
  },

  // --- Planning ---
  {
    id: "todo-list",
    name: "Yapılacaklar Listesi",
    description: "Önceliğe göre ayrılmış görev listesi.",
    icon: "lucide:ListTodo:#D9730D",
    category: "planning",
    content: doc(
      h(2, "Yüksek Öncelik"),
      tasks("Görev 1", "Görev 2"),
      h(2, "Orta Öncelik"),
      tasks("Görev 1", "Görev 2", "Görev 3"),
      h(2, "Düşük Öncelik"),
      tasks("Görev 1"),
    ),
  },
  {
    id: "weekly-planner",
    name: "Haftalık Planlayıcı",
    description: "Günlere ayrılmış haftalık program.",
    icon: "lucide:CalendarDays:#D9730D",
    category: "planning",
    content: doc(
      h(2, "Program"),
      table(["Gün", "Sabah", "Öğle", "Akşam"], ...weekRows(3)),
      h(2, "Haftanın Notları"),
      emptyP(),
    ),
  },
  {
    id: "travel-plan",
    name: "Seyahat Planı",
    description: "Gezi programı, bavul listesi ve bütçe.",
    icon: "lucide:Plane:#D9730D",
    category: "planning",
    content: doc(
      h(2, "Genel Bilgiler"),
      bullet("Gidilecek yer: ", "Tarihler: ", "Ulaşım: ", "Konaklama: "),
      h(2, "Gün Gün Program"),
      bullet("1. Gün: Varış ve yerleşme", "2. Gün: Gezi planı", "3. Gün: Serbest zaman"),
      h(2, "Bavul Listesi"),
      tasks("Pasaport / kimlik", "Şarj aleti", "İlaçlar", "Kıyafetler"),
      h(2, "Bütçe"),
      amountTable(
        "Kalem",
        ["Tahmini", "Gerçekleşen"],
        ["Ulaşım", "Konaklama", "Yeme içme", "Etkinlikler"],
      ),
    ),
  },
  {
    id: "budget",
    name: "Bütçe Planı",
    description: "Gelir, gider ve tasarruf takibi.",
    icon: "lucide:Wallet:#D9730D",
    category: "planning",
    content: doc(
      h(2, "Gelirler"),
      amountTable("Kaynak", ["Tutar"], ["Maaş", "Diğer"]),
      h(2, "Giderler"),
      amountTable(
        "Kategori",
        ["Tahmini", "Gerçekleşen"],
        ["Kira", "Faturalar", "Market", "Ulaşım", "Eğlence", "Diğer"],
      ),
      h(2, "Tasarruf Hedefleri"),
      tasks("Hedef 1, tutar: ", "Hedef 2, tutar: "),
    ),
  },
  {
    id: "event-planning",
    name: "Etkinlik Planı",
    description: "Etkinlik detayları, yapılacaklar ve davetliler.",
    icon: "lucide:PartyPopper:#D9730D",
    category: "planning",
    content: doc(
      h(2, "Etkinlik Detayları"),
      bullet("Etkinlik: ", "Tarih: ", "Yer: ", "Bütçe: "),
      h(2, "Yapılacaklar"),
      tasks("Mekân ayarlama", "Davetiye gönderme", "Menü planlama"),
      h(2, "Davetli Listesi"),
      table(
        ["Ad Soyad", "İletişim", "Katılım"],
        ["Davetli 1", "", "Beklemede"],
        ["Davetli 2", "", "Beklemede"],
        ["Davetli 3", "", "Beklemede"],
      ),
      h(2, "Notlar"),
      emptyP(),
    ),
  },

  // --- Education ---
  {
    id: "study-notes",
    name: "Ders Notları",
    description: "Anahtar kavramlar, notlar ve sorular.",
    icon: "lucide:BookOpen:#9065B0",
    category: "education",
    content: doc(
      h(2, "Ders Bilgileri"),
      bullet("Ders: ", "Konu: ", "Tarih: "),
      h(2, "Anahtar Kavramlar"),
      bullet("Kavram 1", "Kavram 2", "Kavram 3"),
      h(2, "Notlar"),
      emptyP(),
      h(2, "Sorular"),
      bullet("Soru 1", "Soru 2"),
      h(2, "Özet"),
      emptyP(),
    ),
  },
  {
    id: "research-notes",
    name: "Araştırma Notları",
    description: "Araştırma sorusu, kaynaklar ve bulgular.",
    icon: "lucide:Microscope:#9065B0",
    category: "education",
    content: doc(
      h(2, "Araştırma Sorusu"),
      emptyP(),
      h(2, "Yöntem"),
      emptyP(),
      h(2, "Kaynaklar"),
      table(
        ["Kaynak", "Yazar", numeric("Yıl"), "Notlar"],
        ["Kaynak 1", "", "", ""],
        ["Kaynak 2", "", "", ""],
      ),
      h(2, "Bulgular"),
      emptyP(),
      h(2, "Analiz"),
      emptyP(),
      h(2, "Sonuç"),
      emptyP(),
    ),
  },
  {
    id: "cornell-notes",
    name: "Cornell Notları",
    description: "İki sütunlu akademik not sistemi.",
    icon: "lucide:GraduationCap:#9065B0",
    category: "education",
    content: doc(
      h(2, "Konu"),
      emptyP(),
      hr(),
      // Cornell layout: a narrow cue column beside a wide note column.
      sizedColumns(
        [30, 70],
        [h(3, "İpuçları ve Sorular"), bullet("Soru / ipucu 1", "Soru / ipucu 2", "Soru / ipucu 3")],
        [h(3, "Notlar"), emptyP(), emptyP(), emptyP()],
      ),
      hr(),
      h(2, "Özet"),
      emptyP(),
    ),
  },

  // --- Creative ---
  {
    id: "blog-post",
    name: "Blog Yazısı",
    description: "Giriş, gelişme ve sonuç bölümleri.",
    icon: "lucide:PenLine:#C14C8A",
    category: "creative",
    content: doc(
      h(2, "Giriş"),
      p("Okuyucunun dikkatini çekecek bir giriş paragrafı yaz."),
      h(2, "Gelişme"),
      emptyP(),
      h(3, "Alt Başlık 1"),
      emptyP(),
      h(3, "Alt Başlık 2"),
      emptyP(),
      h(2, "Sonuç"),
      emptyP(),
      hr(),
      quote("Yazından akılda kalmasını istediğin en önemli mesaj."),
    ),
  },
  {
    id: "brainstorm",
    name: "Beyin Fırtınası",
    description: "Fikirler, değerlendirme ve seçim.",
    icon: "lucide:Lightbulb:#C14C8A",
    category: "creative",
    content: doc(
      h(2, "Konu / Problem"),
      emptyP(),
      h(2, "Fikirler"),
      bullet("Fikir 1", "Fikir 2", "Fikir 3", "Fikir 4", "Fikir 5"),
      h(2, "Değerlendirme"),
      table(
        ["Fikir", "Artıları", "Eksileri", numeric("Puan")],
        ["Fikir 1", "", "", ""],
        ["Fikir 2", "", "", ""],
        ["Fikir 3", "", "", ""],
      ),
      h(2, "Sonuç / Karar"),
      emptyP(),
    ),
  },
]
