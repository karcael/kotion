import { describe, it, expect } from "vitest"
import {
  PREVIEW_HEADERS,
  createPreviewSlots,
  decodeHtml,
  fetchLinkPreview,
  type PinnedRequest,
  type PreviewNetwork,
  type RemoteResponse,
  type ResolvedAddress,
} from "./fetch-preview"

const encoder = new TextEncoder()

interface FakePage {
  status?: number
  headers?: Record<string, string>
  /** Body chunks; strings are UTF-8 encoded. */
  body?: (string | Uint8Array)[]
  /** Never answers (to test the time limit). */
  hang?: boolean
  /** Fails like a refused connection. */
  fail?: boolean
}

interface FakeNetworkLog {
  lookups: string[]
  requests: PinnedRequest[]
  closed: number
  chunksRead: number
}

/**
 * A network without sockets: DNS answers and pages come from tables, and
 * every call is recorded.
 */
function fakeNetwork(
  dns: Record<string, string[] | "fail" | "hang">,
  pages: Record<string, FakePage>
): { network: PreviewNetwork; log: FakeNetworkLog } {
  const log: FakeNetworkLog = { lookups: [], requests: [], closed: 0, chunksRead: 0 }
  const network: PreviewNetwork = {
    lookup(hostname) {
      log.lookups.push(hostname)
      const answer = dns[hostname]
      if (answer === "hang") return new Promise(() => {})
      if (!answer || answer === "fail") return Promise.reject(new Error("ENOTFOUND"))
      return Promise.resolve(
        answer.map<ResolvedAddress>((address) => ({
          address,
          family: address.includes(":") ? 6 : 4,
        }))
      )
    },
    request(request) {
      log.requests.push(request)
      const page = pages[request.url.href]
      if (!page || page.fail) return Promise.reject(new Error("ECONNREFUSED 10.0.0.5:443"))
      if (page.hang) return new Promise(() => {})
      const chunks = (page.body ?? []).map((c) => (typeof c === "string" ? encoder.encode(c) : c))
      const response: RemoteResponse = {
        status: page.status ?? 200,
        headers: { "content-type": "text/html; charset=utf-8", ...page.headers },
        body: (async function* () {
          for (const chunk of chunks) {
            log.chunksRead++
            yield chunk
          }
        })(),
        close: () => {
          log.closed++
        },
      }
      return Promise.resolve(response)
    },
  }
  return { network, log }
}

const PUBLIC_A = "93.184.216.34"
const PUBLIC_B = "151.101.1.69"
const PAGE_HTML = `<html><head><title>Örnek Sayfa</title>
  <meta property="og:description" content="Açıklama.">
  <meta property="og:image" content="/kapak.png"></head><body>Gövde</body></html>`

