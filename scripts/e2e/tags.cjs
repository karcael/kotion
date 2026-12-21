// End-to-end checks of personal tags against a local dev server
// (http://localhost:3000): own tags only, nobody else can see, change or
// attach them, viewers tag shared pages privately, read access and trash
// rules, Turkish case rule for names, page counts and the tag filter
// following current access.
// See scripts/e2e/README.md for the test accounts these need.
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

;(async () => {
  const O = await login(creds.owner), E = await login(creds.editor), V = await login(creds.viewer), L = await login(creds.late)
  const run = Date.now().toString(36)
  const mk = async (who, title, parentId) => (await who("POST", "/api/documents", { title, parentId })).json
  const tagsOf = async (who, docId) => (await who("GET", `/api/documents/${docId}/tags`)).json
  const myTags = async (who) => (await who("GET", "/api/tags")).json
  const countOf = async (who, tagId) => ((await myTags(who)).find((t) => t.id === tagId) || {}).pageCount
  const pagesOf = async (who, tagId) => (await who("GET", `/api/tags/${tagId}/documents`)).json
  const created = [] // [who, tagId] for the clean-up at the end

  const S = await mk(O, "P8T-" + run + " shared")
  const iE = await O("POST", "/api/invitations", { documentId: S.id, email: creds.editor.email, role: "EDITOR" }); await E("PATCH", "/api/invitations/" + iE.json.id, { status: "ACCEPTED" })
  const iV = await O("POST", "/api/invitations", { documentId: S.id, email: creds.viewer.email, role: "VIEWER" }); await V("PATCH", "/api/invitations/" + iV.json.id, { status: "ACCEPTED" })
  const child = await mk(O, "P8T-" + run + " child", S.id)
  const priv = await mk(O, "P8T-" + run + " private")

  // --- creating tags ---
  let r = await O("POST", "/api/tags", { name: `  İş ${run}  `, color: "green" })
  ok("a tag is created with a cleaned name", r.status === 201 && r.json.name === `İş ${run}` && r.json.color === "green" && r.json.pageCount === 0, r.status + " " + JSON.stringify(r.json))
  const work = r.json; created.push([O, work.id])
  r = await O("POST", "/api/tags", { name: `İŞ ${run}`.toLocaleUpperCase("tr-TR") })
  ok("the same name in other case is refused (İŞ and iş are one tag)", r.status === 409 && r.json.error === "Bu adda bir etiketin zaten var.", r.status + " " + JSON.stringify(r.json))
  r = await O("POST", "/api/tags", { name: `iş ${run}` })
  ok("the same name in lower case is refused too", r.status === 409, String(r.status))
  r = await V("POST", "/api/tags", { name: `İş ${run}` })
  ok("another user may use the same name for their own tag", r.status === 201, String(r.status))
  const vWork = r.json; created.push([V, vWork.id])
  r = await O("POST", "/api/tags", { name: "   " })
  ok("an empty name is refused", r.status === 400, String(r.status))
  r = await O("POST", "/api/tags", { name: "x".repeat(41) })
  ok("a name over 40 characters is refused", r.status === 400, r.json && r.json.error)
  r = await O("POST", "/api/tags", { name: "Renk " + run, color: "#ff0000" })
  ok("a colour outside the palette is refused", r.status === 400, String(r.status))
  r = await O("POST", "/api/tags", { name: "Otomatik " + run })
  ok("without a colour a palette colour is chosen", r.status === 201 && ["gray", "blue", "green", "yellow", "orange", "red", "pink", "purple"].includes(r.json.color), JSON.stringify(r.json))
  const auto = r.json; created.push([O, auto.id])
  r = await O("POST", "/api/tags", { name: "Çapraz " + run }, { "Sec-Fetch-Site": "cross-site" })
  ok("a cross-site create is refused", r.status === 403, String(r.status))

  // --- nobody else sees or touches my tags ---
  const lList = await myTags(L)
  ok("another user's tag list does not contain my tags", Array.isArray(lList) && !lList.some((t) => t.id === work.id || t.id === auto.id))
  const vList = await myTags(V)
  ok("a viewer's tag list holds only their own tags", vList.some((t) => t.id === vWork.id) && !vList.some((t) => t.id === work.id))
  r = await L("PATCH", "/api/tags/" + work.id, { name: "Ele geçirildi" })
  ok("another user cannot rename my tag (404)", r.status === 404, String(r.status))
  r = await L("PATCH", "/api/tags/" + work.id, { color: "red" })
  ok("another user cannot recolour my tag (404)", r.status === 404, String(r.status))
  r = await L("DELETE", "/api/tags/" + work.id)
  ok("another user cannot delete my tag (404)", r.status === 404, String(r.status))
  r = await L("GET", `/api/tags/${work.id}/documents`)
  ok("another user cannot list my tag's pages (404)", r.status === 404, String(r.status))
  const lPage = await mk(L, "P8T-" + run + " late")
  r = await L("PUT", `/api/documents/${lPage.id}/tags`, { tagIds: [work.id] })
  ok("another user cannot attach my tag to their page (404)", r.status === 404 && r.json.error === "Etiket bulunamadı.", r.status + " " + JSON.stringify(r.json))
  r = await O("GET", `/api/tags/${work.id}/documents`)
  ok("my tag still has no pages after the refused attempts", r.status === 200 && r.json.length === 0, JSON.stringify(r.json))
  r = await L("GET", "/api/search?tag=" + work.id)
  ok("search with someone else's tag finds nothing", r.status === 200 && r.json.length === 0, JSON.stringify(r.json))

  // --- tagging pages ---
  r = await O("PUT", `/api/documents/${S.id}/tags`, { tagIds: [work.id, auto.id] })
  ok("the owner tags the shared page", r.status === 200 && r.json.length === 2, JSON.stringify(r.json))
  r = await O("PUT", `/api/documents/${S.id}/tags`, { tagIds: [work.id] }, { "Sec-Fetch-Site": "cross-site" })
  ok("a cross-site tag change is refused", r.status === 403, String(r.status))
  r = await V("GET", `/api/documents/${S.id}/tags`)
  ok("the viewer does not see the owner's tags on the shared page", r.status === 200 && r.json.length === 0, JSON.stringify(r.json))
  r = await V("PUT", `/api/documents/${S.id}/tags`, { tagIds: [vWork.id] })
  ok("a viewer can tag a shared page for themselves", r.status === 200 && r.json.length === 1 && r.json[0].id === vWork.id, r.status + " " + JSON.stringify(r.json))
  let oTags = await tagsOf(O, S.id)
  ok("the owner's tags on the page are unchanged by the viewer's", oTags.length === 2 && !oTags.some((t) => t.id === vWork.id), JSON.stringify(oTags))
  r = await V("PUT", `/api/documents/${S.id}/tags`, { tagIds: [work.id] })
  ok("a viewer cannot attach the owner's tag (404)", r.status === 404, String(r.status))
  r = await E("GET", `/api/documents/${S.id}/tags`)
  ok("the editor sees none of the others' tags", r.status === 200 && r.json.length === 0, JSON.stringify(r.json))
  r = await L("PUT", `/api/documents/${S.id}/tags`, { tagIds: [] })
  ok("no tagging without read access (404)", r.status === 404, String(r.status))
  r = await L("GET", `/api/documents/${S.id}/tags`)
  ok("no reading a page's tags without read access (404)", r.status === 404, String(r.status))
  r = await O("PUT", `/api/documents/${S.id}/tags`, { tagIds: "x" })
  ok("a malformed list is refused", r.status === 400, String(r.status))

  // --- limit of 20 per page ---
  const many = []
  for (let i = 0; i < 21; i++) {
    const t = await O("POST", "/api/tags", { name: `Çok ${run} ${i}` })
    many.push(t.json.id); created.push([O, t.json.id])
  }
  r = await O("PUT", `/api/documents/${priv.id}/tags`, { tagIds: many })
  ok("more than 20 tags on one page are refused", r.status === 400, r.json && r.json.error)
  r = await O("PUT", `/api/documents/${priv.id}/tags`, { tagIds: many.slice(0, 20) })
  ok("exactly 20 tags are accepted", r.status === 200 && r.json.length === 20, String(r.status))
  r = await O("PUT", `/api/documents/${priv.id}/tags`, { tagIds: [] })
  ok("an empty list removes the page's tags", r.status === 200 && r.json.length === 0, String(r.status))

  // --- counts and the trash ---
  await O("PUT", `/api/documents/${child.id}/tags`, { tagIds: [work.id] })
  await O("PUT", `/api/documents/${priv.id}/tags`, { tagIds: [work.id] })
  ok("the count covers every page with the tag", (await countOf(O, work.id)) === 3, String(await countOf(O, work.id)))
  r = await O("GET", "/api/search?tag=" + work.id)
  ok("the search tag filter lists the tag's pages", r.status === 200 && r.json.length === 3, JSON.stringify(r.json && r.json.map((p) => p.title)))
  r = await O("GET", "/api/search?q=private&tag=" + work.id)
  ok("text and tag filter combine", r.status === 200 && r.json.length === 1 && r.json[0].id === priv.id, JSON.stringify(r.json && r.json.map((p) => p.title)))
  await O("PATCH", "/api/documents/" + child.id, { isArchived: true })
  ok("a page in the trash is not counted", (await countOf(O, work.id)) === 2, String(await countOf(O, work.id)))
  ok("a page in the trash is not listed", !(await pagesOf(O, work.id)).some((p) => p.id === child.id))
  r = await O("PUT", `/api/documents/${child.id}/tags`, { tagIds: [auto.id] })
  ok("a page in the trash cannot be tagged", r.status === 409, String(r.status))
  await O("PATCH", "/api/documents/" + child.id, { isArchived: false })
  ok("after a restore the page counts again, with its tag kept", (await countOf(O, work.id)) === 3, String(await countOf(O, work.id)))

  // --- the tag list follows current access ---
  ok("the viewer's tag lists the shared page", (await pagesOf(V, vWork.id)).some((p) => p.id === S.id) && (await countOf(V, vWork.id)) === 1)
  const people = await O("GET", `/api/documents/${S.id}/collaborators`)
  const vId = people.json.collaborators.find((c) => c.email === creds.viewer.email).userId
  r = await O("DELETE", `/api/documents/${S.id}/collaborators?userId=${vId}`)
  ok("the owner removes the viewer", r.status === 200, String(r.status))
  ok("after the share is removed the page leaves the viewer's tag list", !(await pagesOf(V, vWork.id)).some((p) => p.id === S.id))
  ok("and the viewer's count drops to 0", (await countOf(V, vWork.id)) === 0, String(await countOf(V, vWork.id)))
  r = await V("GET", "/api/search?tag=" + vWork.id)
  ok("and the search tag filter no longer finds it", r.status === 200 && r.json.length === 0, JSON.stringify(r.json))
  r = await V("PUT", `/api/documents/${S.id}/tags`, { tagIds: [] })
  ok("and the viewer can no longer change tags there (404)", r.status === 404, String(r.status))

  // --- rename, recolour, delete ---
  r = await O("PATCH", "/api/tags/" + auto.id, { name: `İş ${run}`.toLocaleLowerCase("tr-TR") })
  ok("renaming to a name in use (other case) is refused", r.status === 409, String(r.status))
  r = await O("PATCH", "/api/tags/" + auto.id, { name: "Yeni Ad " + run, color: "purple" })
  ok("a tag is renamed and recoloured", r.status === 200 && r.json.name === "Yeni Ad " + run && r.json.color === "purple", JSON.stringify(r.json))
  r = await O("DELETE", "/api/tags/" + work.id)
  ok("a tag is deleted", r.status === 200, String(r.status))
  oTags = await tagsOf(O, S.id)
  ok("a deleted tag leaves every page", !oTags.some((t) => t.id === work.id) && !(await tagsOf(O, priv.id)).some((t) => t.id === work.id), JSON.stringify(oTags))
  r = await O("DELETE", "/api/tags/" + work.id)
  ok("deleting it again answers 404", r.status === 404, String(r.status))

  // Clean up the tags; the pages stay for manual checks, like the other scripts.
  for (const [who, id] of created) await who("DELETE", "/api/tags/" + id)
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
})().catch((e) => { console.error("SCRIPT ERROR", e); process.exit(2) })
