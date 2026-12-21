// End-to-end checks against a local dev server (http://localhost:3000).
// See scripts/e2e/README.md for the test accounts these need.
// Covers server-side sessions and the account settings endpoints. It changes
// the "late" test account's name and password and puts both back.
const creds = require("./.accounts.json")
const B = process.env.BASE_URL || "http://localhost:3000"
let pass = 0, fail = 0
const ok = (name, cond, extra) => { if (cond) pass++; else fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  -> " + extra : ""}`) }

// A tiny browser: keeps its own cookie and sends a user agent.
function browser(userAgent) {
  let cookie = ""
  const call = async (method, path, body) => {
    const res = await fetch(B + path, {
      method,
      headers: { "Content-Type": "application/json", "User-Agent": userAgent, ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "manual",
    })
    const set = res.headers.getSetCookie?.().find((c) => c.startsWith("kotion-token="))
    if (set) cookie = set.split(";")[0] === "kotion-token=" ? "" : set.split(";")[0]
    let json = null
    try { json = await res.json() } catch {}
    return { status: res.status, json }
  }
  call.login = (account, password) => call("POST", "/api/auth/login", { email: account.email, password: password ?? account.password })
  call.hasCookie = () => cookie !== ""
  return call
}

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36"
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1"

;(async () => {
  const account = creds.late
  const other = creds.viewer
  const laptop = browser(MAC), phone = browser(PHONE), stranger = browser(MAC)

  let r = await laptop.login(account)
  ok("sign in on the first browser", r.status === 200, "status " + r.status)
  r = await phone.login(account)
  ok("sign in on the second browser", r.status === 200)
  await stranger.login(other)

  r = await laptop("GET", "/api/account/sessions")
  const list = r.json?.sessions ?? []
  ok("both browsers are listed", r.status === 200 && list.length >= 2, "count " + list.length)
  ok("this browser comes first and is marked", list[0]?.current === true && list[0]?.label === "Mac, Chrome", JSON.stringify(list[0]))
  const phoneRow = list.find((s) => s.label === "iPhone, Safari")
  ok("the phone is listed by device and browser", Boolean(phoneRow) && phoneRow.current === false)

  r = await stranger("DELETE", "/api/account/sessions/" + phoneRow.id)
  ok("another user cannot end this session", r.status === 404, "status " + r.status)
  r = await phone("GET", "/api/auth/me")
  ok("the phone is still signed in after that attempt", r.status === 200)

  r = await laptop("DELETE", "/api/account/sessions/" + list[0].id)
  ok("the current session cannot be ended through this endpoint", r.status === 400, r.json?.error)

  r = await laptop("DELETE", "/api/account/sessions/" + phoneRow.id)
  ok("the owner ends the phone session", r.status === 200)
  r = await phone("GET", "/api/documents")
  ok("the phone is signed out on its next request", r.status === 401, "status " + r.status)
  r = await laptop("GET", "/api/documents")
  ok("the first browser is still signed in", r.status === 200)

  // Profile
  r = await laptop("PATCH", "/api/account", { name: "   " })
  ok("a blank name is refused", r.status === 400, r.json?.error)
  r = await laptop("PATCH", "/api/account", { name: "QA Renamed" })
  ok("the name is updated", r.status === 200 && r.json?.user?.name === "QA Renamed")
  await laptop("PATCH", "/api/account", { name: account.name })

  // Password
  const temp = account.password + "-x9"
  await phone.login(account)
  r = await laptop("POST", "/api/account/password", { currentPassword: "wrong-password", newPassword: temp })
  ok("a wrong current password is refused", r.status === 400, r.json?.error)
  r = await laptop("POST", "/api/account/password", { currentPassword: account.password, newPassword: "short" })
  ok("a short new password is refused", r.status === 400, r.json?.error)
  r = await laptop("POST", "/api/account/password", { currentPassword: account.password, newPassword: account.password })
  ok("the same password is refused", r.status === 400, r.json?.error)
  r = await laptop("POST", "/api/account/password", { currentPassword: account.password, newPassword: temp })
  ok("the password is changed", r.status === 200, "status " + r.status)
  r = await laptop("GET", "/api/documents")
  ok("the browser that changed it stays signed in", r.status === 200)
  r = await phone("GET", "/api/documents")
  ok("the other browser is signed out by the change", r.status === 401, "status " + r.status)
  r = await browser(MAC).login(account)
  ok("the old password no longer signs in", r.status === 401)
  r = await phone.login(account, temp)
  ok("the new password signs in", r.status === 200)

  // Sign out everywhere
  r = await laptop("DELETE", "/api/account/sessions")
  ok("sign out everywhere succeeds and clears the cookie", r.status === 200 && !laptop.hasCookie())
  r = await phone("GET", "/api/documents")
  ok("every other browser is signed out too", r.status === 401)

  // Sign out ends the record
  const again = browser(MAC)
  await again.login(account, temp)
  const before = (await again("GET", "/api/account/sessions")).json?.sessions?.length
  r = await again("POST", "/api/auth/logout")
  ok("sign out succeeds", r.status === 200 && before === 1, "sessions before " + before)

  // Put the password back.
  const restore = browser(MAC)
  await restore.login(account, temp)
  r = await restore("POST", "/api/account/password", { currentPassword: temp, newPassword: account.password })
  ok("the original password is restored", r.status === 200)
  await restore("POST", "/api/auth/logout")

  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
})().catch((error) => { console.error("SCRIPT ERROR", error); process.exit(1) })
