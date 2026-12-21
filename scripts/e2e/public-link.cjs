// End-to-end checks of Herkese Açık Bağlantı (public read-only links) against
// a local dev server (http://localhost:3000): who may switch the link, what
// the public API and page return without a session, which files they serve,
// the trash rule, switching off and on, the session routes and the headers.
// See scripts/e2e/README.md for the test accounts these need.
//
// The last check sends many unknown tokens on purpose and trips the public
// link limiter for this address for 15 minutes. Valid links keep working
// meanwhile, but unknown ones answer 429, so restart the dev server before
// running the script again.
const creds = require("./.accounts.json")
const B = "http://localhost:3000"
let pass = 0, fail = 0
const ok = (name, cond, extra = "") => { if (cond) pass++; else fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  -> " + extra : ""}`) }

async function login(c) {
  const r = await fetch(B + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: c.email, password: c.password }) })
  if (!r.ok) throw new Error("login failed " + r.status)
  const cookie = (r.headers.get("set-cookie") || "").split(";")[0]
  const call = async (method, path, body, extraHeaders = {}) => { const res = await fetch(B + path, { method, headers: { "Content-Type": "application/json", cookie, ...extraHeaders }, body: body ? JSON.stringify(body) : undefined }); let json = null; try { json = await res.json() } catch {} ; return { status: res.status, json } }
  call.cookie = cookie
  return call
}

// A 1x1 PNG; the upload route checks the declared type, the browser shows it.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64")
const PDF = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(200, 0x20), Buffer.from("\n%%EOF\n")])

async function uploadImage(who) {
  const form = new FormData()
  form.append("file", new Blob([PNG], { type: "image/png" }), "a.png")
  const res = await fetch(B + "/api/upload", { method: "POST", headers: { cookie: who.cookie }, body: form })
  const json = await res.json()
  if (!res.ok) throw new Error("image upload failed " + res.status)
  return json.url
}

async function uploadAttachment(who, documentId) {
  const form = new FormData()
  form.append("file", new Blob([PDF]), "rapor.pdf")
  const res = await fetch(`${B}/api/documents/${documentId}/attachments`, { method: "POST", headers: { cookie: who.cookie }, body: form })
  const json = await res.json()
  if (!res.ok) throw new Error("attachment upload failed " + res.status)
  return json
}

// Requests without any cookie, as a visitor without an account.
const anon = (path, init = {}) => fetch(B + path, { redirect: "manual", ...init })
const tokenOf = (url) => (url || "").split("/p/")[1] || ""

