import { afterAll, beforeAll, describe, it, expect } from "vitest"
import dgram from "node:dgram"
import { Resolver } from "node:dns/promises"
import http from "node:http"
import type { AddressInfo } from "node:net"
import { createNodeNetwork, nodeNetwork, resolveHost, type DnsResolver } from "./node-network"
import { PREVIEW_HEADERS } from "./fetch-preview"

// Only a server on this machine is used; nothing leaves it.
let server: http.Server
let port = 0
const seen: { host?: string; url?: string; headers?: http.IncomingHttpHeaders }[] = []

beforeAll(async () => {
  server = http.createServer((req, res) => {
    seen.push({ host: req.headers.host, url: req.url, headers: req.headers })
    if (req.url === "/endless") {
      res.writeHead(200, { "content-type": "text/html" })
      const timer = setInterval(() => res.write("<p>".repeat(1000)), 5)
      res.on("close", () => clearInterval(timer))
      return
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" })
    res.end("<title>Yerel</title>")
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  port = (server.address() as AddressInfo).port
})

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve))
})

async function readAll(body: AsyncIterable<Uint8Array>): Promise<string> {
  const decoder = new TextDecoder()
  let text = ""
  for await (const chunk of body) text += decoder.decode(chunk, { stream: true })
  return text
}

describe("nodeNetwork.request", () => {
  it("connects to the pinned address, not to what the name resolves to", async () => {
    // The name does not exist; only the pinned address can make this work.
    const url = new URL(`http://pinned.example.invalid:${port}/yol?q=1`)
    const response = await nodeNetwork.request({
      url,
      address: { address: "127.0.0.1", family: 4 },
      headers: { ...PREVIEW_HEADERS },
      signal: new AbortController().signal,
    })
    expect(response.status).toBe(200)
    expect(response.headers["content-type"]).toBe("text/html; charset=utf-8")
    expect(await readAll(response.body)).toBe("<title>Yerel</title>")
    response.close()

    const request = seen.at(-1)!
    expect(request.host).toBe(`pinned.example.invalid:${port}`)
    expect(request.url).toBe("/yol?q=1")
    expect(request.headers?.["user-agent"]).toBe(PREVIEW_HEADERS["user-agent"])
    expect(request.headers?.cookie).toBeUndefined()
  })

  it("stops a transfer when closed or aborted", async () => {
    const controller = new AbortController()
    const response = await nodeNetwork.request({
      url: new URL(`http://endless.example.invalid:${port}/endless`),
      address: { address: "127.0.0.1", family: 4 },
      headers: { ...PREVIEW_HEADERS },
      signal: controller.signal,
    })
    let bytes = 0
    for await (const chunk of response.body) {
      bytes += chunk.byteLength
      if (bytes > 10_000) break
    }
    response.close()
    expect(bytes).toBeGreaterThan(10_000)

    const aborted = new AbortController()
    aborted.abort()
    await expect(
      nodeNetwork.request({
        url: new URL(`http://endless.example.invalid:${port}/endless`),
        address: { address: "127.0.0.1", family: 4 },
        headers: { ...PREVIEW_HEADERS },
        signal: aborted.signal,
      })
    ).rejects.toThrow()
  })
})

/** A DNS error the way c-ares reports it. */
const dnsError = (code: string) => Object.assign(new Error(`query ${code}`), { code })

interface FakeResolverLog {
  names: string[]
  cancelled: number
}

/**
 * A resolver with answers from a table. "hang" never answers until
 * cancelled, then rejects like c-ares does.
 */
