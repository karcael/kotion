import { describe, it, expect } from "vitest"
import {
  checkRemoteUrl,
  isPublicAddress,
  isSafeImageUrl,
  parseIPv4,
  parseIPv6,
} from "./address-rules"

describe("parseIPv4", () => {
  it("reads strict dotted decimal", () => {
    expect(parseIPv4("8.8.8.8")).toEqual([8, 8, 8, 8])
    expect(parseIPv4("255.255.255.255")).toEqual([255, 255, 255, 255])
    expect(parseIPv4("0.0.0.0")).toEqual([0, 0, 0, 0])
  })

  it("refuses every other spelling", () => {
    for (const text of [
      "",
      "8.8.8",
      "8.8.8.8.8",
      "256.1.1.1",
      "01.2.3.4",
      "0x7f.0.0.1",
      "2130706433",
      "1.2.3.4 ",
      " 1.2.3.4",
      "1.2.3.-1",
      "1..2.3",
      "a.b.c.d",
      "1.2.3.4/8",
    ]) {
      expect(parseIPv4(text), text).toBeNull()
    }
  })
})

describe("parseIPv6", () => {
  it("reads full, compressed and mixed forms", () => {
    expect(parseIPv6("::1")).toEqual([0, 0, 0, 0, 0, 0, 0, 1])
    expect(parseIPv6("::")).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
    expect(parseIPv6("2001:db8::8a2e:370:7334")).toEqual([
      0x2001, 0xdb8, 0, 0, 0, 0x8a2e, 0x370, 0x7334,
    ])
    expect(parseIPv6("2606:4700:4700:0:0:0:0:1111")).toEqual([
      0x2606, 0x4700, 0x4700, 0, 0, 0, 0, 0x1111,
    ])
    expect(parseIPv6("::ffff:127.0.0.1")).toEqual([0, 0, 0, 0, 0, 0xffff, 0x7f00, 0x0001])
    expect(parseIPv6("FE80::1")).toEqual([0xfe80, 0, 0, 0, 0, 0, 0, 1])
    expect(parseIPv6("1::")).toEqual([1, 0, 0, 0, 0, 0, 0, 0])
  })

  it("accepts brackets around the address", () => {
    expect(parseIPv6("[::1]")).toEqual([0, 0, 0, 0, 0, 0, 0, 1])
  })

  it("refuses malformed input and zone ids", () => {
    for (const text of [
      "",
      ":",
      ":::",
      "1:::2",
      "1::2::3",
      "1:2:3:4:5:6:7:8:9",
      "1:2:3:4:5:6:7",
      "12345::",
      "g::1",
      "fe80::1%eth0",
      "::ffff:256.0.0.1",
      "::ffff:1.2.3",
      "1.2.3.4::",
      "[::1",
      "1:2:3:4:5:6:7:8::",
    ]) {
      expect(parseIPv6(text), text).toBeNull()
    }
  })
})

