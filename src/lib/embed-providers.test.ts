import { describe, it, expect } from "vitest"
import config from "../../next.config"
import {
  EMBED_FRAME_ORIGINS,
  embedPageUrl,
  embedSrc,
  normalizeEmbedRef,
  parseEmbedInput,
  type EmbedRef,
} from "./embed-providers"

const YT = "dQw4w9WgXcQ"
const PB =
  "!1m18!1m12!1m3!1d3010.27!2d28.9784!3d41.0086!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x14cab9be92011c27%3A0x236e6f6d7ea3aa1f!2sAyasofya%20Camii!5e0!3m2!1str!2str!4v1700000000000!5m2!1str!2str"

const yt = (start: number | null = null): EmbedRef => ({ provider: "youtube", ref: YT, start })

describe("parseEmbedInput: YouTube", () => {
  it("reads every common address form", () => {
    for (const input of [
      `https://www.youtube.com/watch?v=${YT}`,
      `https://youtube.com/watch?feature=share&v=${YT}`,
      `https://m.youtube.com/watch?v=${YT}&list=PL123&index=2`,
      `https://music.youtube.com/watch?v=${YT}`,
      `https://youtu.be/${YT}`,
      `https://youtu.be/${YT}?si=Abc123`,
      `https://www.youtube.com/shorts/${YT}`,
      `https://www.youtube.com/embed/${YT}`,
      `https://www.youtube-nocookie.com/embed/${YT}`,
      `https://www.youtube.com/live/${YT}?feature=share`,
      `https://www.youtube.com/v/${YT}`,
      `http://www.youtube.com/watch?v=${YT}`,
      `youtube.com/watch?v=${YT}`,
      `  https://youtu.be/${YT}  `,
    ]) {
      expect(parseEmbedInput(input), input).toEqual(yt())
    }
  })

  it("keeps the start time", () => {
    expect(parseEmbedInput(`https://youtu.be/${YT}?t=42`)).toEqual(yt(42))
    expect(parseEmbedInput(`https://www.youtube.com/watch?v=${YT}&t=1m30s`)).toEqual(yt(90))
    expect(parseEmbedInput(`https://www.youtube.com/watch?v=${YT}&t=90s`)).toEqual(yt(90))
    expect(parseEmbedInput(`https://www.youtube.com/watch?v=${YT}#t=1h2m3s`)).toEqual(yt(3723))
    expect(parseEmbedInput(`https://www.youtube.com/embed/${YT}?start=10`)).toEqual(yt(10))
    expect(parseEmbedInput(`https://www.youtube.com/watch?v=${YT}&t=abc`)).toEqual(yt())
    expect(parseEmbedInput(`https://www.youtube.com/watch?v=${YT}&t=0`)).toEqual(yt())
    expect(parseEmbedInput(`https://www.youtube.com/watch?v=${YT}&t=99999999`)).toEqual(yt())
  })

  it("takes the address out of a pasted iframe snippet", () => {
    const snippet = `<iframe width="560" height="315" src="https://www.youtube.com/embed/${YT}?si=x&amp;start=5" title="YouTube video player" frameborder="0" allow="accelerometer; autoplay" allowfullscreen></iframe>`
    expect(parseEmbedInput(snippet)).toEqual(yt(5))
    expect(parseEmbedInput(`<IFRAME SRC='https://youtu.be/${YT}'></IFRAME>`)).toEqual(yt())
  })

  it("refuses look-alikes, other pages and malformed ids", () => {
    for (const input of [
      "https://www.youtube.com/watch?v=short",
      `https://www.youtube.com/watch?v=${YT}x`,
      `https://www.youtube.com/watch?v=${YT.slice(0, 10)}"`,
      `https://www.youtube.com/watch?v=${YT}"><script>alert(1)</script>`,
      "https://www.youtube.com/@kanal",
      "https://www.youtube.com/playlist?list=PL123",
      "https://www.youtube.com/",
      `https://evil.example.com/watch?v=${YT}`,
      `https://youtube.com.evil.example.com/watch?v=${YT}`,
      `https://evilyoutube.com/watch?v=${YT}`,
      `https://www.youtube.com:8443/watch?v=${YT}`,
      `https://user@www.youtube.com/watch?v=${YT}`,
      `javascript:alert('${YT}')`,
      `ftp://youtu.be/${YT}`,
      `https://youtu.be/${YT}/extra`,
      "",
      "dQw4w9WgXcQ",
    ]) {
      expect(parseEmbedInput(input), input).toBeNull()
    }
  })
})