;(async () => {
  const O = await login(creds.owner), E = await login(creds.editor), V = await login(creds.viewer), L = await login(creds.late)
  const tag = "P8-" + Date.now().toString(36)
  const mk = async (who, title, parentId) => (await who("POST", "/api/documents", { title, parentId })).json
  const idOf = (me) => me && (me.user ? me.user.id : me.id)
  const editorId = idOf((await E("GET", "/api/auth/me")).json)
  const ownerId = idOf((await O("GET", "/api/auth/me")).json)

  const S = await mk(O, tag + " public")
  const iE = await O("POST", "/api/invitations", { documentId: S.id, email: creds.editor.email, role: "EDITOR" }); await E("PATCH", "/api/invitations/" + iE.json.id, { status: "ACCEPTED" })
  const iV = await O("POST", "/api/invitations", { documentId: S.id, email: creds.viewer.email, role: "VIEWER" }); await V("PATCH", "/api/invitations/" + iV.json.id, { status: "ACCEPTED" })
  const child = await mk(O, tag + " child title", S.id)
  const priv = await mk(O, tag + " private sibling")
  const other = await mk(O, tag + " other page")

  const shownImage = await uploadImage(O)
  const hiddenImage = await uploadImage(O)
  const coverImage = await uploadImage(O)
  const ownAtt = await uploadAttachment(O, S.id)
  const otherAtt = await uploadAttachment(O, other.id)

  const p = (...content) => ({ type: "paragraph", content })
  const t = (text, marks) => (marks ? { type: "text", text, marks } : { type: "text", text })
  const content = {
    type: "doc",
    content: [
      p(t("Herkese açık metin. ")),
      p(
        t("uygulama içi", [{ type: "link", attrs: { href: "/documents/" + priv.id } }]),
        t(" "),
        { type: "pageMention", attrs: { pageId: priv.id, title: tag + " private sibling" } },
        t(" "),
        { type: "personMention", attrs: { userId: editorId, name: creds.editor.name } }
      ),
      { type: "image", attrs: { src: shownImage } },
      { type: "attachment", attrs: { attachmentId: ownAtt.id, name: "rapor.pdf", mimeType: "application/pdf", size: PDF.length } },
      { type: "attachment", attrs: { attachmentId: otherAtt.id, name: "başka.pdf", mimeType: "application/pdf", size: PDF.length } },
      { type: "pageLink", attrs: { pageId: priv.id, title: "Bağlı Sayfa", icon: null } },
      { type: "pageLink", attrs: { pageId: child.id, title: "Eski Bağlantı Adı", icon: hiddenImage } },
      { type: "subPage", attrs: { pageId: child.id, title: "Adsız", icon: null } },
    ],
  }
  let r = await O("PATCH", "/api/documents/" + S.id, { content, coverImage, icon: "lucide:Star:#337EA9" })
  ok("the test page is written", r.status === 200, String(r.status))

  const linkPath = "/api/documents/" + S.id + "/public-link"

  // --- who may see and switch the link ---
  r = await anon(linkPath)
  ok("status without a session answers 401", r.status === 401, String(r.status))
  r = await L("GET", linkPath)
  ok("an outsider gets 404 for the status", r.status === 404, String(r.status))
  r = await E("GET", linkPath)
  ok("an editor gets 403 for the status", r.status === 403, String(r.status))
  r = await V("GET", linkPath)
  ok("a viewer gets 403 for the status", r.status === 403, String(r.status))
  r = await E("POST", linkPath)
  ok("an editor cannot switch the link on", r.status === 403, String(r.status))
  r = await L("POST", linkPath)
  ok("an outsider cannot switch the link on", r.status === 404, String(r.status))
  r = await O("GET", linkPath)
  ok("the owner sees the link is off", r.status === 200 && r.json.enabled === false && r.json.url === null, JSON.stringify(r.json))
  r = await O("POST", linkPath, null, { "Sec-Fetch-Site": "cross-site" })
  ok("a cross-site switch is refused", r.status === 403, String(r.status))
  r = await O("POST", linkPath, null, { Origin: "https://evil.example.net" })
  ok("a switch from another origin is refused", r.status === 403, String(r.status))

  r = await O("POST", linkPath)
  const first = r.json && r.json.url
  const token = tokenOf(first)
  ok("the owner switches the link on and gets an address", r.status === 200 && r.json.enabled === true && /^http:\/\/localhost:3000\/p\/[A-Za-z0-9_-]{43}$/.test(first || "") && typeof r.json.since === "string", JSON.stringify(r.json))
  r = await O("POST", linkPath)
  ok("switching on again keeps the same address", r.status === 200 && r.json.url === first, r.json && r.json.url)
  r = await V("DELETE", linkPath)
  ok("a viewer cannot switch the link off", r.status === 403, String(r.status))
  r = await E("GET", "/api/documents/" + S.id)
  ok("the page itself does not hand out the token", r.status === 200 && !JSON.stringify(r.json).includes(token), String(r.status))

  // --- the public API without a session ---
  let res = await anon("/api/public/" + token)
  let body = await res.json().catch(() => null)
  ok("the public API answers without a session", res.status === 200, String(res.status))
  ok("it returns exactly title, icon, cover and content", body && JSON.stringify(Object.keys(body).sort()) === JSON.stringify(["content", "coverImage", "icon", "title"]), body && Object.keys(body).join(","))
  ok("it sets no cookie", res.headers.get("set-cookie") === null)
  ok("no-store, noindex and no referrer", /no-store/.test(res.headers.get("cache-control") || "") && /noindex/.test(res.headers.get("x-robots-tag") || "") && res.headers.get("referrer-policy") === "no-referrer", [res.headers.get("cache-control"), res.headers.get("x-robots-tag"), res.headers.get("referrer-policy")].join(" | "))
  const json = JSON.stringify(body)
  for (const [label, secret] of [
    ["the private page id", priv.id], ["the child page id", child.id], ["the page's own id", S.id],
    ["the editor's user id", editorId], ["the editor's name", creds.editor.name], ["the owner's name", creds.owner.name],
    ["the owner's e-mail", creds.owner.email], ["another page's attachment", otherAtt.id], ["a mentioned page title", "private sibling"],
    ["the owner's user id", ownerId], ["a private file address", "/api/files/"], ["an app link", "/documents/"], ["another page's attachment name", "başka.pdf"],
    ["a linked page's stored title", "Bağlı Sayfa"], ["a page link's old title", "Eski Bağlantı Adı"],
  ]) {
    ok("the content does not contain " + label, secret && !json.includes(secret))
  }
  ok("a sub-page shows its title as text", json.includes(tag + " child title"))
  ok("files point to the public route", json.includes(`/api/public/${token}/files/`))
  ok("a page link to a child shows the child's current title", (json.match(new RegExp(tag + " child title", "g")) || []).length === 2)
  ok("a page link to another page reads Erişilemeyen Sayfa", json.includes("Erişilemeyen Sayfa"))
  // Public file addresses carry an opaque key, never the upload path.
  const imageBlock = body && body.content.content.find((n) => n.type === "image")
  const shownFile = imageBlock && imageBlock.attrs.src
  const coverFile = body && body.coverImage
  const filePattern = new RegExp(`^/api/public/${token}/files/[A-Za-z0-9_-]{22}\\.png$`)
  ok("the image address is an opaque key", filePattern.test(shownFile || ""), shownFile)
  ok("the cover address is an opaque key", filePattern.test(coverFile || ""), coverFile)
  ok("the person mention reads @Kişi", json.includes('"name":"Kişi"'))

  // --- the public page ---
  res = await anon("/p/" + token)
  let html = await res.text()
  ok("the public page opens without a session", res.status === 200 && html.includes(tag + " public"), String(res.status))
  ok("the page is not indexed", /<meta name="robots" content="noindex/.test(html) && /noindex/.test(res.headers.get("x-robots-tag") || ""))
  ok("the page sends no referrer and is not cached", res.headers.get("referrer-policy") === "no-referrer" && /no-store/.test(res.headers.get("cache-control") || ""), [res.headers.get("referrer-policy"), res.headers.get("cache-control")].join(" | "))
  ok("the page does not reveal the owner or the page id", !html.includes(creds.owner.email) && !html.includes(creds.owner.name) && !html.includes(S.id))
  ok("the page cannot be framed", (res.headers.get("x-frame-options") || "") === "DENY")
  res = await fetch(B + "/p/" + token, { redirect: "manual", headers: { cookie: O.cookie } })
  ok("a signed-in visitor is not redirected and gets no new cookie", res.status === 200 && res.headers.get("set-cookie") === null, String(res.status))

  // --- files and attachments ---
  const uploadPathUrl = (u) => `/api/public/${token}/files/` + u.replace(/^\/api\/files\//, "")
  res = await anon(shownFile)
  const bytes = Buffer.from(await res.arrayBuffer())
  ok("a file the page shows is served publicly", res.status === 200 && bytes.equals(PNG) && res.headers.get("content-type") === "image/png", String(res.status))
  ok("the file is not cached", /no-store/.test(res.headers.get("cache-control") || ""))
  res = await anon(coverFile)
  ok("the cover is served publicly", res.status === 200, String(res.status))
  for (const path of [
    uploadPathUrl(shownImage),
    uploadPathUrl(hiddenImage),
    `/api/public/${token}/files/${encodeURIComponent(shownImage.replace(/^\/api\/files\//, ""))}`,
    `/api/public/${token}/files/${encodeURIComponent(hiddenImage.replace(/^\/api\/files\//, ""))}`,
    `/api/public/${token}/files/attachments/${S.id}/x.pdf`,
    `/api/public/${token}/files/${shownImage.replace(/^\/api\/files\//, "").replace("/", "/%2e%2e/")}`,
  ]) {
    res = await anon(path)
    ok("refused: " + path.replace(token, "<token>"), res.status === 404, String(res.status))
  }
  res = await anon(`/api/public/${token}/attachments/${ownAtt.id}`)
  const pdf = Buffer.from(await res.arrayBuffer())
  ok("the page's own attachment downloads publicly", res.status === 200 && pdf.equals(PDF) && (res.headers.get("content-disposition") || "").startsWith("attachment;"), String(res.status))
  res = await anon(`/api/public/${token}/attachments/${ownAtt.id}`, { method: "HEAD" })
  ok("HEAD works for the attachment", res.status === 200, String(res.status))
  res = await anon(`/api/public/${token}/attachments/${otherAtt.id}`)
  ok("another page's attachment is not served, even when a block names it", res.status === 404, String(res.status))
  res = await anon(`/api/public/${token}/attachments/does-not-exist`)
  ok("an unknown attachment answers 404", res.status === 404, String(res.status))

  // --- the session routes still need a session ---
  for (const path of ["/api/documents/" + S.id, shownImage, ownAtt.url, "/api/auth/me", "/api/documents/" + S.id + "/version"]) {
    res = await anon(path)
    ok("still needs a session: " + path.replace(S.id, "<id>").replace(/[a-f0-9-]{36}/, "<file>"), res.status === 401, String(res.status))
  }
  res = await anon("/documents/" + S.id)
  ok("the app page still redirects to sign-in", res.status === 307 && (res.headers.get("location") || "").includes("/login"), String(res.status))

  // --- unknown and malformed tokens look the same ---
  const notFound = async (path) => { const x = await anon(path); return { status: x.status, text: await x.text() } }
  const a = await notFound("/api/public/" + "A".repeat(43))
  const b = await notFound("/api/public/short")
  const c = await notFound(shownFile.replace(token, "A".repeat(43)))
  ok("unknown, malformed and file-under-unknown answer the same 404", a.status === 404 && b.status === 404 && c.status === 404 && a.text === b.text && b.text === c.text, [a.status, b.status, c.status].join(","))
  res = await anon("/p/" + "A".repeat(43))
  ok("an unknown public page answers 404", res.status === 404, String(res.status))

  // --- trash ---
  await O("PATCH", "/api/documents/" + S.id, { isArchived: true })
  const trashed = await notFound("/api/public/" + token)
  ok("a page in the trash answers like an unknown link", trashed.status === 404 && trashed.text === a.text, String(trashed.status))
  res = await anon(shownFile)
  ok("its files are not served while it is in the trash", res.status === 404, String(res.status))
  r = await O("POST", "/api/documents/" + S.id + "/public-link")
  ok("a trashed page cannot get a new link", r.status === 409 || (r.status === 200 && r.json.url === first), String(r.status))
  await O("PATCH", "/api/documents/" + S.id, { isArchived: false })
  res = await anon("/api/public/" + token)
  ok("restoring the page makes the same link work again", res.status === 200, String(res.status))

  // A public child under a trashed parent.
  r = await O("POST", "/api/documents/" + child.id + "/public-link")
  const childToken = tokenOf(r.json && r.json.url)
  ok("the child gets its own link", r.status === 200 && childToken && childToken !== token, String(r.status))
  res = await anon("/api/public/" + childToken)
  ok("the child's link works", res.status === 200, String(res.status))
  await O("PATCH", "/api/documents/" + S.id, { isArchived: true })
  res = await anon("/api/public/" + childToken)
  ok("a page under a trashed parent is not served", res.status === 404, String(res.status))
  await O("PATCH", "/api/documents/" + S.id, { isArchived: false })
  res = await anon("/api/public/" + childToken)
  ok("after the restore the child's link works again", res.status === 200, String(res.status))

  // --- switching off and on ---
  r = await O("DELETE", linkPath, null, { "Sec-Fetch-Site": "cross-site" })
  ok("a cross-site switch-off is refused", r.status === 403, String(r.status))
  r = await O("DELETE", linkPath)
  ok("the owner switches the link off", r.status === 200 && r.json.enabled === false, JSON.stringify(r.json))
  res = await anon("/api/public/" + token)
  ok("the old address stops working", res.status === 404, String(res.status))
  res = await anon("/p/" + token)
  ok("the old page answers 404", res.status === 404, String(res.status))
  res = await anon(shownFile)
  ok("files under the old address stop working", res.status === 404, String(res.status))
  r = await O("POST", linkPath)
  const second = tokenOf(r.json && r.json.url)
  ok("switching on again gives a different address", r.status === 200 && second && second !== token, String(r.status))
  res = await anon("/api/public/" + token)
  ok("the first address stays dead", res.status === 404, String(res.status))
  res = await anon("/api/public/" + second)
  ok("the new address works", res.status === 200, String(res.status))

  // --- stale files under a valid link are not counted ---
  let staleOk = true
  for (let i = 0; i < 40; i++) {
    const x = await anon(`/api/public/${second}/files/stale${i}.png`)
    if (x.status !== 404) staleOk = false
  }
  ok("unknown files under a valid link answer 404", staleOk)
  res = await anon("/api/public/" + "Y".repeat(43))
  ok("they are not counted as misses", res.status === 404, String(res.status))

  // --- limiter (last: blocks unknown links from this address for 15 minutes) ---
  let limited = null
  for (let i = 0; i < 40 && !limited; i++) {
    const x = await anon("/api/public/" + "Z".repeat(42) + String.fromCharCode(65 + (i % 26)))
    if (x.status === 429) limited = x
  }
  ok("many unknown tokens from one address are slowed down", limited !== null && Number(limited.headers.get("retry-after")) > 0)
  res = await anon("/api/public/" + second)
  ok("while limited, a valid token still answers", res.status === 200, String(res.status))
  res = await anon(`/api/public/${second}/files/stale.png`)
  ok("while limited, an unknown file under a valid token answers 404", res.status === 404, String(res.status))
  res = await anon("/api/public/" + "X".repeat(43))
  ok("while limited, an unknown token answers 429", res.status === 429, String(res.status))

  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