describe("isPublicAddress", () => {
  it("accepts ordinary public addresses", () => {
    for (const ip of [
      "8.8.8.8",
      "1.1.1.1",
      "93.184.216.34",
      "151.101.1.69",
      "172.15.255.255",
      "172.32.0.1",
      "100.63.255.255",
      "100.128.0.1",
      "192.169.0.1",
      "2606:4700:4700::1111",
      "2a00:1450:4001:82a::200e",
      "2001:4860:4860::8888",
    ]) {
      expect(isPublicAddress(ip), ip).toBe(true)
    }
  })

  it("refuses private, loopback, link-local and other special IPv4 ranges", () => {
    for (const ip of [
      "0.0.0.0",
      "0.1.2.3",
      "10.0.0.1",
      "10.255.255.255",
      "100.64.0.1",
      "100.127.255.255",
      "100.100.100.200",
      "127.0.0.1",
      "127.255.255.254",
      "169.254.169.254",
      "169.254.0.1",
      "172.16.0.1",
      "172.31.255.255",
      "192.0.0.1",
      "192.0.0.192",
      "192.0.2.10",
      "192.88.99.1",
      "192.168.1.1",
      "198.18.0.1",
      "198.19.255.255",
      "198.51.100.7",
      "203.0.113.9",
      "224.0.0.1",
      "239.255.255.250",
      "240.0.0.1",
      "255.255.255.255",
      "168.63.129.16",
    ]) {
      expect(isPublicAddress(ip), ip).toBe(false)
    }
  })

  it("refuses special IPv6 ranges", () => {
    for (const ip of [
      "::",
      "::1",
      "fc00::1",
      "fd12:3456:789a::1",
      "fd00:ec2::254",
      "fe80::1",
      "febf::1",
      "fec0::1",
      "ff02::1",
      "2001:db8::1",
      "2001::1",
      "2001:0:4136:e378:8000:63bf:3fff:fdd2",
      "2001:10::1",
      "2002:c0a8:0101::1",
      "2002:0808:0808::1",
      "3fff::1",
      "5f00::1",
      "100::1",
      "64:ff9b:1::1",
      "::2",
      "1::1",
      "4000::1",
      "e000::1",
    ]) {
      expect(isPublicAddress(ip), ip).toBe(false)
    }
  })

  it("checks the IPv4 address inside mapped and NAT64 forms", () => {
    expect(isPublicAddress("::ffff:127.0.0.1")).toBe(false)
    expect(isPublicAddress("::ffff:7f00:1")).toBe(false)
    expect(isPublicAddress("::ffff:10.0.0.1")).toBe(false)
    expect(isPublicAddress("::ffff:169.254.169.254")).toBe(false)
    expect(isPublicAddress("::ffff:8.8.8.8")).toBe(true)
    expect(isPublicAddress("64:ff9b::127.0.0.1")).toBe(false)
    expect(isPublicAddress("64:ff9b::a9fe:a9fe")).toBe(false)
    expect(isPublicAddress("64:ff9b::8.8.8.8")).toBe(true)
    // IPv4-compatible (deprecated) forms are never accepted.
    expect(isPublicAddress("::127.0.0.1")).toBe(false)
    expect(isPublicAddress("::8.8.8.8")).toBe(false)
  })

  it("fails closed on anything it cannot read", () => {
    for (const ip of ["", "localhost", "example.com", "2130706433", "fe80::1%en0", "1.2.3"]) {
      expect(isPublicAddress(ip), ip).toBe(false)
    }
  })
})

