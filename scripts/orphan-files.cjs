#!/usr/bin/env node
// Read-only report of uploaded files that no page refers to.
//
// Lists the files in the upload directory, collects every file reference
// stored in the database (page icon, cover and content of every page,
// including pages in the trash, which can still be restored, plus account
// pictures and the file attachment records, which go with their page when
// it is deleted for good) and prints the files nobody refers to that are
// older than 30 days, with size and age.
//
// This script never deletes anything. It holds no deletion code, reads the
// database in a read-only transaction and refuses arguments that ask for a
// deletion.
//
// Usage:
//   node scripts/orphan-files.cjs                               (locally)
//   docker compose exec -T app node - < scripts/orphan-files.cjs (production)
//
// Needs DATABASE_URL (read from .env in the working directory when not set)
// and resolves the upload directory like the app: UPLOAD_DIR, otherwise
// ./data/uploads under the working directory.

const fs = require("fs")
const path = require("path")

const MIN_AGE_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000
const PAGE_BATCH = 200

// --- Reference extraction ---------------------------------------------------
// Copy of src/lib/file-references.ts, which is the source of truth. The copy
// exists because this script must run under plain node inside the production
// image, where the TypeScript source is not shipped. Keep the two identical:
// src/lib/file-references.test.ts runs the same cases against both.

