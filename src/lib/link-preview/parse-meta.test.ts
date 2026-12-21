import { describe, it, expect } from "vitest"
import { cleanText, decodeEntities, parseLinkMeta } from "./parse-meta"

const PAGE = "https://www.example.com/blog/yazi"

describe("decodeEntities", () => {
  it("decodes named, decimal and hex references", () => {
    expect(decodeEntities("Tom &amp; Jerry")).toBe("Tom & Jerry")
    expect(decodeEntities("&lt;b&gt; &quot;a&quot; &#39;b&#39; &apos;c&apos;")).toBe(
      "<b> \"a\" 'b' 'c'"
    )
    expect(decodeEntities("&#350;ehir &#x15F;ehir &#X11F;")).toBe("Şehir şehir ğ")
    expect(decodeEntities("&ccedil;&ouml;&uuml;&Ccedil;&Ouml;&Uuml;")).toBe("çöüÇÖÜ")
    expect(decodeEntities("a&nbsp;b")).toBe("a\u00a0b")
  })

  it("leaves unknown and malformed references alone", () => {
    expect(decodeEntities("&unknown; & &amp")).toBe("&unknown; & &amp")
    expect(decodeEntities("&#;&#x;")).toBe("&#;&#x;")
  })

  it("leaves references named like Object properties alone", () => {
    const text = "&constructor; &toString; &valueOf; &hasOwnProperty;"
    expect(() => decodeEntities(text)).not.toThrow()
    expect(decodeEntities(text)).toBe(text)
  })

  it("replaces invalid code points", () => {
    expect(decodeEntities("&#0;&#xD800;&#x110000;")).toBe("\ufffd\ufffd\ufffd")
  })
})

describe("cleanText", () => {
  it("collapses whitespace and trims", () => {
    expect(cleanText("  Merhaba \n\t  dünya  ", 50)).toBe("Merhaba dünya")
  })

  it("drops control characters", () => {
    expect(cleanText("a\u0000b\u0007c\u202ed", 50)).toBe("abcd")
  })

  it("caps the length on whole characters and marks the cut", () => {
    expect(cleanText("abcdef", 4)).toBe("abc\u2026")
    // An emoji (two UTF-16 units) is never split in half.
    expect(cleanText("ab\u{1F600}\u{1F600}\u{1F600}", 4)).toBe("ab\u{1F600}\u2026")
    expect(cleanText("abcd", 4)).toBe("abcd")
  })

  it("returns null for empty text", () => {
    expect(cleanText("   ", 10)).toBeNull()
    expect(cleanText(undefined, 10)).toBeNull()
  })
})