describe("fetchLinkPreview", () => {
  it("reads the card values of a public page", async () => {
    const { network, log } = fakeNetwork(
      { "www.example.com": [PUBLIC_A] },
      { "https://www.example.com/yazi": { body: [PAGE_HTML] } }
    )
    const result = await fetchLinkPreview("https://www.example.com/yazi", { network })
    expect(result).toEqual({
      status: "ok",
      url: "https://www.example.com/yazi",
      meta: {
        title: "Örnek Sayfa",
        description: "Açıklama.",
        image: "https://www.example.com/kapak.png",
        site: null,
      },
    })
    expect(log.requests).toHaveLength(1)
    expect(log.closed).toBe(1)
  })

  it("connects to the address it validated (no second DNS answer)", async () => {
    const { network, log } = fakeNetwork(
      { "www.example.com": [PUBLIC_A, PUBLIC_B] },
      { "https://www.example.com/": { body: [PAGE_HTML] } }
    )
    await fetchLinkPreview("https://www.example.com/", { network })
    expect(log.lookups).toEqual(["www.example.com"])
    expect(log.requests[0].address).toEqual({ address: PUBLIC_A, family: 4 })
    expect(log.requests[0].url.hostname).toBe("www.example.com")
  })

  it("sends only generic headers", async () => {
    const { network, log } = fakeNetwork(
      { "www.example.com": [PUBLIC_A] },
      { "https://www.example.com/": { body: [PAGE_HTML] } }
    )
    await fetchLinkPreview("https://www.example.com/", { network })
    const headers = log.requests[0].headers
    expect(headers).toEqual(PREVIEW_HEADERS)
    const names = Object.keys(headers).map((h) => h.toLowerCase())
    expect(names).not.toContain("cookie")
    expect(names).not.toContain("authorization")
    expect(headers["user-agent"]).not.toMatch(/kotion|@|http/i)
    expect(headers["accept-encoding"]).toBe("identity")
  })

  it("does not resolve a public IP literal and connects to it", async () => {
    const { network, log } = fakeNetwork({}, { "http://93.184.216.34/": { body: [PAGE_HTML] } })
    const result = await fetchLinkPreview("http://93.184.216.34/", { network })
    expect(result.status).toBe("ok")
    expect(log.lookups).toEqual([])
    expect(log.requests[0].address).toEqual({ address: PUBLIC_A, family: 4 })
  })

  it("refuses addresses the URL rules reject, without any network use", async () => {
    const { network, log } = fakeNetwork({}, {})
    for (const url of [
      "ftp://example.com/",
      "http://localhost/",
      "http://127.0.0.1/",
      "http://[::1]/",
      "http://169.254.169.254/latest/meta-data/",
      "https://example.com:8443/",
      "https://user:pass@example.com/",
      "javascript:alert(1)",
      "nonsense",
    ]) {
      expect(await fetchLinkPreview(url, { network }), url).toEqual({ status: "refused" })
    }
    expect(log.lookups).toEqual([])
    expect(log.requests).toEqual([])
  })

  it("does not connect when any resolved address is private", async () => {
    const { network, log } = fakeNetwork(
      {
        "rebind.example.com": [PUBLIC_A, "127.0.0.1"],
        "inside.example.com": ["10.0.0.7"],
        "mapped.example.com": ["::ffff:192.168.1.1"],
        "meta.example.com": ["169.254.169.254"],
      },
      {}
    )
    for (const host of ["rebind", "inside", "mapped", "meta"]) {
      const result = await fetchLinkPreview(`https://${host}.example.com/`, { network })
      expect(result, host).toMatchObject({ status: "unreadable", reason: "address" })
    }
    expect(log.requests).toEqual([])
  })

  it("treats DNS failures and empty answers as unreadable", async () => {
    const { network } = fakeNetwork({ "empty.example.com": [], "gone.example.com": "fail" }, {})
    expect(await fetchLinkPreview("https://gone.example.com/", { network })).toMatchObject({
      status: "unreadable",
      reason: "dns",
      url: "https://gone.example.com/",
    })
    expect(await fetchLinkPreview("https://empty.example.com/", { network })).toMatchObject({
      status: "unreadable",
      reason: "dns",
    })
  })

  it("follows up to three redirects and validates every hop", async () => {
    const { network, log } = fakeNetwork(
      { "a.example.com": [PUBLIC_A], "b.example.com": [PUBLIC_B] },
      {
        "http://a.example.com/": { status: 301, headers: { location: "https://a.example.com/" } },
        "https://a.example.com/": { status: 302, headers: { location: "/tr/" } },
        "https://a.example.com/tr/": {
          status: 307,
          headers: { location: "https://b.example.com/son/sayfa" },
        },
        "https://b.example.com/son/sayfa": { body: [`<meta property="og:image" content="k.png">`] },
      }
    )
    const result = await fetchLinkPreview("http://a.example.com/", { network })
    expect(result).toMatchObject({
      status: "ok",
      // The card keeps the address the user gave.
      url: "http://a.example.com/",
      // Relative pictures resolve against the final page.
      meta: { image: "https://b.example.com/son/k.png" },
    })
    expect(log.requests.map((r) => r.url.href)).toEqual([
      "http://a.example.com/",
      "https://a.example.com/",
      "https://a.example.com/tr/",
      "https://b.example.com/son/sayfa",
    ])
    expect(log.requests[3].address.address).toBe(PUBLIC_B)
    expect(log.closed).toBe(4)
  })

  it("stops after three redirects", async () => {
    const pages: Record<string, FakePage> = {}
    for (let i = 0; i < 5; i++) {
      pages[`https://loop.example.com/${i}`] = {
        status: 302,
        headers: { location: `/${i + 1}` },
      }
    }
    const { network, log } = fakeNetwork({ "loop.example.com": [PUBLIC_A] }, pages)
    const result = await fetchLinkPreview("https://loop.example.com/0", { network })
    expect(result).toMatchObject({ status: "unreadable", reason: "redirects" })
    expect(log.requests).toHaveLength(4)
  })

  it("refuses redirects to private, local or odd addresses without requesting them", async () => {
    const targets = [
      "http://169.254.169.254/latest/meta-data/",
      "http://127.0.0.1:8080/",
      "http://localhost/",
      "http://[::1]/",
      "https://inside.example.com/",
      "file:///etc/passwd",
      "https://example.org:8443/",
      "https://user:pw@example.org/",
    ]
    for (const location of targets) {
      const { network, log } = fakeNetwork(
        { "start.example.com": [PUBLIC_A], "inside.example.com": ["192.168.0.2"] },
        { "https://start.example.com/": { status: 302, headers: { location } } }
      )
      const result = await fetchLinkPreview("https://start.example.com/", { network })
      expect(result.status, location).toBe("unreadable")
      expect(log.requests, location).toHaveLength(1)
    }
  })

  it("treats a redirect without a location as unreadable", async () => {
    const { network } = fakeNetwork(
      { "a.example.com": [PUBLIC_A] },
      { "https://a.example.com/": { status: 301 } }
    )
    expect(await fetchLinkPreview("https://a.example.com/", { network })).toMatchObject({
      status: "unreadable",
    })
  })

  it("accepts only HTML", async () => {
    const accepted = ["text/html", "TEXT/HTML; charset=UTF-8", "application/xhtml+xml"]
    const refused = ["application/json", "image/png", "text/plain", "", "text/htmlx"]
    for (const type of [...accepted, ...refused]) {
      const { network } = fakeNetwork(
        { "a.example.com": [PUBLIC_A] },
        { "https://a.example.com/": { headers: { "content-type": type }, body: [PAGE_HTML] } }
      )
      const result = await fetchLinkPreview("https://a.example.com/", { network })
      expect(result.status, type).toBe(accepted.includes(type) ? "ok" : "unreadable")
    }
  })

  it("refuses compressed bodies it did not ask for", async () => {
    const { network } = fakeNetwork(
      { "a.example.com": [PUBLIC_A] },
      {
        "https://a.example.com/": { headers: { "content-encoding": "gzip" }, body: [PAGE_HTML] },
      }
    )
    expect(await fetchLinkPreview("https://a.example.com/", { network })).toMatchObject({
      status: "unreadable",
      reason: "encoding",
    })
  })

  it("treats error statuses as unreadable", async () => {
    for (const status of [404, 500, 403, 304, 100]) {
      const { network } = fakeNetwork(
        { "a.example.com": [PUBLIC_A] },
        { "https://a.example.com/": { status, body: [PAGE_HTML] } }
      )
      expect(await fetchLinkPreview("https://a.example.com/", { network }), String(status))
        .toMatchObject({ status: "unreadable", reason: "status" })
    }
  })

  it("reads at most the byte limit and then closes the connection", async () => {
    const chunk = encoder.encode(`<!-- ${"x".repeat(1000)} -->`)
    const body = [`<head><title>Uzun</title>`, ...Array.from({ length: 2000 }, () => chunk)]
    const { network, log } = fakeNetwork(
      { "big.example.com": [PUBLIC_A] },
      { "https://big.example.com/": { body } }
    )
    const result = await fetchLinkPreview("https://big.example.com/", {
      network,
      maxBytes: 16 * 1024,
    })
    expect(result).toMatchObject({ status: "ok", meta: { title: "Uzun" } })
    expect(log.chunksRead).toBeLessThan(20)
    expect(log.closed).toBe(1)
  })

  it("stops reading once the head has ended", async () => {
    const body = [
      "<html><head><title>Kısa</title></head>",
      ...Array.from({ length: 100 }, () => "<p>gövde</p>"),
    ]
    const { network, log } = fakeNetwork(
      { "a.example.com": [PUBLIC_A] },
      { "https://a.example.com/": { body } }
    )
    const result = await fetchLinkPreview("https://a.example.com/", { network })
    expect(result).toMatchObject({ status: "ok", meta: { title: "Kısa" } })
    expect(log.chunksRead).toBe(1)
  })

  it("gives up after the time limit, wherever it hangs", async () => {
    const { network } = fakeNetwork(
      { "dns.example.com": "hang", "slow.example.com": [PUBLIC_A] },
      { "https://slow.example.com/": { hang: true } }
    )
    for (const url of ["https://dns.example.com/", "https://slow.example.com/"]) {
      const started = Date.now()
      const result = await fetchLinkPreview(url, { network, timeoutMs: 50 })
      expect(result, url).toMatchObject({ status: "unreadable", reason: "timeout" })
      expect(Date.now() - started).toBeLessThan(1000)
    }

    // A body that stalls after the first chunk.
    const stalled: PreviewNetwork = {
      lookup: async () => [{ address: PUBLIC_A, family: 4 }],
      request: async (request) => {
        expect(request.signal.aborted).toBe(false)
        return {
          status: 200,
          headers: { "content-type": "text/html" },
          body: (async function* () {
            yield encoder.encode("<title>Yarım")
            await new Promise(() => {})
          })(),
          close: () => {},
        }
      },
    }
    expect(
      await fetchLinkPreview("https://stall.example.com/", { network: stalled, timeoutMs: 50 })
    ).toMatchObject({ status: "unreadable", reason: "timeout" })
  })

  it("aborts the request signal when the time is up", async () => {
    let seen: AbortSignal | null = null
    const network: PreviewNetwork = {
      lookup: async () => [{ address: PUBLIC_A, family: 4 }],
      request: (request) => {
        seen = request.signal
        return new Promise(() => {})
      },
    }
    await fetchLinkPreview("https://a.example.com/", { network, timeoutMs: 30 })
    expect(seen).not.toBeNull()
    expect(seen!.aborted).toBe(true)
  })

  it("hides connection errors behind a generic outcome", async () => {
    const { network } = fakeNetwork(
      { "a.example.com": [PUBLIC_A] },
      { "https://a.example.com/": { fail: true } }
    )
    const result = await fetchLinkPreview("https://a.example.com/", { network })
    expect(result).toEqual({ status: "unreadable", reason: "error", url: "https://a.example.com/" })
    expect(JSON.stringify(result)).not.toContain("10.0.0.5")
  })
})