const FILE_URL_IN_TEXT = /(?:^|[^A-Za-z0-9_-])api\/files\/([^\s"'`<>()[\]{}\\?#]+)/g
const WHOLE_FILE_URL = /^(?:[a-z][a-z0-9+.-]*:\/\/[^/\s]*)?(?:\.{1,2}\/)*\/?api\/files\/([^?#"'<>]+)(?:[?#].*)?$/i
const TRAILING_PUNCTUATION = /[.,;:!]+$/
const ATTACHMENT_DIR = "attachments"
const PLAIN_SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/

function attachmentFilePath(documentId, storedName) {
  if (typeof documentId !== "string" || typeof storedName !== "string") return null
  if (!PLAIN_SEGMENT.test(documentId) || !PLAIN_SEGMENT.test(storedName)) return null
  return `${ATTACHMENT_DIR}/${documentId}/${storedName}`
}

function collectFileReferences(value, into = new Set()) {
  const stack = [value]
  while (stack.length > 0) {
    const item = stack.pop()
    if (typeof item === "string") {
      addReferencesInText(item, into)
    } else if (Array.isArray(item)) {
      for (const child of item) stack.push(child)
    } else if (item !== null && typeof item === "object") {
      for (const child of Object.values(item)) stack.push(child)
    }
  }
  return into
}

function addReferencesInText(text, into) {
  if (!text.includes("api/files/")) return

  for (const match of text.matchAll(FILE_URL_IN_TEXT)) {
    const filePath = normalizeUploadPath(match[1].replace(TRAILING_PUNCTUATION, ""))
    if (filePath) into.add(filePath)
  }

  const whole = WHOLE_FILE_URL.exec(text.trim())
  if (whole) {
    const filePath = normalizeUploadPath(whole[1])
    if (filePath) into.add(filePath)
  }
}

function normalizeUploadPath(raw) {
  const parts = []
  for (const segment of raw.split("/")) {
    for (const part of decodeSegment(segment).split("/")) {
      if (part === "" || part === ".") continue
      if (part === "..") {
        if (parts.length === 0) return null
        parts.pop()
        continue
      }
      parts.push(part)
    }
  }
  return parts.length > 0 ? parts.join("/") : null
}

function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

// --- Arguments --------------------------------------------------------------

// Anything that reads like a request to delete or change files.
const DELETE_LIKE = /(delete|del|remove|rm|unlink|purge|prune|clean|wipe|erase|trash|fix|apply|force|yes)/i

const USAGE = `Usage: node scripts/orphan-files.cjs [--help]

Prints uploaded files that no page refers to and that are older than
${MIN_AGE_DAYS} days. Read-only: it never deletes or changes anything.`

function checkArguments(args) {
  for (const arg of args) {
    if (arg === "--help" || arg === "-h") {
      console.log(USAGE)
      process.exit(0)
    }
    if (DELETE_LIKE.test(arg)) {
      console.error(
        `Refusing to run with "${arg}": this script only reports and never deletes files.`
      )
      process.exit(2)
    }
    console.error(`Unknown argument "${arg}".\n\n${USAGE}`)
    process.exit(2)
  }
}

// --- Files on disk ----------------------------------------------------------

/** Every regular file below `root`, with its path relative to `root`. */
async function listUploadedFiles(root) {
  const files = []
  const pending = [""]
  while (pending.length > 0) {
    const relativeDir = pending.pop()
    const entries = await fs.promises.readdir(path.join(root, relativeDir), {
      withFileTypes: true,
    })
    for (const entry of entries) {
      const relative = relativeDir ? `${relativeDir}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        pending.push(relative)
      } else if (entry.isFile()) {
        const stat = await fs.promises.stat(path.join(root, relative))
        files.push({ path: relative, size: stat.size, modifiedAt: stat.mtimeMs })
      }
      // Symlinks and other entries are skipped: uploads are plain files.
    }
  }
  return files
}

// --- References in the database ---------------------------------------------

/**
 * Every upload path mentioned by any page (trash included) or account, plus
 * the file of every attachment record.
 */
async function collectDatabaseReferences(client) {
  const references = new Set()
  let pages = 0
  let attachments = 0

  // Page by page in id order, so a large database is never loaded at once.
  let lastId = ""
  for (;;) {
    const { rows } = await client.query(
      `SELECT id, icon, "coverImage", content
       FROM "Document"
       WHERE id > $1
       ORDER BY id
       LIMIT $2`,
      [lastId, PAGE_BATCH]
    )
    if (rows.length === 0) break
    for (const row of rows) {
      collectFileReferences([row.icon, row.coverImage, row.content], references)
    }
    pages += rows.length
    lastId = rows[rows.length - 1].id
  }

  const users = await client.query(`SELECT image FROM "User" WHERE image IS NOT NULL`)
  for (const row of users.rows) collectFileReferences(row.image, references)

  // An attachment's file is in use while its record exists. A database from
  // before attachments existed has no such table and no such files.
  const table = await client.query(`SELECT to_regclass('"Attachment"') IS NOT NULL AS present`)
  if (table.rows[0].present) {
    let lastAttachmentId = ""
    for (;;) {
      const { rows } = await client.query(
        `SELECT id, "documentId", "storedName"
         FROM "Attachment"
         WHERE id > $1
         ORDER BY id
         LIMIT $2`,
        [lastAttachmentId, PAGE_BATCH]
      )
      if (rows.length === 0) break
      for (const row of rows) {
        const filePath = attachmentFilePath(row.documentId, row.storedName)
        if (filePath) references.add(filePath)
      }
      attachments += rows.length
      lastAttachmentId = rows[rows.length - 1].id
    }
  }

  return { references, pages, attachments }
}

// --- Output -----------------------------------------------------------------

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  const units = ["KB", "MB", "GB", "TB"]
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value.toFixed(1)} ${units[unit]}`
}

// --- Main -------------------------------------------------------------------

async function main() {
  checkArguments(process.argv.slice(2))

  const envFile = path.join(process.cwd(), ".env")
  if (!process.env.DATABASE_URL && fs.existsSync(envFile)) {
    process.loadEnvFile(envFile)
  }
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set (and no .env in the working directory).")
  }

  const uploadDir = path.resolve(
    process.env.UPLOAD_DIR || path.join(process.cwd(), "data", "uploads")
  )
  if (!fs.existsSync(uploadDir)) {
    throw new Error(`Upload directory not found: ${uploadDir}`)
  }

  const files = await listUploadedFiles(uploadDir)

  const { Client } = require("pg")
  const client = new Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  let scan
  try {
    // One consistent snapshot, and the database rejects any write.
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY")
    scan = await collectDatabaseReferences(client)
    await client.query("COMMIT")
  } finally {
    await client.end()
  }

  const now = Date.now()
  const minAgeMs = MIN_AGE_DAYS * DAY_MS
  const onDisk = new Set(files.map((file) => file.path))
  const unreferenced = files.filter((file) => !scan.references.has(file.path))
  const orphans = unreferenced
    .filter((file) => now - file.modifiedAt > minAgeMs)
    .sort((a, b) => a.modifiedAt - b.modifiedAt)
  const tooRecent = unreferenced.length - orphans.length
  const missing = [...scan.references].filter((ref) => !onDisk.has(ref)).length

  console.log(`Upload directory: ${uploadDir}`)
  console.log(`Pages scanned (trash included): ${scan.pages}`)
  console.log(`Attachment records scanned: ${scan.attachments}`)
  console.log("")

  if (orphans.length === 0) {
    console.log(`No unreferenced files older than ${MIN_AGE_DAYS} days.`)
  } else {
    console.log(`Unreferenced files older than ${MIN_AGE_DAYS} days:`)
    console.log("")
    console.log(`${"Size".padStart(10)}  ${"Age".padStart(8)}  Path`)
    for (const file of orphans) {
      const days = Math.floor((now - file.modifiedAt) / DAY_MS)
      console.log(
        `${formatSize(file.size).padStart(10)}  ${`${days} d`.padStart(8)}  ${file.path}`
      )
    }
  }

  const orphanBytes = orphans.reduce((sum, file) => sum + file.size, 0)
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0)
  console.log("")
  console.log(
    `Summary: ${files.length} ${files.length === 1 ? "file" : "files"} ` +
      `(${formatSize(totalBytes)}) on disk, ` +
      `${files.length - unreferenced.length} referenced, ` +
      `${tooRecent} unreferenced but newer than ${MIN_AGE_DAYS} days, ` +
      `${orphans.length} unreferenced and older than ${MIN_AGE_DAYS} days (${formatSize(orphanBytes)}); ` +
      (missing === 1
        ? "1 reference points to a missing file."
        : `${missing} references point to missing files.`)
  )
  console.log("Nothing was deleted.")
}

module.exports = { collectFileReferences, attachmentFilePath }

// Run when started directly, from a file or from stdin (`node -`, which is
// how it runs inside the container); not when a test requires it.
if (require.main === module || module.id === "[stdin]") {
  main().catch((error) => {
    console.error(`orphan-files: ${error.message}`)
    process.exit(1)
  })
}
