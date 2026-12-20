// End-to-end checks against a local dev server (http://localhost:3000).
// See scripts/e2e/README.md for the test accounts these need.
const creds = require("./.accounts.json")
const B = "http://localhost:3000"
let pass = 0, fail = 0
const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  -> " + extra : ""}`) }
async function login(c) {
  const r = await fetch(B + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: c.email, password: c.password }) })
  if (!r.ok) throw new Error("login failed " + r.status)
  const cookie = (r.headers.get("set-cookie") || "").split(";")[0]
  return async (method, path, body) => { const res = await fetch(B + path, { method, headers: { "Content-Type": "application/json", cookie }, body: body ? JSON.stringify(body) : undefined }); let json = null; try { json = await res.json() } catch {} ; return { status: res.status, json } }
}
;(async () => {
  const O = await login(creds.owner), E = await login(creds.editor), V = await login(creds.viewer)
  const tag = "P3-" + Date.now().toString(36)
  const mk = async (who, title, parentId, content) => (await who("POST", "/api/documents", { title, parentId, content })).json
  const para = (t) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: t }] }] })

  // restore brings back what went to the trash together
  const P = await mk(O, tag + " parent")
  const early = await mk(O, tag + " trashed earlier", P.id)
  await O("PATCH", "/api/documents/" + early.id, { isArchived: true })
  await new Promise((r) => setTimeout(r, 20))
  const c1 = await mk(O, tag + " child 1", P.id), c2 = await mk(O, tag + " child 2", P.id)
  const g = await mk(O, tag + " grandchild", c1.id)
  await O("PATCH", "/api/documents/" + P.id, { isArchived: true })
  let r = await O("PATCH", "/api/documents/" + P.id, { isArchived: false })
  const kids = (await O("GET", "/api/documents?parentId=" + P.id)).json.map((d) => d.title)
  const gd = (await O("GET", "/api/documents/" + g.id)).json
  const ed = (await O("GET", "/api/documents/" + early.id)).json
  ok("restoring a page restores the children trashed with it", r.status === 200 && kids.length === 2 && gd.isArchived === false, kids.length + " children listed")
  ok("a child trashed separately earlier stays in the trash", ed.isArchived === true)

  // shared tree listing
  const S = await mk(O, tag + " shared root")
  const iE = await O("POST", "/api/invitations", { documentId: S.id, email: creds.editor.email, role: "EDITOR" }); await E("PATCH", "/api/invitations/" + iE.json.id, { status: "ACCEPTED" })
  const iV = await O("POST", "/api/invitations", { documentId: S.id, email: creds.viewer.email, role: "VIEWER" }); await V("PATCH", "/api/invitations/" + iV.json.id, { status: "ACCEPTED" })
  const oc = await mk(O, tag + " owner child", S.id, para("Kırmızı kalem IĞDIR notu"))
  const ec = await mk(E, tag + " editor child", S.id)
  for (const [name, who] of [["owner", O], ["editor", E], ["viewer", V]]) {
    const l = (await who("GET", "/api/documents?parentId=" + S.id)).json
    ok(`${name} sees both children of the shared page`, Array.isArray(l) && l.length === 2, "listed " + (l?.length))
  }
  r = await V("GET", "/api/documents?parentId=" + P.id)
  ok("children of a page without access are not listed", Array.isArray(r.json) && r.json.length === 0)

  // new page position and favourites
  const a = await mk(O, tag + " A", S.id); await O("PATCH", "/api/documents/reorder", { orderedIds: [a.id, ec.id, oc.id] })
  const z = await mk(O, tag + " Z", S.id)
  const order = (await O("GET", "/api/documents?parentId=" + S.id)).json.map((d) => d.title.replace(tag + " ", ""))
  ok("a new page goes to the end after reordering", order[order.length - 1] === "Z", order.join(", "))
  await O("PATCH", "/api/documents/" + oc.id, { isFavorite: true })
  const favs = (await O("GET", "/api/documents?favorites=true")).json.map((d) => d.id)
  ok("a favourited child page is listed in favourites", favs.includes(oc.id))

  // search
  const s = async (who, q) => (await who("GET", "/api/search?q=" + encodeURIComponent(q))).json
  const T = await mk(O, "İstanbul Notları " + tag, null, para("DİKKAT edilecekler listesi"))
  const has = (list, id) => Array.isArray(list) && list.some((d) => d.id === id)
  ok("upper-case query finds a title (NOTLARI)", has(await s(O, "NOTLARI " + tag.toUpperCase()), T.id) || has(await s(O, "NOTLARI"), T.id))
  ok("query without Turkish letters finds the title (istanbul notlari)", has(await s(O, "istanbul notlari"), T.id))
  ok("content match with dotless i (ığdır) ", has(await s(O, "ığdır"), oc.id))
  ok("content match typed in ASCII (kirmizi)", has(await s(O, "kirmizi"), oc.id))
  const dk = (await s(O, "dikkat")).find((d) => d.id === T.id)
  ok("a content match is reported as content with a snippet", dk && dk.matchedIn === "content" && /DİKKAT/.test(dk.snippet || ""), dk && dk.matchedIn + " / " + dk.snippet)
  ok("a lone % only matches pages that contain a percent sign", (await s(O, "%")).every((d) => d.title.includes("%") || (d.snippet || "").includes("%")))
  ok("viewer finds the owner's child page through the shared tree", has(await s(V, "kirmizi"), oc.id))
  ok("an unrelated account does not find it", !has(await s(await login(creds.late), "kirmizi"), oc.id))
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
})().catch((e) => { console.error("SCRIPT ERROR", e); process.exit(2) })