describe("parseEmbedInput: Vimeo", () => {
  it("reads public, unlisted, channel and player addresses", () => {
    const vimeo = (ref: string, start: number | null = null) => ({ provider: "vimeo", ref, start })
    expect(parseEmbedInput("https://vimeo.com/76979871")).toEqual(vimeo("76979871"))
    expect(parseEmbedInput("https://www.vimeo.com/76979871#t=30s")).toEqual(vimeo("76979871", 30))
    expect(parseEmbedInput("https://vimeo.com/76979871/8272103f6e")).toEqual(
      vimeo("76979871/8272103f6e")
    )
    expect(parseEmbedInput("https://player.vimeo.com/video/76979871?h=8272103F6E&badge=0")).toEqual(
      vimeo("76979871/8272103f6e")
    )
    expect(parseEmbedInput("https://vimeo.com/channels/staffpicks/76979871")).toEqual(
      vimeo("76979871")
    )
    expect(parseEmbedInput("https://vimeo.com/groups/motion/videos/76979871")).toEqual(
      vimeo("76979871")
    )
    expect(parseEmbedInput("https://vimeo.com/showcase/1234/video/76979871")).toEqual(
      vimeo("76979871")
    )
    expect(
      parseEmbedInput(
        `<iframe src="https://player.vimeo.com/video/76979871?h=abc123def0&amp;title=0" width="640"></iframe>`
      )
    ).toEqual(vimeo("76979871/abc123def0"))
  })

  it("refuses other Vimeo pages and malformed values", () => {
    for (const input of [
      "https://vimeo.com/about",
      "https://vimeo.com/user123",
      "https://vimeo.com/76979871/not-a-hash",
      "https://vimeo.com/1234567890123456",
      "https://player.vimeo.com/video/abc",
      "https://notvimeo.com/76979871",
      "https://vimeo.com.evil.example.com/76979871",
    ]) {
      expect(parseEmbedInput(input), input).toBeNull()
    }
  })
})

describe("parseEmbedInput: Google Maps", () => {
  it("reads an embed address and the embed snippet", () => {
    const expected = { provider: "googleMaps", ref: PB, start: null }
    expect(parseEmbedInput(`https://www.google.com/maps/embed?pb=${PB}`)).toEqual(expected)
    expect(
      parseEmbedInput(
        `<iframe src="https://www.google.com/maps/embed?pb=${PB}" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`
      )
    ).toEqual(expected)
  })

  it("refuses share links and anything that is not a plain pb embed", () => {
    for (const input of [
      "https://www.google.com/maps/place/Ayasofya/@41.0086,28.9802,17z",
      "https://maps.app.goo.gl/abcdEFGH",
      "https://goo.gl/maps/abcd",
      "https://www.google.com/maps/embed?pb=",
      "https://www.google.com/maps/embed/v1/place?key=KEY&q=Ayasofya",
      `https://www.google.com/maps/embed?pb=${PB}"onload="alert(1)`,
      `https://www.google.com/maps/embed?pb=!1m2<script>`,
      `https://www.google.com/maps/embed?pb=!1m2%zz`,
      `https://www.google.com/maps/embed?pb=nobang`,
      `https://www.google.com/search?pb=${PB}`,
      `https://evil.example.com/maps/embed?pb=${PB}`,
      `https://www.google.com.evil.example.com/maps/embed?pb=${PB}`,
      `https://www.google.com/maps/embed?pb=!${"1m2".repeat(2000)}`,
    ]) {
      expect(parseEmbedInput(input), input).toBeNull()
    }
  })
})

