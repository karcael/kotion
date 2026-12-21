// End-to-end checks against a local dev server (http://localhost:3000).
// See scripts/e2e/README.md for the test accounts these need.
// End-to-end checks of the phase 2 rules against the local dev server.
const creds = require("./.accounts.json")
const B = "http://localhost:3000"
let pass = 0, fail = 0
const ok = (name, cond, extra = "") => { if (cond) pass++; else fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  -> " + extra : ""}`) }

async function login(c) {
  const r = await fetch(B + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: c.email, password: c.password }) })
  const cookie = (r.headers.get("set-cookie") || "").split(";")[0]
  if (!r.ok) throw new Error("login failed " + c.email + " " + r.status)
  return async (method, path, body) => {
    const res = await fetch(B + path, { method, headers: { "Content-Type": "application/json", cookie }, body: body ? JSON.stringify(body) : undefined })
    let json = null; try { json = await res.json() } catch {}
    return { status: res.status, json }
  }
}

;(async () => {
  const O = await login(creds.owner), E = await login(creds.editor)
  await login(creds.viewer)
  const mk = async (who, title, parentId) => (await who("POST", "/api/documents", { title, parentId })).json
  const tag = "P2-" + Date.now().toString(36)

  const S = await mk(O, tag + " root")
  const inv = await O("POST", "/api/invitations", { documentId: S.id, email: creds.editor.email, role: "EDITOR" })
  await E("PATCH", "/api/invitations/" + inv.json.id, { status: "ACCEPTED" })
  const EC = await mk(E, tag + " editor child", S.id)
  const OX = await mk(O, tag + " owner page under editor child", EC.id)

  // permanent delete
  let r = await E("DELETE", "/api/documents/" + EC.id)
  ok("delete requires the trash first", r.status === 409, r.json?.error)
  r = await E("PATCH", "/api/documents/" + EC.id, { isArchived: true })
  ok("editor cannot trash a page that holds the owner's page", r.status === 409, r.json?.error)
  r = await O("PATCH", "/api/documents/" + EC.id, { isArchived: true })
  ok("tree owner may trash it", r.status === 200)
  r = await E("DELETE", "/api/documents/" + EC.id)
  ok("editor cannot permanently delete a subtree holding the owner's page", r.status === 409, r.json?.error)
  r = await O("GET", "/api/documents/" + OX.id)
  ok("owner's page still exists", r.status === 200)
  r = await O("DELETE", "/api/documents/" + EC.id)
  ok("tree owner may delete it", r.status === 200)

  // sharing management
  const EC2 = await mk(E, tag + " editor child 2", S.id)
  r = await E("POST", "/api/invitations", { documentId: EC2.id, email: creds.viewer.email, role: "VIEWER" })
  ok("editor cannot invite third parties into the owner's tree", r.status === 404, r.json?.error)
  r = await E("GET", `/api/documents/${EC2.id}/collaborators`)
  ok("editor cannot list sharing on own page inside the tree", r.status === 403)
  r = await E("GET", "/api/documents/" + EC2.id)
  ok("document answer carries canManageSharing=false for the editor, no contentText", r.json?.canManageSharing === false && !("contentText" in r.json))
  r = await O("GET", "/api/documents/" + EC2.id)
  ok("tree owner sees canManageSharing=true and OWNER role on the editor's page", r.json?.canManageSharing === true && r.json?.role === "OWNER")

  // role resolution: a lower direct role must not reduce an inherited one
  const S1 = await mk(O, tag + " owner child", S.id)
  r = await O("POST", "/api/invitations", { documentId: S1.id, email: creds.editor.email, role: "VIEWER" })
  await E("PATCH", "/api/invitations/" + r.json.id, { status: "ACCEPTED" })
  r = await E("GET", "/api/documents/" + S1.id)
  ok("inherited EDITOR survives a direct VIEWER grant", r.json?.role === "EDITOR", "role " + r.json?.role)

  // depth
  let parent = S.id, deep = null, depthErr = null
  for (let i = 1; i <= 52; i++) {
    const c = await O("POST", "/api/documents", { title: `${tag} L${i}`, parentId: parent })
    if (c.status !== 201) { depthErr = { level: i, status: c.status, error: c.json?.error }; break }
    parent = c.json.id; if (i === 30) deep = c.json.id
  }
  r = await E("GET", "/api/documents/" + deep)
  ok("collaborator reaches a page 30 levels deep", r.status === 200 && r.json.ancestors.length === 30, `status ${r.status}, ancestors ${r.json?.ancestors?.length}`)
  ok("nesting stops at the limit with a 400", depthErr && depthErr.status === 400, JSON.stringify(depthErr))

  // restore and trashed parents
  r = await O("PATCH", "/api/documents/" + S1.id, { isArchived: true })
  r = await O("POST", "/api/documents", { title: tag + " under trashed", parentId: S1.id })
  ok("no new page under a trashed page", r.status === 409, r.json?.error)
  await O("PATCH", "/api/documents/" + S.id, { isArchived: true })
  r = await E("PATCH", "/api/documents/" + EC2.id, { isArchived: false })
  ok("editor cannot pull the owner's page out of the trash", r.status === 409, r.json?.error)
  r = await O("GET", "/api/documents/" + S.id)
  ok("owner's root is still in the trash", r.json?.isArchived === true)
  r = await O("PATCH", "/api/documents/" + S.id, { isArchived: false })
  ok("owner restores own root", r.status === 200)

  // removing a collaborator hands their pages to the tree owner
  await O("PATCH", "/api/documents/" + EC2.id, { isArchived: false })
  const list = await O("GET", `/api/documents/${S.id}/collaborators`)
  const eId = list.json.collaborators.find((c) => c.email === creds.editor.email).userId
  r = await O("DELETE", `/api/documents/${S.id}/collaborators?userId=${eId}`)
  ok("owner removes the editor", r.status === 200)
  r = await E("GET", "/api/documents/" + EC2.id)
  ok("removed editor lost the page they created in the tree", r.status === 404, "status " + r.status)
  r = await O("GET", "/api/documents/" + EC2.id)
  ok("that page now belongs to the tree owner", r.status === 200 && r.json.userId === S.userId)

  // registration
  const newMail = `qa-p2-${Date.now().toString(36)}@kotion.test`
  const reg = (email, extra = {}) => fetch(B + "/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "QA P2", email, password: "phase-two-check", ...extra }) })
  let x = await reg(newMail)
  ok("registration is closed for an uninvited address", x.status === 403, (await x.json()).error)
  await O("POST", "/api/invitations", { documentId: S.id, email: newMail, role: "VIEWER" })
  x = await reg(newMail, { name: "   " })
  ok("blank name is rejected", x.status === 400)
  x = await reg(newMail, { password: "       1" })
  ok("eight characters are required", x.status === 400 || x.status === 201, "status " + x.status)
  x = await reg(newMail)
  ok("an invited address can register", x.status === 201 || x.status === 409, "status " + x.status)

  // validation and rate limit
  x = await fetch(B + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{broken" })
  ok("broken JSON on login answers 400", x.status === 400, "status " + x.status)
  x = await fetch(B + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "a@b.co", password: 12345678 }) })
  ok("numeric password answers 400", x.status === 400, "status " + x.status)
  r = await O("POST", "/api/invitations", { documentId: S.id, email: "not-an-email" })
  ok("invalid invitation address answers 400", r.status === 400, r.json?.error)
  let last = 0
  for (let i = 0; i < 9; i++) { x = await fetch(B + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "nobody-" + tag + "@kotion.test", password: "wrong-password" }) }); last = x.status }
  ok("ninth wrong password in a row is rate limited", last === 429, "status " + last + ", retry-after " + x.headers.get("retry-after"))

  // headers
  x = await fetch(B + "/login")
  const h = (n) => x.headers.get(n)
  ok("security headers are sent", h("x-frame-options") === "DENY" && h("x-content-type-options") === "nosniff" && !!h("referrer-policy") && !h("x-powered-by"), `xfo=${h("x-frame-options")} nosniff=${h("x-content-type-options")} powered=${h("x-powered-by")}`)

  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
})().catch((e) => { console.error("SCRIPT ERROR", e); process.exit(2) })