describe("preview slots", () => {
  it("runs at most the allowed number of previews at once", async () => {
    const slots = createPreviewSlots(2)
    const { network, log } = fakeNetwork(
      { "slow.example.com": [PUBLIC_A], "www.example.com": [PUBLIC_A] },
      {
        "https://slow.example.com/": { hang: true },
        "https://www.example.com/": { body: [PAGE_HTML] },
      }
    )
    const options = { network, slots, timeoutMs: 100 }
    const first = fetchLinkPreview("https://slow.example.com/", options)
    const second = fetchLinkPreview("https://slow.example.com/", options)

    // Both slots are taken: the third is answered at once, like a page that
    // cannot be read, without touching the network.
    const lookups = log.lookups.length
    expect(await fetchLinkPreview("https://www.example.com/", options)).toEqual({
      status: "unreadable",
      reason: "busy",
      url: "https://www.example.com/",
    })
    expect(log.lookups).toHaveLength(lookups)

    // Refused addresses never take a slot.
    expect(await fetchLinkPreview("http://127.0.0.1/", options)).toEqual({ status: "refused" })

    // Finished previews give their slots back, also after a time-out.
    await Promise.all([first, second])
    expect(await fetchLinkPreview("https://www.example.com/", options)).toMatchObject({
      status: "ok",
    })
  })

  it("gives the slot back when a preview fails", async () => {
    const slots = createPreviewSlots(1)
    const { network } = fakeNetwork(
      { "www.example.com": [PUBLIC_A] },
      {
        "https://www.example.com/hata": { fail: true },
        "https://www.example.com/": { body: [PAGE_HTML] },
      }
    )
    await fetchLinkPreview("https://www.example.com/hata", { network, slots })
    expect(await fetchLinkPreview("https://www.example.com/", { network, slots })).toMatchObject({
      status: "ok",
    })
  })

  it("does not count a slot twice", () => {
    const slots = createPreviewSlots(1)
    const release = slots.tryTake()
    expect(release).not.toBeNull()
    expect(slots.tryTake()).toBeNull()
    release!()
    release!()
    const again = slots.tryTake()
    expect(again).not.toBeNull()
    expect(slots.tryTake()).toBeNull()
  })
})

