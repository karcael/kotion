import { describe, it, expect } from "vitest"
import { searchSlashItems } from "./slash-search"

const item = (title: string, description = "", keywords: string[] = []) => ({
  title,
  description,
  keywords,
})

const ITEMS = [
  item("Metin", "Normal metin paragrafı.", ["paragraf", "yazı"]),
  item("Başlık 1", "Büyük başlık.", ["h1"]),
  item("Başlık 2", "Orta başlık.", ["h2"]),
  item("Tablo", "Satır ve sütunlardan oluşan tablo.", ["bilgi", "çizelge"]),
  item("Bilgi Kutusu", "Renkli kutu içinde not.", ["uyarı"]),
  item("İstanbul Haritası", "Şehir planı.", []),
]

const titles = (hits: { item: { title: string } }[]) => hits.map((h) => h.item.title)

describe("searchSlashItems", () => {
  it("returns every item in order, without a match, for an empty query", () => {
    for (const query of ["", "   "]) {
      const hits = searchSlashItems(ITEMS, query)
      expect(titles(hits)).toEqual(ITEMS.map((i) => i.title))
      expect(hits.every((h) => h.field === null)).toBe(true)
    }
  })

  it("folds Turkish letters and case", () => {
    for (const query of ["ıstanbul", "ISTANBUL", "istanbul", "İstanbul", "IŞ"]) {
      const hits = searchSlashItems(ITEMS, query)
      expect(titles(hits)).toEqual(["İstanbul Haritası"])
      expect(hits[0].field).toBe("title")
    }
    const hits = searchSlashItems(ITEMS, "baslik")
    expect(titles(hits)).toEqual(["Başlık 1", "Başlık 2"])
    expect(hits[0]).toMatchObject({ field: "title", range: { start: 0, end: 6 } })
  })

  it("reports the matched range in the original text", () => {
    const [hit] = searchSlashItems(ITEMS, "HARİTA")
    expect(hit).toMatchObject({ field: "title", range: { start: 9, end: 15 } })
    expect(hit.item.title.slice(9, 15)).toBe("Harita")
  })

  it("matches keywords and names the keyword", () => {
    const hits = searchSlashItems(ITEMS, "çizel")
    expect(titles(hits)).toEqual(["Tablo"])
    expect(hits[0]).toMatchObject({
      field: "keyword",
      keyword: "çizelge",
      range: { start: 0, end: 5 },
    })
  })

  it("matches the start of a word in the description", () => {
    const hits = searchSlashItems(ITEMS, "sutunlar")
    expect(titles(hits)).toEqual(["Tablo"])
    expect(hits[0]).toMatchObject({ field: "description", range: { start: 9, end: 17 } })
  })

  it("does not match the middle of a word in the description", () => {
    expect(searchSlashItems(ITEMS, "ormal")).toEqual([])
  })

  it("ranks a title match above a keyword match", () => {
    // The approved design: "/bil" lists Bilgi Kutusu first, then Tablo
    // through its keyword.
    const hits = searchSlashItems(ITEMS, "bil")
    expect(titles(hits)).toEqual(["Bilgi Kutusu", "Tablo"])
    expect(hits[0].field).toBe("title")
    expect(hits[1].field).toBe("keyword")
  })

  it("ranks title prefix, then word start, then the middle of the title", () => {
    const list = [item("Playlist"), item("Madde Listesi"), item("Liste Görünümü")]
    expect(titles(searchSlashItems(list, "list"))).toEqual([
      "Liste Görünümü",
      "Madde Listesi",
      "Playlist",
    ])
    const middle = [item("Madde Listesi"), item("Stencil")]
    expect(titles(searchSlashItems(middle, "ste"))).toEqual(["Stencil", "Madde Listesi"])
  })

  it("ranks a keyword prefix above the middle of a title", () => {
    const list = [item("Playlist"), item("Tablo", "", ["listeleme"])]
    expect(titles(searchSlashItems(list, "list"))).toEqual(["Tablo", "Playlist"])
  })

  it("keeps the original order between equal matches", () => {
    const list = [item("Başlık 3"), item("Başlık 1"), item("Başlık 2")]
    expect(titles(searchSlashItems(list, "başlık"))).toEqual(["Başlık 3", "Başlık 1", "Başlık 2"])
  })

  it("trims the query and returns nothing when nothing matches", () => {
    expect(titles(searchSlashItems(ITEMS, "  tablo "))).toEqual(["Tablo"])
    expect(searchSlashItems(ITEMS, "xyzq")).toEqual([])
    expect(searchSlashItems(ITEMS, "usr")).toEqual([])
  })
})
