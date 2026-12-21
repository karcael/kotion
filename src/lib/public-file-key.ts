// Opaque names of the files a public page shows. Server only (node:crypto).
//
// A public page must not show upload paths: they start with the uploader's
// user id. Each file is served as /api/public/<token>/files/<key>[.ext]
// instead, where the key is derived from the token and the file's upload
// path, and the route maps the key back by building the page's own file set.
//
// No server secret is needed: the token is a 256-bit secret already and is
// part of the hash input, so without it a key cannot be computed or reversed,
// and with it nothing more is learned than the page shows. Keys are stable
// for one link (across restarts), and a new link (new token) gives every file
// a new address.

import { createHash } from "node:crypto"

/** Bytes of the SHA-256 digest kept: 128 bits, 22 base64url characters. */
const KEY_BYTES = 16

export function publicFileKey(token: string, uploadPath: string): string {
  return createHash("sha256")
    .update(`kotion-public-file\0${token}\0${uploadPath}`)
    .digest()
    .subarray(0, KEY_BYTES)
    .toString("base64url")
}
