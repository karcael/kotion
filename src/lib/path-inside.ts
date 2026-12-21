// Whether a path lies inside a folder, judged by the objects on disk rather
// than by how the paths are spelled. Spelling cannot be trusted for this: a
// case-insensitive file system (APFS by default, SMB and other network
// shares, ext4 with casefold) finds "Attachments" and even "attachmentſ"
// (long s, which folds to "s") under the name "attachments", and links can
// lead from one folder into another. Server only.

import { realpath as fsRealpath, stat as fsStat } from "node:fs/promises"
import { dirname } from "node:path"

/** What makes a file system object itself: its device and inode numbers. */
export interface PathIdentity {
  dev: bigint
  ino: bigint
}

/** The file system calls used here, so tests can stand in. */
export interface PathInsideFs {
  realpath: (path: string) => Promise<string>
  stat: (path: string) => Promise<PathIdentity>
}

const nodeFs: PathInsideFs = {
  realpath: (path) => fsRealpath(path),
  stat: (path) => fsStat(path, { bigint: true }),
}

const isMissing = (error: unknown) => {
  const code = (error as NodeJS.ErrnoException | null)?.code
  return code === "ENOENT" || code === "ENOTDIR"
}

/**
 * True when `target` is the folder `directory` or anything below it. Links
 * in `target` are followed first (realpath), then the folders on the way up
 * to the root are compared with `directory` by identity. A `directory` that
 * does not exist holds nothing, so the answer is false. Rejects with the
 * file system error when `target` does not exist.
 */
export async function isInsideDirectory(
  target: string,
  directory: string,
  fs: PathInsideFs = nodeFs
): Promise<boolean> {
  let folder: PathIdentity
  try {
    folder = await fs.stat(directory)
  } catch (error) {
    if (isMissing(error)) return false
    throw error
  }

  let current = await fs.realpath(target)
  for (;;) {
    const identity = await fs.stat(current)
    if (identity.dev === folder.dev && identity.ino === folder.ino) return true
    const parent = dirname(current)
    if (parent === current) return false
    current = parent
  }
}
