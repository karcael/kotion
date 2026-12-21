import { describe, expect, it } from "vitest"
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_ERRORS,
  MAX_ATTACHMENT_BYTES,
  attachmentContentDisposition,
  attachmentTypeForMime,
  attachmentTypeForName,
  attachmentUrl,
  checkAttachmentContent,
  formatFileSize,
  isSafeId,
  isStoredAttachmentName,
  sanitizeAttachmentName,
  validateAttachmentFile,
} from "./attachment-rules"

const bytes = (...parts: (string | number[])[]) => {
  const out: number[] = []
  for (const part of parts) {
    if (typeof part === "string") out.push(...new TextEncoder().encode(part))
    else out.push(...part)
  }
  return new Uint8Array(out)
}

const PDF = bytes("%PDF-1.7\n%âãÏÓ\n1 0 obj")
const ZIP = bytes([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00])
const OLE = bytes([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00])
const JPEG = bytes([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46])
const PNG = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])
const GIF = bytes("GIF89a", [0x01, 0x00])
const WEBP = bytes("RIFF", [0x24, 0x00, 0x00, 0x00], "WEBPVP8 ")
const TEXT = bytes("Toplantı notları: çığ, şüphe, ölçü.\n")

const check = (name: string, content: Uint8Array) => {
  const type = attachmentTypeForName(name)
  if (!type) throw new Error(`no type for ${name}`)
  return checkAttachmentContent(type, content)
}