describe("parseLinkMeta", () => {
  it("prefers Open Graph values", () => {
    const html = `<!doctype html><html><head>
      <title>Sayfa Başlığı</title>
      <meta name="description" content="Düz açıklama.">
      <meta property="og:title" content="OG Başlık">
      <meta property="og:description" content="OG açıklama.">
      <meta property="og:image" content="https://cdn.example.com/kapak.png">
      <meta property="og:site_name" content="Örnek Blog">
    </head><body></body></html>`
    expect(parseLinkMeta(html, PAGE)).toEqual({
      title: "OG Başlık",
      description: "OG açıklama.",
      image: "https://cdn.example.com/kapak.png",
      site: "Örnek Blog",
    })
  })

  it("falls back to Twitter tags, then to the title and meta description", () => {
    const twitter = `<head><title>T</title>
      <meta name="twitter:title" content="Tweet başlığı">
      <meta name="twitter:description" content="Tweet açıklaması">
      <meta name="twitter:image:src" content="/img/a.jpg"></head>`
    expect(parseLinkMeta(twitter, PAGE)).toEqual({
      title: "Tweet başlığı",
      description: "Tweet açıklaması",
      image: "https://www.example.com/img/a.jpg",
      site: null,
    })

    const plain = `<head><title>Sadece başlık</title><meta name="description" content="Sadece açıklama."></head>`
    expect(parseLinkMeta(plain, PAGE)).toEqual({
      title: "Sadece başlık",
      description: "Sadece açıklama.",
      image: null,
      site: null,
    })
  })

  it("reads any attribute order, quoting and letter case", () => {
    const html = `<HEAD>
      <META CONTENT='Ters sıra' PROPERTY='OG:TITLE'>
      <meta
        content=Tırnaksız
        name=description
      />
      <meta content="https://cdn.example.com/x.png" property="og:image" data-extra>
    </HEAD>`
    expect(parseLinkMeta(html, PAGE)).toMatchObject({
      title: "Ters sıra",
      description: "Tırnaksız",
      image: "https://cdn.example.com/x.png",
    })
  })

  it("accepts og keys in the name attribute", () => {
    const html = `<meta name="og:title" content="İsimle">`
    expect(parseLinkMeta(html, PAGE).title).toBe("İsimle")
  })

  it("decodes entities and collapses whitespace in values and the title", () => {
    const html = `<title>
        Kedi &amp; K&ouml;pek
        Rehberi </title>
      <meta property="og:description" content="Bir &quot;rehber&quot;&#46;   Yeni&#x0A;satır.">`
    expect(parseLinkMeta(html, PAGE)).toMatchObject({
      title: "Kedi & Köpek Rehberi",
      description: 'Bir "rehber". Yeni satır.',
    })
  })

  it("caps title and description lengths", () => {
    const html = `<meta property="og:title" content="${"a".repeat(500)}">
      <meta property="og:description" content="${"b".repeat(900)}">`
    const meta = parseLinkMeta(html, PAGE)
    expect(Array.from(meta.title ?? "")).toHaveLength(200)
    expect(Array.from(meta.description ?? "")).toHaveLength(300)
  })

  it("ignores tags inside comments, scripts and styles", () => {
    const html = `<head>
      <!-- <meta property="og:title" content="Yorum"> -->
      <script>var s = '<meta property="og:title" content="Betik">'; </script>
      <style>/* <title>Stil</title> */</style>
      <meta property="og:title" content="Gerçek">
    </head>`
    expect(parseLinkMeta(html, PAGE).title).toBe("Gerçek")
  })

  it("stops at the body", () => {
    const html = `<head><title>Baş</title></head><body>
      <meta property="og:title" content="Gövdede">`
    expect(parseLinkMeta(html, PAGE).title).toBe("Baş")
  })

  it("keeps the first value of a repeated tag", () => {
    const html = `<meta property="og:image" content="https://a.example.com/1.png">
      <meta property="og:image" content="https://a.example.com/2.png">`
    expect(parseLinkMeta(html, PAGE).image).toBe("https://a.example.com/1.png")
  })

  it("resolves a relative image against the base element and the page", () => {
    expect(
      parseLinkMeta(`<meta property="og:image" content="kapak.png">`, PAGE).image
    ).toBe("https://www.example.com/blog/kapak.png")
    expect(
      parseLinkMeta(`<meta property="og:image" content="//cdn.example.com/k.png">`, PAGE).image
    ).toBe("https://cdn.example.com/k.png")
    expect(
      parseLinkMeta(
        `<base href="https://static.example.com/assets/"><meta property="og:image" content="k.png">`,
        PAGE
      ).image
    ).toBe("https://static.example.com/assets/k.png")
  })

  it("drops images that are not public http or https", () => {
    for (const content of [
      "javascript:alert(1)",
      "data:image/png;base64,AAAA",
      "http://127.0.0.1/a.png",
      "http://192.168.0.10/a.png",
      "http://localhost/a.png",
      "ftp://example.com/a.png",
    ]) {
      const html = `<meta property="og:image" content="${content}">`
      expect(parseLinkMeta(html, PAGE).image, content).toBeNull()
    }
  })

  it("uses a secure image or the twitter image when og:image is unusable", () => {
    const html = `<meta property="og:image" content="javascript:x">
      <meta property="og:image:secure_url" content="https://cdn.example.com/s.png">`
    expect(parseLinkMeta(html, PAGE).image).toBe("https://cdn.example.com/s.png")
  })

  it("returns nulls for a page without metadata or for garbage", () => {
    const empty = { title: null, description: null, image: null, site: null }
    expect(parseLinkMeta("", PAGE)).toEqual(empty)
    expect(parseLinkMeta("<<<>>> <meta <title", PAGE)).toEqual(empty)
    expect(parseLinkMeta("<title></title><meta property='og:title' content='   '>", PAGE)).toEqual(
      empty
    )
  })

  it("handles an unterminated title and attribute", () => {
    expect(parseLinkMeta("<title>Yarım kalan", PAGE).title).toBe("Yarım kalan")
    expect(parseLinkMeta(`<meta property="og:title" content="kapanmayan`, PAGE).title).toBeNull()
  })

  it("stays fast on huge or hostile input", () => {
    const huge =
      "<head>" +
      "<meta a=".repeat(20_000) +
      "<!--".repeat(10_000) +
      " x".repeat(200_000) +
      `<meta property="og:title" content="Son">`
    const started = Date.now()
    parseLinkMeta(huge, PAGE)
    parseLinkMeta("<".repeat(500_000), PAGE)
    parseLinkMeta(`<meta content="${"x".repeat(500_000)}`, PAGE)
    expect(Date.now() - started).toBeLessThan(1500)
  })
})
