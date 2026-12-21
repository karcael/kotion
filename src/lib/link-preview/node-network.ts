// The real network for fetch-preview.ts, on Node's own http, https and dns
// modules (no extra dependency). Server only.
//
// Name resolution: a dns.promises.Resolver (c-ares) asks the DNS servers
// directly for A and AAAA records. Not dns.lookup: that runs getaddrinfo on
// libuv's small thread pool (4 threads by default, shared with file system
// work and crypto) and cannot be cancelled, so a few slow names could stall
// the whole server. c-ares queries run on the event loop and are cancelled
// when the preview's time is up. Names from the hosts file are not used,
// which is intended: a preview only ever needs public DNS.
//
// Pinning: the request names the host (so the Host header, TLS server name
// and certificate check use it), but the socket's `lookup` function is
// replaced with one that answers with the address fetch-preview validated.
// Node never asks DNS again for this connection, so an answer that changes
// between the check and the connection (DNS rebinding) has no effect. A new
// agent per request (`agent: false`) means no pooled socket to another
// address is ever reused.

import { Resolver } from "node:dns/promises"
import http from "node:http"
import https from "node:https"
import type { LookupFunction } from "node:net"
import type { PinnedRequest, PreviewNetwork, RemoteResponse, ResolvedAddress } from "./fetch-preview"

/** A lookup that always answers with the one validated address. */
export function pinnedLookup(pinned: ResolvedAddress): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) callback(null, [{ address: pinned.address, family: pinned.family }])
    else callback(null, pinned.address, pinned.family)
  }
}

function flattenHeaders(headers: http.IncomingHttpHeaders): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {}
  for (const [name, value] of Object.entries(headers)) {
    out[name] = Array.isArray(value) ? value.join(", ") : value
  }
  return out
}

function request({ url, address, headers, signal }: PinnedRequest): Promise<RemoteResponse> {
  return new Promise((resolve, reject) => {
    const secure = url.protocol === "https:"
    const client = secure ? https : http
    // IPv6 literals come in brackets; Node wants the bare address and adds
    // the brackets to the Host header itself.
    const host = url.hostname.startsWith("[") ? url.hostname.slice(1, -1) : url.hostname

    const req = client.request(
      {
        protocol: url.protocol,
        host,
        port: url.port || (secure ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers,
        lookup: pinnedLookup(address),
        agent: false,
        signal,
      },
      (res) => {
        // Errors after this point reach the reader through the body stream;
        // this listener only keeps an unread response from crashing the
        // process.
        res.on("error", () => {})
        resolve({
          status: res.statusCode ?? 0,
          headers: flattenHeaders(res.headers),
          body: res,
          close: () => {
            res.destroy()
            req.destroy()
          },
        })
      }
    )
    req.on("error", reject)
    req.end()
  })
}

/** The part of dns.promises.Resolver used here, so tests can stand in. */
export interface DnsResolver {
  resolve4: (hostname: string) => Promise<string[]>
  resolve6: (hostname: string) => Promise<string[]>
  /** Ends every query still running; they reject with ECANCELLED. */
  cancel: () => void
}

// Per query and attempt, and attempts per server. The preview's own time
// limit (fetch-preview.ts) cancels whatever is still running before these
// add up.
const DNS_TIMEOUT_MS = 2000
const DNS_TRIES = 2

const lookupCancelled = () =>
  Object.assign(new Error("The DNS lookup was cancelled."), { code: "ECANCELLED" })

/**
 * All A and AAAA answers for the name, IPv4 first (containers often have no
 * IPv6 route). One family without an answer (no record, or a failed query)
 * is fine when the other answers: only validated answers are ever connected
 * to, so what is not known cannot be used. Fails when neither answers or
 * when `signal` aborts, which also cancels the queries.
 */
export async function resolveHost(
  hostname: string,
  signal: AbortSignal,
  resolver: DnsResolver
): Promise<ResolvedAddress[]> {
  if (signal.aborted) throw lookupCancelled()
  // A closing dot makes the name absolute, so no search domain from
  // resolv.conf is ever tried after it.
  const name = hostname.endsWith(".") ? hostname : `${hostname}.`
  const cancel = () => resolver.cancel()
  signal.addEventListener("abort", cancel, { once: true })
  try {
    const [v4, v6] = await Promise.allSettled([resolver.resolve4(name), resolver.resolve6(name)])
    if (signal.aborted) throw lookupCancelled()
    if (v4.status === "rejected" && v6.status === "rejected") throw v4.reason
    return [
      ...(v4.status === "fulfilled" ? v4.value : []).map((address) => ({
        address,
        family: 4 as const,
      })),
      ...(v6.status === "fulfilled" ? v6.value : []).map((address) => ({
        address,
        family: 6 as const,
      })),
    ]
  } finally {
    signal.removeEventListener("abort", cancel)
  }
}

export interface NodeNetworkOptions {
  /** A resolver per lookup, so cancelling one never touches another. */
  createResolver?: () => DnsResolver
}

/** The real network; options only for tests. */
export function createNodeNetwork(options: NodeNetworkOptions = {}): PreviewNetwork {
  const createResolver =
    options.createResolver ?? (() => new Resolver({ timeout: DNS_TIMEOUT_MS, tries: DNS_TRIES }))
  return {
    lookup: (hostname, signal) => resolveHost(hostname, signal, createResolver()),
    request,
  }
}

export const nodeNetwork: PreviewNetwork = createNodeNetwork()