describe("attachmentTypeForName", () => {
  it.each([
    ["rapor.pdf", "pdf", "application/pdf"],
    ["Teklif.DOCX", "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    ["bütçe.xlsx", "xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    ["sunum.pptx", "pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
    ["eski.doc", "doc", "application/msword"],
    ["eski.xls", "xls", "application/vnd.ms-excel"],
    ["eski.ppt", "ppt", "application/vnd.ms-powerpoint"],
    ["metin.odt", "odt", "application/vnd.oasis.opendocument.text"],
    ["tablo.ods", "ods", "application/vnd.oasis.opendocument.spreadsheet"],
    ["sunu.odp", "odp", "application/vnd.oasis.opendocument.presentation"],
    ["not.txt", "txt", "text/plain"],
    ["README.md", "md", "text/markdown"],
    ["liste.csv", "csv", "text/csv"],
    ["ayar.json", "json", "application/json"],
    ["arşiv.zip", "zip", "application/zip"],
    ["foto.jpg", "jpg", "image/jpeg"],
    ["foto.JPEG", "jpg", "image/jpeg"],
    ["ekran.png", "png", "image/png"],
    ["hareket.gif", "gif", "image/gif"],
    ["görsel.webp", "webp", "image/webp"],
  ])("accepts %s", (name, ext, mimeType) => {
    expect(attachmentTypeForName(name)).toMatchObject({ ext, mimeType })
  })

  it.each([
    "sayfa.html",
    "sayfa.htm",
    "logo.svg",
    "betik.js",
    "modül.mjs",
    "kurulum.exe",
    "kur.sh",
    "kur.bat",
    "uygulama.app",
    "paket.dmg",
    "arşiv.tar.gz",
    "dosya.xhtml",
    "makro.docm",
    "uzantısız",
    "",
    "nokta.",
    "rapor.pdf.exe",
  ])("rejects %j", (name) => {
    expect(attachmentTypeForName(name)).toBeNull()
  })

  it("uses only the last extension", () => {
    expect(attachmentTypeForName("kurulum.exe.pdf")?.ext).toBe("pdf")
  })
})

describe("attachmentTypeForMime", () => {
  it("finds the type of a stored MIME type", () => {
    expect(attachmentTypeForMime("application/pdf")?.label).toBe("PDF")
    expect(attachmentTypeForMime("image/jpeg")?.ext).toBe("jpg")
  })

  it("returns null for anything not on the list", () => {
    expect(attachmentTypeForMime("text/html")).toBeNull()
    expect(attachmentTypeForMime("image/svg+xml")).toBeNull()
    expect(attachmentTypeForMime(undefined)).toBeNull()
    expect(attachmentTypeForMime(42)).toBeNull()
  })
})

describe("validateAttachmentFile", () => {
  it("accepts an allowed file within the size limit", () => {
    expect(validateAttachmentFile({ name: "rapor.pdf", size: 1024 })).toBeNull()
    expect(validateAttachmentFile({ name: "rapor.pdf", size: MAX_ATTACHMENT_BYTES })).toBeNull()
  })

  it("rejects a file over 25 MB", () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(25 * 1024 * 1024)
    expect(validateAttachmentFile({ name: "rapor.pdf", size: MAX_ATTACHMENT_BYTES + 1 })).toBe(
      ATTACHMENT_ERRORS.tooLarge
    )
  })

  it("rejects an empty file", () => {
    expect(validateAttachmentFile({ name: "rapor.pdf", size: 0 })).toBe(ATTACHMENT_ERRORS.empty)
  })

  it("rejects a type that is not allowed, whatever the size", () => {
    expect(validateAttachmentFile({ name: "sayfa.html", size: 10 })).toBe(ATTACHMENT_ERRORS.type)
  })

  it("never looks at the type the browser reported", () => {
    const file = { name: "sayfa.html", size: 10, type: "application/pdf" }
    expect(validateAttachmentFile(file)).toBe(ATTACHMENT_ERRORS.type)
  })
})

describe("checkAttachmentContent", () => {
  it("accepts content that matches the extension", () => {
    expect(check("a.pdf", PDF)).toBeNull()
    for (const name of ["a.docx", "a.xlsx", "a.pptx", "a.odt", "a.ods", "a.odp", "a.zip"]) {
      expect(check(name, ZIP)).toBeNull()
    }
    for (const name of ["a.doc", "a.xls", "a.ppt"]) expect(check(name, OLE)).toBeNull()
    expect(check("a.jpg", JPEG)).toBeNull()
    expect(check("a.png", PNG)).toBeNull()
    expect(check("a.gif", GIF)).toBeNull()
    expect(check("a.gif", bytes("GIF87a", [0x01]))).toBeNull()
    expect(check("a.webp", WEBP)).toBeNull()
    for (const name of ["a.txt", "a.md", "a.csv", "a.json"]) expect(check(name, TEXT)).toBeNull()
  })

  it("rejects content that does not match the extension", () => {
    expect(check("a.pdf", ZIP)).toBe(ATTACHMENT_ERRORS.content)
    expect(check("a.pdf", bytes(" %PDF-1.7"))).toBe(ATTACHMENT_ERRORS.content)
    expect(check("a.docx", OLE)).toBe(ATTACHMENT_ERRORS.content)
    expect(check("a.doc", ZIP)).toBe(ATTACHMENT_ERRORS.content)
    expect(check("a.zip", PDF)).toBe(ATTACHMENT_ERRORS.content)
    expect(check("a.png", JPEG)).toBe(ATTACHMENT_ERRORS.content)
    expect(check("a.jpg", PNG)).toBe(ATTACHMENT_ERRORS.content)
    expect(check("a.webp", bytes("RIFF", [0, 0, 0, 0], "WAVEfmt "))).toBe(ATTACHMENT_ERRORS.content)
    expect(check("a.gif", bytes("GIF90a"))).toBe(ATTACHMENT_ERRORS.content)
  })

  it("rejects an HTML page or a script renamed to an allowed binary type", () => {
    expect(check("a.pdf", bytes("<html><script>alert(1)</script>"))).toBe(ATTACHMENT_ERRORS.content)
    expect(check("a.png", bytes("<svg onload=alert(1)>"))).toBe(ATTACHMENT_ERRORS.content)
  })

  it("rejects content shorter than the signature", () => {
    expect(check("a.pdf", bytes("%PD"))).toBe(ATTACHMENT_ERRORS.content)
    expect(check("a.zip", bytes([0x50, 0x4b]))).toBe(ATTACHMENT_ERRORS.content)
  })

  it("rejects text files with NUL bytes or invalid UTF-8", () => {
    expect(check("a.txt", bytes("abc", [0x00], "def"))).toBe(ATTACHMENT_ERRORS.content)
    expect(check("a.csv", bytes("ad;soyad\n", [0xc3, 0x28]))).toBe(ATTACHMENT_ERRORS.content)
    expect(check("a.json", bytes([0xff, 0xfe, 0x7b, 0x00]))).toBe(ATTACHMENT_ERRORS.content)
    // A binary file renamed to text.
    expect(check("a.txt", PNG)).toBe(ATTACHMENT_ERRORS.content)
  })

  it("accepts UTF-8 text with a byte order mark", () => {
    expect(check("a.csv", bytes([0xef, 0xbb, 0xbf], "ad;soyad\nAyşe;Öztürk\n"))).toBeNull()
  })

  it("rejects empty content", () => {
    expect(check("a.txt", new Uint8Array())).toBe(ATTACHMENT_ERRORS.empty)
    expect(check("a.pdf", new Uint8Array())).toBe(ATTACHMENT_ERRORS.empty)
  })
})

describe("sanitizeAttachmentName", () => {
  it("keeps an ordinary name with Turkish letters", () => {
    expect(sanitizeAttachmentName("Çalışma Planı ĞÜŞİÖÇ ğüşıöç.docx")).toBe(
      "Çalışma Planı ĞÜŞİÖÇ ğüşıöç.docx"
    )
  })

  it("composes decomposed letters as macOS writes them", () => {
    expect(sanitizeAttachmentName("s\u0327u\u0308phe.txt")).toBe("şüphe.txt")
  })

  it("drops directory parts written with either slash", () => {
    expect(sanitizeAttachmentName("../../etc/passwd.txt")).toBe("passwd.txt")
    expect(sanitizeAttachmentName("C:\\Users\\ayse\\rapor.pdf")).toBe("rapor.pdf")
    expect(sanitizeAttachmentName("klasör/")).toBe("klasör")
  })

  it("removes control and direction characters", () => {
    expect(sanitizeAttachmentName("a\u0000b\u0007c.pdf")).toBe("abc.pdf")
    expect(sanitizeAttachmentName("fatura\u202Efdp.exe")).toBe("faturafdp.exe")
    expect(sanitizeAttachmentName("a\u200Bb.pdf")).toBe("ab.pdf")
  })

  it("turns line breaks and other spaces into single spaces", () => {
    expect(sanitizeAttachmentName("yıllık\r\nrapor\t 2026.pdf")).toBe("yıllık rapor 2026.pdf")
    expect(sanitizeAttachmentName("a\u00A0b.pdf")).toBe("a b.pdf")
  })

  it("trims spaces and dots at the ends", () => {
    expect(sanitizeAttachmentName("  .gizli.txt. ")).toBe("gizli.txt")
  })

  it("drops unpaired surrogates", () => {
    expect(sanitizeAttachmentName("a\uD800b.pdf")).toBe("ab.pdf")
    expect(sanitizeAttachmentName("a\uD83D\uDE00b.pdf")).toBe("a\uD83D\uDE00b.pdf")
  })

  it("shortens a long name but keeps its extension", () => {
    const long = `${"ş".repeat(400)}.pdf`
    const clean = sanitizeAttachmentName(long)
    expect(Array.from(clean).length).toBeLessThanOrEqual(200)
    expect(clean.endsWith(".pdf")).toBe(true)
    expect(clean.startsWith("şşş")).toBe(true)
  })

  it("never splits a character made of two code units", () => {
    const clean = sanitizeAttachmentName(`${"\uD83D\uDCC4".repeat(300)}.txt`)
    expect(clean.endsWith(".txt")).toBe(true)
    expect(/\p{Cs}/u.test(clean)).toBe(false)
  })

  it("falls back to a name when nothing is left", () => {
    expect(sanitizeAttachmentName("")).toBe("Dosya")
    expect(sanitizeAttachmentName("../..")).toBe("Dosya")
    expect(sanitizeAttachmentName("\u0000\u0001")).toBe("Dosya")
    expect(sanitizeAttachmentName(null)).toBe("Dosya")
    expect(sanitizeAttachmentName(42)).toBe("Dosya")
  })
})

describe("formatFileSize", () => {
  it.each([
    [0, "0 bayt"],
    [1, "1 bayt"],
    [1023, "1023 bayt"],
    [1024, "1 KB"],
    [1536, "1,5 KB"],
    [120 * 1024, "120 KB"],
    [Math.round(2.4 * 1024 * 1024), "2,4 MB"],
    [Math.round(10.5 * 1024 * 1024), "10,5 MB"],
    [25 * 1024 * 1024, "25 MB"],
    [1024 * 1024 - 1, "1 MB"],
    [Math.round(1.5 * 1024 * 1024 * 1024), "1,5 GB"],
  ])("formats %i bytes as %s", (size, text) => {
    expect(formatFileSize(size)).toBe(text)
  })

  it("treats invalid sizes as zero", () => {
    expect(formatFileSize(-5)).toBe("0 bayt")
    expect(formatFileSize(Number.NaN)).toBe("0 bayt")
    expect(formatFileSize(Number.POSITIVE_INFINITY)).toBe("0 bayt")
  })
})

describe("attachmentContentDisposition", () => {
  it("sends the name encoded as UTF-8 and an ASCII fallback", () => {
    expect(attachmentContentDisposition("Çalışma Planı.pdf")).toBe(
      "attachment; filename=\"Calisma Plani.pdf\"; filename*=UTF-8''%C3%87al%C4%B1%C5%9Fma%20Plan%C4%B1.pdf"
    )
  })

  it("cannot be used to inject header parameters or lines", () => {
    const value = attachmentContentDisposition('a"; filename="evil.html\r\nSet-Cookie: x=1.pdf')
    expect(value).not.toMatch(/[\r\n]/)
    const fallback = /filename="([^"]*)"/.exec(value)?.[1]
    expect(fallback).toBe("a_; filename=_evil.html Set-Cookie: x=1.pdf")
    expect(value).toContain("filename*=UTF-8''a%22%3B%20filename%3D%22evil.html")
  })

  it("encodes characters that RFC 5987 does not allow unescaped", () => {
    expect(attachmentContentDisposition("it's (1)*.txt")).toContain(
      "filename*=UTF-8''it%27s%20%281%29%2A.txt"
    )
  })

  it("never fails on unpaired surrogates", () => {
    expect(() => attachmentContentDisposition("a\uD800.pdf")).not.toThrow()
  })

  it("keeps only printable ASCII in the fallback", () => {
    const fallback = /filename="([^"]*)"/.exec(attachmentContentDisposition("日本 100%.pdf"))?.[1]
    expect(fallback).toBe("__ 100_.pdf")
    expect(fallback).toMatch(/^[\x20-\x7e]*$/)
  })
})