describe("parseEmbedInput: OpenStreetMap", () => {
  it("turns a map link into a box around its centre", () => {
    const result = parseEmbedInput("https://www.openstreetmap.org/#map=15/41.0082/28.9784")
    expect(result?.provider).toBe("openStreetMap")
    const [minLon, minLat, maxLon, maxLat] = result!.ref.split(",").map(Number)
    expect(minLon).toBeLessThan(28.9784)
    expect(maxLon).toBeGreaterThan(28.9784)
    expect(minLat).toBeLessThan(41.0082)
    expect(maxLat).toBeGreaterThan(41.0082)
    // Roughly a 4:3 frame at zoom 15.
    expect(maxLon - minLon).toBeGreaterThan(0.01)
    expect(maxLon - minLon).toBeLessThan(0.05)
  })

  it("keeps a marker", () => {
    const result = parseEmbedInput(
      "https://www.openstreetmap.org/?mlat=41.0082&mlon=28.9784#map=15/41.0082/28.9784&layers=H"
    )
    expect(result?.ref).toMatch(/;41\.0082,28\.9784$/)
  })

  it("reads an embed address", () => {
    expect(
      parseEmbedInput(
        "https://www.openstreetmap.org/export/embed.html?bbox=28.97%2C41.00%2C28.99%2C41.02&layer=mapnik&marker=41.01%2C28.98"
      )
    ).toEqual({ provider: "openStreetMap", ref: "28.97,41,28.99,41.02;41.01,28.98", start: null })
  })

  it("refuses out-of-range and malformed maps", () => {
    for (const input of [
      "https://www.openstreetmap.org/#map=25/41/29",
      "https://www.openstreetmap.org/#map=10/95/29",
      "https://www.openstreetmap.org/#map=10/41/200",
      "https://www.openstreetmap.org/#map=abc",
      "https://www.openstreetmap.org/way/123",
      "https://www.openstreetmap.org/export/embed.html?bbox=29,41,28,42",
      "https://www.openstreetmap.org/export/embed.html?bbox=1,2,3",
      "https://www.openstreetmap.org/export/embed.html?bbox=a,b,c,d",
      "https://evil.example.com/#map=15/41/29",
    ]) {
      expect(parseEmbedInput(input), input).toBeNull()
    }
  })
})

describe("embedSrc", () => {
  it("builds frame addresses only on the allowed origins", () => {
    expect(embedSrc(yt())).toBe(`https://www.youtube-nocookie.com/embed/${YT}`)
    expect(embedSrc(yt(90))).toBe(`https://www.youtube-nocookie.com/embed/${YT}?start=90`)
    expect(embedSrc({ provider: "vimeo", ref: "76979871", start: null })).toBe(
      "https://player.vimeo.com/video/76979871?dnt=1"
    )
    expect(embedSrc({ provider: "vimeo", ref: "76979871/8272103f6e", start: 30 })).toBe(
      "https://player.vimeo.com/video/76979871?dnt=1&h=8272103f6e#t=30s"
    )
    expect(embedSrc({ provider: "googleMaps", ref: PB, start: null })).toBe(
      `https://www.google.com/maps/embed?pb=${PB}`
    )
    expect(
      embedSrc({ provider: "openStreetMap", ref: "28.97,41,28.99,41.02;41.01,28.98", start: null })
    ).toBe(
      "https://www.openstreetmap.org/export/embed.html?bbox=28.97%2C41%2C28.99%2C41.02&layer=mapnik&marker=41.01%2C28.98"
    )

    for (const ref of [
      yt(),
      { provider: "vimeo", ref: "1", start: null },
      { provider: "googleMaps", ref: PB, start: null },
      { provider: "openStreetMap", ref: "1,2,3,4", start: null },
    ] as EmbedRef[]) {
      const origin = new URL(embedSrc(ref)!).origin
      expect(EMBED_FRAME_ORIGINS).toContain(origin)
    }
  })

  it("drops a start time it cannot use", () => {
    for (const start of [-5, 1.5, "1; drop", 10_000_000, NaN]) {
      expect(embedSrc({ provider: "youtube", ref: YT, start } as unknown as EmbedRef)).toBe(
        `https://www.youtube-nocookie.com/embed/${YT}`
      )
    }
  })

  it("renders nothing for stored values it does not trust", () => {
    for (const value of [
      { provider: "youtube", ref: "javascript:alert(1)", start: null },
      { provider: "youtube", ref: `${YT}?autoplay=1`, start: null },
      { provider: "youtube", ref: `../${YT}`, start: null },
      { provider: "vimeo", ref: "123/../../evil", start: null },
      { provider: "googleMaps", ref: `${PB}&q=x`, start: null },
      { provider: "googleMaps", ref: `${PB}#x`, start: null },
      { provider: "openStreetMap", ref: "1,2,3,4&x=1", start: null },
      { provider: "openStreetMap", ref: "1,2,3,4;91,0", start: null },
      { provider: "evil", ref: "https://evil.example.com/", start: null },
      { provider: "__proto__", ref: YT, start: null },
      { provider: "toString", ref: YT, start: null },
      { provider: null, ref: null, start: null },
    ]) {
      expect(embedSrc(value as unknown as EmbedRef), JSON.stringify(value)).toBeNull()
    }
  })
})