describe("decodeHtml", () => {
  it("uses the charset from the header", () => {
    // "Şişli" in windows-1254.
    const bytes = new Uint8Array([0xde, 0x69, 0xfe, 0x6c, 0x69])
    expect(decodeHtml(bytes, "text/html; charset=windows-1254")).toBe("Şişli")
    expect(decodeHtml(bytes, 'text/html; charset="ISO-8859-9"')).toBe("Şişli")
  })

  it("falls back to the meta charset, then to UTF-8", () => {
    const head = encoder.encode('<meta charset="windows-1254"><title>')
    const bytes = new Uint8Array([...head, 0xde, 0x69, 0xfe, 0x6c, 0x69])
    expect(decodeHtml(bytes, "text/html")).toContain("Şişli")

    const httpEquiv = encoder.encode(
      '<meta http-equiv="Content-Type" content="text/html; charset=iso-8859-9">'
    )
    expect(decodeHtml(new Uint8Array([...httpEquiv, 0xfe]), undefined)).toContain("ş")

    expect(decodeHtml(encoder.encode("Çağrı"), "text/html")).toBe("Çağrı")
  })

  it("ignores unknown charsets and a byte order mark", () => {
    expect(decodeHtml(encoder.encode("Çay"), "text/html; charset=bogus-charset")).toBe("Çay")
    expect(decodeHtml(new Uint8Array([0xef, 0xbb, 0xbf, ...encoder.encode("Su")]), "text/html")).toBe(
      "Su"
    )
  })
})
