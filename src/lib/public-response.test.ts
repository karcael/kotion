import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

let root: string
let outside: string
let uploadedFileResponse: typeof import("./public-response").uploadedFileResponse

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4])

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "kotion-public-response-"))
  outside = await mkdtemp(join(tmpdir(), "kotion-public-outside-"))
  await mkdir(join(root, "u1"))
  await mkdir(join(root, "attachments", "page"), { recursive: true })
  await writeFile(join(root, "u1", "a.png"), PNG)
  await writeFile(join(root, "u1", "b.svg"), "<svg/>")
  await writeFile(join(root, "attachments", "page", "x.pdf"), "pdf")
  await writeFile(join(outside, "secret.png"), "secret")
  await symlink(join(outside, "secret.png"), join(root, "u1", "link.png"))
  // UPLOAD_DIR is read when the module loads.
  vi.stubEnv("UPLOAD_DIR", root)
  vi.resetModules()
  ;({ uploadedFileResponse } = await import("./public-response"))
})

afterAll(async () => {
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
  await rm(outside, { recursive: true, force: true })
})

describe("uploadedFileResponse", () => {
  it("streams the file with its type and length", async () => {
    const res = await uploadedFileResponse("u1/a.png")
    expect(res).not.toBeNull()
    expect(res!.headers.get("content-type")).toBe("image/png")
    expect(res!.headers.get("content-length")).toBe(String(PNG.length))
    expect(res!.headers.get("cache-control")).toBe("no-store")
    expect(res!.body).toBeInstanceOf(ReadableStream)
    expect(Buffer.from(await res!.arrayBuffer()).equals(PNG)).toBe(true)
  })

  it("sends SVG as a download", async () => {
    const res = await uploadedFileResponse("u1/b.svg")
    expect(res!.headers.get("content-disposition")).toBe("attachment")
    await res!.arrayBuffer()
  })

  it("refuses missing files, folders, attachments and paths outside the uploads", async () => {
    for (const path of ["u1/missing.png", "u1", "attachments/page/x.pdf", "../x", "u1/link.png"]) {
      expect(await uploadedFileResponse(path), path).toBeNull()
    }
  })
})
