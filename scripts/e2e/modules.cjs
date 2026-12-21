// End-to-end checks of the v1.9.0 modules against a local dev server
// (http://localhost:3000): attachments (upload, download, delete), link
// preview, page titles and people.
// See scripts/e2e/README.md for the test accounts these need.
const creds = require("./.accounts.json")
const B = "http://localhost:3000"
let pass = 0, fail = 0
const ok = (name, cond, extra = "") => { if (cond) pass++; else fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  -> " + extra : ""}`) }

async function login(c) {
  const r = await fetch(B + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: c.email, password: c.password }) })
  if (!r.ok) throw new Error("login failed " + r.status)
  const cookie = (r.headers.get("set-cookie") || "").split(";")[0]
  const call = async (method, path, body) => { const res = await fetch(B + path, { method, headers: { "Content-Type": "application/json", cookie }, body: body ? JSON.stringify(body) : undefined }); let json = null; try { json = await res.json() } catch {} ; return { status: res.status, json } }
  call.cookie = cookie
  return call
}

async function upload(who, documentId, name, bytes, extraHeaders = {}) {
  const form = new FormData()
  form.append("file", new Blob([bytes]), name)
  const headers = { ...extraHeaders }
  if (who) headers.cookie = who.cookie
  const res = await fetch(`${B}/api/documents/${documentId}/attachments`, { method: "POST", headers, body: form })
  let json = null; try { json = await res.json() } catch {}
  return { status: res.status, json }
}

const download = (who, path) => fetch(B + path, { headers: who ? { cookie: who.cookie } : {} })

async function removeAttachment(who, id, extraHeaders = {}) {
  const headers = { ...extraHeaders }
  if (who) headers.cookie = who.cookie
  const res = await fetch(`${B}/api/attachments/${id}`, { method: "DELETE", headers })
  let json = null; try { json = await res.json() } catch {}
  return { status: res.status, json }
}

const PDF = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(200, 0x20), Buffer.from("\n%%EOF\n")])

