import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Destructuring a field away is how responses drop it
      // (`const { contentText: _contentText, ...rest } = doc`).
      "@typescript-eslint/no-unused-vars": ["warn", { ignoreRestSiblings: true }],
    },
  },
  {
    // CommonJS scripts run directly with node, so `require` is their only way
    // to load modules.
    files: ["**/*.cjs"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  globalIgnores([
    // Default ignores of eslint-config-next.
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Uploaded files and other runtime data.
    "data/**",
    // Static design drafts and the progress report, not application code.
    "docs/design/**",
    "docs/report/**",
  ]),
]);

export default eslintConfig;
