import { afterAll, beforeAll, describe, it, expect } from "vitest"
import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { isInsideDirectory, type PathInsideFs } from "./path-inside"

/**
 * A file system from a table: each spelling of a path maps to the object it
 * names, the way a case-insensitive file system maps "Attachments" and
 * "attachmentſ" to the same folder.
 */
function fakeFs(objects: Record<string, number>): PathInsideFs {
  const missing = (path: string) =>
    Object.assign(new Error(`ENOENT: ${path}`), { code: "ENOENT" })
  return {
    realpath: async (path) => {
      if (!(path in objects)) throw missing(path)
      return path
    },
    stat: async (path) => {
      if (!(path in objects)) throw missing(path)
      return { dev: BigInt(1), ino: BigInt(objects[path]) }
    },
  }
}

describe("isInsideDirectory (decision)", () => {
  const fs = fakeFs({
    "/": 1,
    "/data": 2,
    "/data/uploads": 3,
    "/data/uploads/attachments": 4,
    "/data/uploads/Attachments": 4,
    "/data/uploads/attachmentſ": 4,
    "/data/uploads/attachments/doc": 5,
    "/data/uploads/attachmentſ/doc": 5,
    "/data/uploads/Attachments/doc": 5,
    "/data/uploads/attachmentſ/doc/a.pdf": 6,
    "/data/uploads/Attachments/doc/a.pdf": 6,
    "/data/uploads/cover.png": 7,
  })

  it("finds a file inside the folder however the path is spelled", async () => {
    for (const path of [
      "/data/uploads/attachmentſ/doc/a.pdf",
      "/data/uploads/Attachments/doc/a.pdf",
      "/data/uploads/attachmentſ",
    ]) {
      expect(await isInsideDirectory(path, "/data/uploads/attachments", fs), path).toBe(true)
    }
  })

  it("does not find a file outside the folder", async () => {
    expect(await isInsideDirectory("/data/uploads/cover.png", "/data/uploads/attachments", fs)).toBe(
      false
    )
    expect(await isInsideDirectory("/data/uploads", "/data/uploads/attachments", fs)).toBe(false)
  })

  it("finds nothing inside a folder that does not exist yet", async () => {
    expect(await isInsideDirectory("/data/uploads/cover.png", "/data/uploads/none", fs)).toBe(false)
  })

  it("fails for a file that does not exist", async () => {
    await expect(
      isInsideDirectory("/data/uploads/gone.png", "/data/uploads/attachments", fs)
    ).rejects.toMatchObject({ code: "ENOENT" })
  })
})

describe("isInsideDirectory (on disk)", () => {
  let root = ""
  beforeAll(async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), "path-inside-")))
    await mkdir(join(root, "uploads", "attachments", "doc"), { recursive: true })
    await writeFile(join(root, "uploads", "attachments", "doc", "a.pdf"), "%PDF-")
    await writeFile(join(root, "uploads", "cover.png"), "png")
    // A link elsewhere in the upload folder that leads into the attachments.
    await symlink(join(root, "uploads", "attachments", "doc"), join(root, "uploads", "link"))
  })
  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it("follows links to where the file really is", async () => {
    const attachments = join(root, "uploads", "attachments")
    expect(await isInsideDirectory(join(root, "uploads", "link", "a.pdf"), attachments)).toBe(true)
    expect(await isInsideDirectory(join(root, "uploads", "attachments", "doc", "a.pdf"), attachments)).toBe(
      true
    )
    expect(await isInsideDirectory(join(root, "uploads", "cover.png"), attachments)).toBe(false)
  })

  it("allows everything when the folder does not exist", async () => {
    expect(
      await isInsideDirectory(join(root, "uploads", "cover.png"), join(root, "uploads", "none"))
    ).toBe(false)
  })
})