;(async () => {
  const O = await login(creds.owner), E = await login(creds.editor), V = await login(creds.viewer), L = await login(creds.late)
  const tag = "P7-" + Date.now().toString(36)
  const mk = async (who, title, parentId) => (await who("POST", "/api/documents", { title, parentId })).json

  const S = await mk(O, tag + " shared")
  const iE = await O("POST", "/api/invitations", { documentId: S.id, email: creds.editor.email, role: "EDITOR" }); await E("PATCH", "/api/invitations/" + iE.json.id, { status: "ACCEPTED" })
  const iV = await O("POST", "/api/invitations", { documentId: S.id, email: creds.viewer.email, role: "VIEWER" }); await V("PATCH", "/api/invitations/" + iV.json.id, { status: "ACCEPTED" })
  const child = await mk(O, tag + " child", S.id)
  const priv = await mk(O, tag + " private")

  // --- attachments: upload ---
  let r = await upload(null, S.id, "a.pdf", PDF)
  ok("upload without a session is refused", r.status === 401, String(r.status))
  r = await upload(L, S.id, "a.pdf", PDF)
  ok("upload to a page without access answers 404", r.status === 404, String(r.status))
  r = await upload(V, S.id, "a.pdf", PDF)
  ok("a viewer cannot upload", r.status === 403, String(r.status))
  r = await upload(O, S.id, "a.pdf", PDF, { "Sec-Fetch-Site": "cross-site" })
  ok("a cross-site upload is refused", r.status === 403, String(r.status))
  r = await upload(O, S.id, "sayfa.html", Buffer.from("<html><script>alert(1)</script></html>"))
  ok("an HTML file is refused", r.status === 400, r.json && r.json.error)
  r = await upload(O, S.id, "resim.pdf", Buffer.from("this is not a pdf"))
  ok("content that does not match the extension is refused", r.status === 400, r.json && r.json.error)
  r = await upload(O, S.id, "bos.txt", Buffer.alloc(0))
  ok("an empty file is refused", r.status === 400, r.json && r.json.error)
  r = await upload(O, S.id, "buyuk.txt", Buffer.alloc(26 * 1024 * 1024, 0x61))
  ok("a file over 25 MB is refused", r.status === 413, r.json && r.json.error)
  r = await upload(O, S.id, "orta.txt", Buffer.alloc(12 * 1024 * 1024, 0x61))
  ok("a 12 MB file arrives whole (proxy body limit not in the way)", r.status === 201 && r.json.size === 12 * 1024 * 1024, r.status + " " + (r.json && (r.json.size || r.json.error)))
  const big = r.json
  r = await upload(E, child.id, "../../Bütçe Raporu ğüşiöç.pdf", PDF)
  ok("an editor uploads to a child of the shared page", r.status === 201, String(r.status))
  const att = r.json
  ok("the stored name keeps Turkish letters and drops the path", att && att.name === "Bütçe Raporu ğüşiöç.pdf", att && att.name)
  ok("the answer does not reveal the stored file name", att && !("storedName" in att) && att.url === "/api/attachments/" + att.id)

  // --- attachments: download ---
  let d = await download(null, att.url)
  ok("download without a session is refused", d.status === 401, String(d.status))
  d = await download(L, att.url)
  ok("download without page access answers 404", d.status === 404, String(d.status))
  d = await download(V, att.url)
  const body = Buffer.from(await d.arrayBuffer())
  ok("a viewer downloads the file intact", d.status === 200 && body.equals(PDF), d.status + " " + body.length)
  const cd = d.headers.get("content-disposition") || ""
  ok("served as a download with nosniff and no-store", cd.startsWith("attachment;") && cd.includes("filename*=UTF-8''") && d.headers.get("x-content-type-options") === "nosniff" && /no-store/.test(d.headers.get("cache-control") || ""), cd)
  d = await download(O, "/api/attachments/does-not-exist")
  ok("an unknown attachment answers 404", d.status === 404, String(d.status))
  for (const p of [`/api/files/attachments/${child.id}/`, `/api/files/Attachments/${child.id}/x.pdf`, `/api/files/attachments`, `/api/files/x/../attachments/${child.id}/x.pdf`]) {
    d = await download(O, p)
    ok("the files route refuses " + p.replace(child.id, "<id>"), d.status === 404 || d.status === 403, String(d.status))
  }

  // --- attachments: delete one file ---
  r = await upload(O, S.id, "silinecek.pdf", PDF)
  const del = r.json
  ok("a file to delete is uploaded", r.status === 201 && del && del.id, String(r.status))
  r = await removeAttachment(null, del.id)
  ok("delete without a session is refused", r.status === 401, String(r.status))
  r = await removeAttachment(V, del.id)
  ok("a viewer cannot delete an attachment", r.status === 403 && r.json && r.json.error === "Bu sayfayı düzenleme yetkin yok.", r.status + " " + JSON.stringify(r.json))
  r = await removeAttachment(L, del.id)
  ok("delete without page access answers 404", r.status === 404, String(r.status))
  r = await removeAttachment(E, del.id, { "Sec-Fetch-Site": "cross-site" })
  ok("a cross-site delete is refused", r.status === 403, String(r.status))
  r = await removeAttachment(E, del.id, { Origin: "https://evil.example.net" })
  ok("a delete from another origin without Sec-Fetch-Site is refused", r.status === 403, String(r.status))
  d = await download(O, del.url)
  ok("the file is still there after the refused deletes", d.status === 200, String(d.status))
  // Origin of this server without Sec-Fetch-Site, as an older browser sends it.
  r = await removeAttachment(E, del.id, { Origin: B })
  ok("an editor deletes the attachment", r.status === 200 && r.json && r.json.success === true, r.status + " " + JSON.stringify(r.json))
  d = await download(O, del.url)
  ok("after the delete the download answers 404", d.status === 404, String(d.status))
  d = await fetch(B + del.url, { method: "HEAD", headers: { cookie: O.cookie } })
  ok("after the delete HEAD answers 404 too (the block reports a missing file)", d.status === 404, String(d.status))
  r = await removeAttachment(E, del.id)
  ok("deleting it again answers 404", r.status === 404, String(r.status))
  r = await removeAttachment(O, "does-not-exist")
  ok("deleting an unknown attachment answers 404", r.status === 404, String(r.status))
  r = await upload(O, S.id, "a.pdf", PDF, { Origin: "https://evil.example.net" })
  ok("an upload from another origin without Sec-Fetch-Site is refused", r.status === 403, String(r.status))

  // --- attachments: trash and deletion ---
  await O("PATCH", "/api/documents/" + S.id, { isArchived: true })
  r = await upload(O, child.id, "a.pdf", PDF)
  ok("no upload under a page that is in the trash", r.status === 409, String(r.status))
  await O("PATCH", "/api/documents/" + S.id, { isArchived: false })
  const gone = await mk(O, tag + " to delete")
  r = await upload(O, gone.id, "a.pdf", PDF)
  const goneUrl = r.json.url
  await O("PATCH", "/api/documents/" + gone.id, { isArchived: true }); await O("DELETE", "/api/documents/" + gone.id)
  d = await download(O, goneUrl)
  ok("after the page is deleted for good the attachment answers 404", d.status === 404, String(d.status))

  // --- link preview ---
  const lp = (who, url) => who("POST", "/api/link-preview", { url })
  r = await fetch(B + "/api/link-preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: "https://example.com" }) })
  ok("link preview needs a session", r.status === 401, String(r.status))
  for (const url of ["http://127.0.0.1/", "http://localhost:3000/api/auth/me", "http://169.254.169.254/latest/meta-data/", "http://[::1]/", "http://192.168.50.184/", "http://2130706433/", "http://0x7f.1/", "http://[::ffff:10.0.0.1]/", "ftp://example.com/", "file:///etc/passwd", "http://user:pw@example.com/", "http://example.com:8080/", "http://db/"]) {
    r = await lp(O, url)
    ok("refused: " + url, r.status === 400 && !("title" in (r.json || {})), r.status + " " + JSON.stringify(r.json))
  }
  r = await lp(O, "")
  ok("an empty address is refused", r.status === 400, String(r.status))

  // --- page titles ---
  r = await L("POST", "/api/documents/titles", { ids: [S.id, child.id, priv.id] })
  ok("titles: nothing for an account without access", r.status === 200 && r.json.length === 0, JSON.stringify(r.json))
  r = await V("POST", "/api/documents/titles", { ids: [S.id, child.id, priv.id, "nope"] })
  ok("titles: a viewer gets the shared page and its child, not the private page", r.status === 200 && r.json.length === 2 && r.json.every((p) => p.id !== priv.id), JSON.stringify(r.json && r.json.map((p) => p.title)))
  await O("PATCH", "/api/documents/" + child.id, { isArchived: true })
  r = await V("POST", "/api/documents/titles", { ids: [child.id] })
  ok("titles: a page in the trash is left out", r.status === 200 && r.json.length === 0)
  await O("PATCH", "/api/documents/" + child.id, { isArchived: false })
  r = await V("POST", "/api/documents/titles", { ids: Array.from({ length: 101 }, (_, i) => "id" + i) })
  ok("titles: more than 100 ids are refused", r.status === 400, String(r.status))

  // --- people ---
  r = await L("GET", `/api/documents/${S.id}/people`)
  ok("people: 404 without access", r.status === 404, String(r.status))
  r = await V("GET", `/api/documents/${child.id}/people`)
  const text = JSON.stringify(r.json)
  ok("people: a viewer of the parent sees owner, editor and viewer on the child", r.status === 200 && r.json.length === 3, text)
  ok("people: no e-mail addresses in the answer", !text.includes("@") && r.json.every((p) => Object.keys(p).sort().join() === "id,name"))
  r = await O("GET", `/api/documents/${priv.id}/people`)
  ok("people: a private page lists only its owner", r.status === 200 && r.json.length === 1, JSON.stringify(r.json && r.json.length))

  // --- headers ---
  const page = await fetch(B + "/login")
  const csp = page.headers.get("content-security-policy") || ""
  ok("CSP keeps frame-ancestors none and lists the embed origins", csp.includes("frame-ancestors 'none'") && csp.includes("frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://www.google.com https://www.openstreetmap.org"), csp)

  // tidy up the large test file's page content is left; pages stay for manual checks
  void big
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
})().catch((e) => { console.error("SCRIPT ERROR", e); process.exit(2) })