function fakeResolver(answers: {
  v4: string[] | string | "hang"
  v6: string[] | string | "hang"
}): { resolver: DnsResolver; log: FakeResolverLog } {
  const log: FakeResolverLog = { names: [], cancelled: 0 }
  const pending: ((error: Error) => void)[] = []
  const answer = (value: string[] | string | "hang", name: string) => {
    log.names.push(name)
    if (value === "hang") return new Promise<string[]>((_, reject) => pending.push(reject))
    if (typeof value === "string") return Promise.reject(dnsError(value))
    return Promise.resolve(value)
  }
  const resolver: DnsResolver = {
    resolve4: (name) => answer(answers.v4, name),
    resolve6: (name) => answer(answers.v6, name),
    cancel: () => {
      log.cancelled++
      pending.splice(0).forEach((reject) => reject(dnsError("ECANCELLED")))
    },
  }
  return { resolver, log }
}

const live = () => new AbortController().signal

describe("resolveHost", () => {
  it("asks for both families of the absolute name, IPv4 first", async () => {
    const { resolver, log } = fakeResolver({ v4: ["93.184.216.34"], v6: ["2606:2800:220:1::1"] })
    await expect(resolveHost("example.com", live(), resolver)).resolves.toEqual([
      { address: "93.184.216.34", family: 4 },
      { address: "2606:2800:220:1::1", family: 6 },
    ])
    // A closing dot keeps resolv.conf search domains out of it.
    expect(log.names).toEqual(["example.com.", "example.com."])
    await resolveHost("example.com.", live(), resolver)
    expect(log.names.at(-1)).toBe("example.com.")
  })

  it("is satisfied by one family when the other has no record", async () => {
    for (const missing of ["ENODATA", "ENOTFOUND", "ESERVFAIL", "ETIMEOUT"]) {
      const v4Only = fakeResolver({ v4: ["93.184.216.34"], v6: missing }).resolver
      await expect(resolveHost("example.com", live(), v4Only), missing).resolves.toEqual([
        { address: "93.184.216.34", family: 4 },
      ])
      const v6Only = fakeResolver({ v4: missing, v6: ["2606:2800:220:1::1"] }).resolver
      await expect(resolveHost("example.com", live(), v6Only), missing).resolves.toEqual([
        { address: "2606:2800:220:1::1", family: 6 },
      ])
    }
  })

  it("fails when neither family answers", async () => {
    const { resolver } = fakeResolver({ v4: "ENOTFOUND", v6: "ENOTFOUND" })
    await expect(resolveHost("yok.example.com", live(), resolver)).rejects.toMatchObject({
      code: "ENOTFOUND",
    })
  })

  it("cancels the queries when the signal aborts", async () => {
    const { resolver, log } = fakeResolver({ v4: "hang", v6: ["2606:2800:220:1::1"] })
    const controller = new AbortController()
    const lookup = resolveHost("example.com", controller.signal, resolver)
    controller.abort()
    // Even though one family answered: the lookup was given up.
    await expect(lookup).rejects.toThrow()
    expect(log.cancelled).toBe(1)
  })

  it("does not ask at all when the signal has already aborted", async () => {
    const { resolver, log } = fakeResolver({ v4: ["93.184.216.34"], v6: [] })
    const controller = new AbortController()
    controller.abort()
    await expect(resolveHost("example.com", controller.signal, resolver)).rejects.toThrow()
    expect(log.names).toEqual([])
  })
})

describe("nodeNetwork.lookup", () => {
  it("stops a real query as soon as the signal aborts", async () => {
    // A DNS server on this machine that never answers.
    const silent = dgram.createSocket("udp4")
    await new Promise<void>((resolve) => silent.bind(0, "127.0.0.1", resolve))
    const dnsPort = silent.address().port
    const network = createNodeNetwork({
      createResolver: () => {
        // Without the cancel this would wait 10 seconds.
        const resolver = new Resolver({ timeout: 5000, tries: 2 })
        resolver.setServers([`127.0.0.1:${dnsPort}`])
        return resolver
      },
    })
    try {
      const controller = new AbortController()
      const started = Date.now()
      const lookup = network.lookup("example.com", controller.signal)
      setTimeout(() => controller.abort(), 50)
      await expect(lookup).rejects.toThrow()
      expect(Date.now() - started).toBeLessThan(2000)
    } finally {
      silent.close()
    }
  })
})
