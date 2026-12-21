import { join } from "path"

/**
 * Where uploaded files live: UPLOAD_DIR, otherwise ./data/uploads under the
 * working directory.
 *
 * The ignore comment keeps the bundler from tracing the working directory.
 * Without it the build copies the whole project (source, documents, local
 * uploads) into the standalone output, because the path is only known at run
 * time.
 */
export const UPLOAD_DIR =
  process.env.UPLOAD_DIR ||
  join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads")
