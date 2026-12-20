// Creates the four local test accounts the end-to-end scripts use and writes
// their credentials to scripts/e2e/.accounts.json (git-ignored).
// Registration is closed by default: start the dev server with
// REGISTRATION_OPEN=true for this one run.
const fs = require("fs")
const path = require("path")
const crypto = require("crypto")

const B = process.env.BASE_URL || "http://localhost:3000"
const rand = crypto.randomBytes(4).toString("hex")

;(async () => {
  const accounts = { rand }
  for (const role of ["owner", "editor", "viewer", "late"]) {
    const account = {
      name: `QA ${role}`,
      email: `qa-${role}-${rand}@kotion.test`,
      password: crypto.randomBytes(12).toString("base64url"),
    }
    const res = await fetch(B + "/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(account),
    })
    if (!res.ok) {
      throw new Error(`register ${account.email}: ${res.status} ${await res.text()}`)
    }
    accounts[role] = account
  }
  fs.writeFileSync(
    path.join(__dirname, ".accounts.json"),
    JSON.stringify(accounts, null, 2)
  )
  console.log("Created 4 test accounts; credentials are in scripts/e2e/.accounts.json")
})().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