describe("checkRemoteUrl", () => {
  const refused = (input: string) => {
    const result = checkRemoteUrl(input)
    return result.ok ? null : result.reason
  }

  it("accepts ordinary web addresses", () => {
    const result = checkRemoteUrl("https://www.example.com/a/b?c=d#e")
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.url.href).toBe("https://www.example.com/a/b?c=d#e")
      expect(result.ipLiteral).toBeNull()
    }
    expect(checkRemoteUrl("http://example.com").ok).toBe(true)
    expect(checkRemoteUrl("https://EXAMPLE.com:443/").ok).toBe(true)
    expect(checkRemoteUrl("http://example.com:80/").ok).toBe(true)
    expect(checkRemoteUrl("https://türkçe.com.tr/sayfa").ok).toBe(true)
    expect(checkRemoteUrl("https://example.com./").ok).toBe(true)
  })

  it("accepts a public IP literal and reports it", () => {
    const result = checkRemoteUrl("http://93.184.216.34/")
    expect(result.ok && result.ipLiteral).toBe("93.184.216.34")
    const v6 = checkRemoteUrl("https://[2606:4700:4700::1111]/")
    expect(v6.ok && v6.ipLiteral).toBe("2606:4700:4700::1111")
  })

  it("refuses other schemes", () => {
    for (const input of [
      "ftp://example.com/",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "data:text/html,hi",
      "gopher://example.com/",
      "ws://example.com/",
      "mailto:a@example.com",
    ]) {
      expect(refused(input), input).toBe("scheme")
    }
  })

  it("refuses unparseable input", () => {
    expect(refused("")).toBe("invalid")
    expect(refused("not a url")).toBe("invalid")
    expect(refused("https://")).toBe("invalid")
    expect(refused("https://exa mple.com/")).toBe("invalid")
  })

  it("refuses credentials", () => {
    expect(refused("https://user:pass@example.com/")).toBe("credentials")
    expect(refused("https://user@example.com/")).toBe("credentials")
    expect(refused("https://:pass@example.com/")).toBe("credentials")
  })

  it("refuses ports other than the scheme's default", () => {
    expect(refused("https://example.com:8443/")).toBe("port")
    expect(refused("http://example.com:8080/")).toBe("port")
    expect(refused("http://example.com:443/")).toBe("port")
    expect(refused("https://example.com:80/")).toBe("port")
    expect(refused("http://example.com:22/")).toBe("port")
  })

  it("refuses local host names", () => {
    for (const input of [
      "http://localhost/",
      "http://LOCALHOST./",
      "http://api.localhost/",
      "http://printer.local/",
      "http://db.internal/",
      "http://metadata.google.internal/",
      "http://router.lan/",
      "http://nas.home.arpa/",
      "http://box.home/",
      "http://intranet.corp/",
      "http://server.localdomain/",
      "http://site.test/",
      "http://site.example/",
      "http://site.invalid/",
      "http://1.0.0.127.in-addr.arpa/",
      "http://hidden.onion/",
      "http://db/",
      "http://app./",
      "http://wpad/",
    ]) {
      expect(refused(input), input).toBe("host")
    }
  })

  it("refuses private IP literals in every spelling the URL parser accepts", () => {
    for (const input of [
      "http://127.0.0.1/",
      "http://127.1/",
      "http://2130706433/",
      "http://0x7f000001/",
      "http://0177.0.0.1/",
      "http://0/",
      "http://10.0.0.1/",
      "http://192.168.1.1/",
      "http://169.254.169.254/latest/meta-data/",
      "http://[::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://[::ffff:7f00:1]/",
      "http://[fd00::1]/",
      "http://[fe80::1]/",
      "http://[64:ff9b::10.0.0.1]/",
      "http://127.0.0.1./",
      "http://127.0.0.1%2e/",
      "http://0x7f.1/",
      "http://\u2460\u2461\u2466.0.0.1/",
      "http://[0:0:0:0:0:ffff:127.0.0.1]/",
    ]) {
      expect(refused(input), input).toBe("address")
    }
  })

  it("refuses local names hidden by escapes or letter case", () => {
    for (const input of [
      "http://%6c%6f%63%61%6c%68%6f%73%74/",
      "http://LocalHost/",
      "http://foo.localhost./",
      "http://xn--localhost/",
    ]) {
      expect(refused(input), input).toBe("host")
    }
  })

  it("accepts a URL object", () => {
    expect(checkRemoteUrl(new URL("https://example.com/")).ok).toBe(true)
  })
})

describe("isSafeImageUrl", () => {
  it("accepts public http and https images", () => {
    expect(isSafeImageUrl("https://cdn.example.com/a.png")).toBe(true)
    expect(isSafeImageUrl("http://example.com/a.jpg")).toBe(true)
    // Image hosts on another port are rare but harmless for the reader.
    expect(isSafeImageUrl("https://img.example.com:8443/a.png")).toBe(true)
  })

  it("refuses other schemes, local hosts and private literals", () => {
    for (const input of [
      "javascript:alert(1)",
      "data:image/png;base64,AAAA",
      "/relative.png",
      "http://localhost/a.png",
      "http://192.168.1.1/a.png",
      "http://[::1]/a.png",
      "https://user:pass@example.com/a.png",
      "",
      42,
      null,
    ]) {
      expect(isSafeImageUrl(input), String(input)).toBe(false)
    }
  })
})