describe("ids and stored names", () => {
  it("accepts database ids and rejects anything that could change a path", () => {
    expect(isSafeId("cmxw988ji0001yp5zla5j8fah")).toBe(true)
    expect(isSafeId("../etc")).toBe(false)
    expect(isSafeId("a/b")).toBe(false)
    expect(isSafeId("")).toBe(false)
    expect(isSafeId("a".repeat(65))).toBe(false)
    expect(isSafeId(null)).toBe(false)
  })

  it("builds the download address only for a safe id", () => {
    expect(attachmentUrl("cmxw988ji0001yp5zla5j8fah")).toBe("/api/attachments/cmxw988ji0001yp5zla5j8fah")
    expect(attachmentUrl("javascript:alert(1)")).toBeNull()
    expect(attachmentUrl(null)).toBeNull()
  })

  it("recognises stored file names", () => {
    expect(isStoredAttachmentName("0f3c6b1e-8a43-4c1b-9d5e-2b7f6a1c9e00.pdf")).toBe(true)
    expect(isStoredAttachmentName("0f3c6b1e-8a43-4c1b-9d5e-2b7f6a1c9e00.html")).toBe(false)
    expect(isStoredAttachmentName("../0f3c6b1e-8a43-4c1b-9d5e-2b7f6a1c9e00.pdf")).toBe(false)
    expect(isStoredAttachmentName("rapor.pdf")).toBe(false)
  })
})

describe("ATTACHMENT_ACCEPT", () => {
  it("lists every allowed extension for the file chooser", () => {
    const accepted = ATTACHMENT_ACCEPT.split(",")
    for (const ext of ["pdf", "docx", "xlsx", "pptx", "doc", "xls", "ppt", "odt", "ods", "odp"]) {
      expect(accepted).toContain(`.${ext}`)
    }
    for (const ext of ["txt", "md", "csv", "json", "zip", "jpg", "jpeg", "png", "gif", "webp"]) {
      expect(accepted).toContain(`.${ext}`)
    }
    expect(accepted).not.toContain(".svg")
    expect(accepted).not.toContain(".html")
  })
})