describe("normalizeEmbedRef", () => {
  it("accepts valid stored values and cleans the start time", () => {
    expect(normalizeEmbedRef({ provider: "youtube", ref: YT, start: "12" })).toEqual(yt(12))
    expect(normalizeEmbedRef({ provider: "youtube", ref: YT })).toEqual(yt())
    expect(normalizeEmbedRef({ provider: "googleMaps", ref: PB, start: 5 })).toEqual({
      provider: "googleMaps",
      ref: PB,
      start: null,
    })
  })

  it("refuses anything else", () => {
    expect(normalizeEmbedRef({ provider: "youtube", ref: "x" })).toBeNull()
    expect(normalizeEmbedRef(null)).toBeNull()
    expect(normalizeEmbedRef("youtube")).toBeNull()
  })
})

describe("embedPageUrl", () => {
  it("links to the original page", () => {
    expect(embedPageUrl(yt())).toBe(`https://www.youtube.com/watch?v=${YT}`)
    expect(embedPageUrl(yt(90))).toBe(`https://www.youtube.com/watch?v=${YT}&t=90s`)
    expect(embedPageUrl({ provider: "vimeo", ref: "76979871/8272103f6e", start: 30 })).toBe(
      "https://vimeo.com/76979871/8272103f6e#t=30s"
    )
    expect(embedPageUrl({ provider: "googleMaps", ref: PB, start: null })).toBe(
      `https://www.google.com/maps/embed?pb=${PB}`
    )
    expect(
      embedPageUrl({ provider: "openStreetMap", ref: "28.97,41,28.99,41.02;41.01,28.98", start: null })
    ).toMatch(/^https:\/\/www\.openstreetmap\.org\/\?mlat=41\.01&mlon=28\.98#map=\d+\/41\.01\/28\.98$/)
    expect(embedPageUrl({ provider: "evil", ref: "x", start: null } as unknown as EmbedRef)).toBeNull()
  })
})

describe("Content-Security-Policy", () => {
  it("allows frames from exactly the embed origins and keeps framing forbidden", async () => {
    const rules = await config.headers!()
    const csp = rules[0].headers.find((h) => h.key === "Content-Security-Policy")!.value
    const directives = csp.split(";").map((d) => d.trim())
    expect(directives).toContain("frame-ancestors 'none'")
    const frameSrc = directives.find((d) => d.startsWith("frame-src "))
    expect(frameSrc?.split(/\s+/).slice(1).sort()).toEqual([...EMBED_FRAME_ORIGINS].sort())
  })
})
