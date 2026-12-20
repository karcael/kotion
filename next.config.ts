import type { NextConfig } from "next"
import packageJson from "./package.json"

const config: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@prisma/client", "prisma", "@prisma/adapter-pg", "pg"],
  env: {
    // Single source of truth for the version shown in the interface.
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
  },
}

export default config
