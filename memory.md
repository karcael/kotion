# Kotion - Project Memory

Running record of important decisions and changes. Check this file before starting work; update it after significant changes. For structure see `architecture.md`, for endpoints `api.md`, for schema `database.md`.

## Current state

- **To continue the December 2026 clean-up, start with `docs/plans/2026-12-cleanup-plan.md`** (section "Nasıl Devam Edilir"). It is the execution guide for all remaining phases, written so that a new session (the owner plans to continue with Opus) can pick up without this conversation. Progress is tracked in `docs/report/data.js` (`progress`) and shown at the bottom of the report artifact.

- **Version 1.6.2** (2026-12-21): phase 3 complete (v1.6.1: save and sync robustness; v1.6.2: trash, shared lists, search) (v1.5.1 phase 1: session and data loss; v1.5.2 phase 2: security and sharing rules). See "December 2026 audit and clean-up" below for the plan and where it stands.
- **Production** (Ubuntu VM, `~/kotion`, compose project `kotion`) runs **v1.6.2**, commit `deada9f`, deployed 2026-12-21 (v1.5.1 on 2026-12-20; v1.5.2 and v1.6.1 earlier on 2026-12-21). At that deploy production held 4 users and 48 pages, **29 of them in the trash**: they get their `archivedAt` stamp the first time someone opens the trash and are deleted 30 days after that. The owner was told. Update this line after each deploy. The previous image is kept on the VM as `kotion-app:v1.6.1` for a quick rollback (`docker tag kotion-app:v1.6.1 kotion-app:latest && docker compose up -d app`; the database has the additive `contentVersion` and `archivedAt` columns, which older images simply ignore); tag the running image the same way before every deploy.
- Pre-deploy backups live on the VM under `~/kotion-backups/<timestamp>-before-<version>/` (`db.sql.gz` from `pg_dump`, `uploads.tgz` from the `kotion_uploads` volume). **A nightly backup already exists** and is owned by the `nas-ubuntu` project, not this repo: `~/homelab/backups/kotion/backup.sh` on the VM (source: `~/Desktop/nas-ubuntu/backups/kotion/backup.sh`), cron 04:15, `pg_dump` + uploads archive, 14 days kept, copied to the NAS share `/mnt/nas-docker-backups/kotion` (NFS from `192.168.50.133:/volume2/backups/docker`, synced on to Google Drive). The audit finding "no automatic backup" was wrong: the repo simply does not contain it.
- Self-hosted Notion alternative: Next.js 16 (App Router, Turbopack), React 19, TypeScript 5.9, Tiptap 3.20, Prisma 7 + PostgreSQL 17, Tailwind 4, Zustand, JWT (jose + bcryptjs), Docker Compose + Cloudflare Tunnel.

## History & key decisions

### v1.4.1 audit + fixes (2026-07-15)
A full audit found and fixed real bugs across the codebase. Key fixes now in `main`:
- **Auth:** removed the hardcoded JWT fallback secret (`src/lib/jwt-secret.ts` fails fast if `JWT_SECRET` is unset). Middleware now returns **401 JSON for `/api/*`** when unauthenticated instead of redirecting to `/login` - this is what makes the client-side session-expired detection actually fire.
- **Editor live-sync data loss (the big one):** root cause was `Document.content` being `jsonb`, which does not preserve object key order, so the old `JSON.stringify` hash comparison always differed and triggered a spurious `setContent` after every edit. Fixed with a canonical serializer (`stableStringify` in `utils.ts`) and a **two-hash model** (`lastLocalHashRef` / `lastRemoteHashRef`) that prevents a failed/in-flight save from being overwritten by an older server copy. Polling now also waits during IME composition, open dialogs, and in-flight saves; remote updates use `addToHistory:false`; recovery content is only dropped after a confirmed save; pending content is flushed on unmount/`beforeunload`. NOTE: simultaneous two-user editing is still last-write-wins (true fix needs CRDT/Y.js).
- **File security:** `/api/files` now requires a session, rejects SVG uploads (was stored-XSS), derives extension from validated MIME (not `file.name`), adds `nosniff`.
- **API:** email normalization (register/login/invitations), `parentId` access check on create, recursive archive/restore/delete rewritten as `$transaction` + `updateMany`/`deleteMany`, login timing equalized with a constant dummy hash, collaborators list is owner-only.
- **UI:** search-command crash guard, many `res.ok` + `toast.error` additions, `window.confirm` -> shared `ConfirmModal`, `resolvedTheme` for the theme toggle, drag-drop off-by-one fix, and Turkish-string / aria-label / cursor-pointer polish.
- **Infra/cleanup:** Docker `db push` no longer uses `--accept-data-loss`; `prisma.config.ts` moved to project root (Prisma 7 requirement) + dotenv; removed 11 unused packages (Hocuspocus/Y.js stack + react-dropzone), which let `--legacy-peer-deps` be dropped; deleted the dead `collab-token` route.

### v1.5 features (2026-07-16)
Built via subagent-driven development (16 tasks, per-task review, opus final review). All on `main`.
1. **Content search** - `Document.contentText` denormalized plain text (synced on POST/PATCH via `extractPlainText`); search matches title OR content, scoped to owner + direct collaborator, returns highlighted snippets (`buildSnippet`). Backfill: `npm run db:backfill-content-text`.
2. **Export** - `src/lib/export.ts`: HTML (self-contained, images inlined as data URIs, user fields escaped for XSS, columns/page-link styles mirrored from the editor) and PDF (browser print). Toolbar "Dışa Aktar" menu (all roles).
3. **Breadcrumb** - `getAncestors(parentId, userId)` returns only accessible ancestors (stops at first inaccessible - no metadata leak). `src/components/breadcrumb.tsx`.
4. **Recent documents** - `/api/documents?recent=true`, welcome-screen "Kaldığın yerden devam et" with relative time.
- New infra: **Vitest** (dev-only) - 18 tests for pure helpers; shared `getEditorExtensions()` factory (editor + export use the same schema).

### v1.4.1 -> v1.5.0 production deploy (2026-07-16)
First deploy since v1.4.1. `db push` added the single new column (`Document.contentText`, nullable) with no data loss, and `npm run db:backfill-content-text` filled it for the 44 existing documents with content. Named volumes (`kotion_postgres-data`, `kotion_uploads`) and `JWT_SECRET` were unchanged, so sessions survived.

Three bugs surfaced that only appear in a Docker/production build; all three are fixed on `main`:
1. **`jwt-secret.ts` broke `next build`** - the v1.4.1 audit moved the secret check to module scope, but `next build` evaluates every route module while collecting page data and no runtime env vars exist then, so the image build died on "Failed to collect page data". Now resolved lazily and cached (`getJwtSecret()`); the fail-fast guard still applies at runtime. Verified: env vars are NOT inlined into the build output, so a build-time placeholder would have been a trap (it would look fine and ship the wrong secret).
2. **`prisma.config.ts` broke container startup** - the Next.js standalone output copies the whole project root, so the config landed in the slim runner, where the Prisma 7 CLI auto-loads it. It imports `dotenv` (not copied) and `prisma/config` (installed globally, unresolvable from `/app`), so `db push` failed and `node server.js` never ran. The Dockerfile now deletes it; the startup command already passes `--schema` and `--url` explicitly.
3. **App healthcheck always failed** - the container resolves `localhost` to `::1` first while the standalone server binds to `0.0.0.0` (IPv4 only), so a serving container was marked unhealthy. Probe now targets `127.0.0.1`.

Deploy procedure: back up first (`pg_dump` + `docker run --rm -v kotion_uploads:/from -v <dest>:/to alpine tar czf ...`), then `git pull` (it also updates `docker-compose.yml`/`Dockerfile`; `.env` is gitignored and survives), then `docker compose up -d --build`. The backfill script is not in the runner image - run it from the builder stage: `docker build --target builder -t kotion-backfill . && docker run --rm --network kotion_default -e DATABASE_URL=... kotion-backfill npx tsx scripts/backfill-content-text.ts`.

### December 2026 audit and clean-up (started 2026-12-20)
The owner reported two problems (logged out while the tab sat in the background; after signing in again a modal stayed stuck until the URL was reloaded by hand) and asked for a full review. Three audit rounds (code audits of backend, UI and editor; hands-on browser testing of every block, template and page; a four-account API test of sharing flows) produced **117 findings**. The report is an artifact, "Kotion Sağlık Raporu": https://claude.ai/artifact/E5r1j1kVc7r4BLaN8PbeNB. Work lists kept in the repo: `docs/audit/2026-12-copy-inventory.md` (all 437 user-facing strings with corrected text and the glossary) and `docs/audit/2026-12-templates-report.md` (20 templates, lucide icon mapping).

**Owner decisions (2026-12-20):**
- The owner owns the product; Claude manages the technical work. Commit, push and production work are approved for this clean-up. Still: state what a server command will do before running it, and never deploy without a backup.
- Form of address is informal **"sen"** everywhere. Turkish spelling and punctuation matter a lot to the owner; headings and buttons are title case (conjunctions like "ve" stay lowercase), sentences end with a period.
- Session: **12 days, sliding**. Registration: **closed** (invited addresses only). Upload quota: **none**. Trash: auto-purge after a retention period (30 days proposed, owner has not objected); deleted files must not be kept forever.
- **No emoji anywhere** in the interface or templates (they render differently per device); lucide icons only, emoji tab leaves the icon picker. Emoji icons already saved on the owner's pages are not converted without asking.

**Decisions added on 2026-12-21:**
- Phase 4 design draft approved by the owner on 2026-12-21 (canvas artifact, source in `docs/design/2026-12-phase4/`, link and values in the plan file). Owner's choices: mobile navigation **A** (top bar plus drawer); the failed-save indicator reads "Kaydedilemedi, yeniden denenecek." as a sentence; the icon picker must also show all icons grouped by category, not only favourites plus search. The owner then reset the usage limit and asked to continue phase 4 in the same (Fable) session.
- Emoji rule clarified: **no emoji in the interface** (buttons, menus, template cards, fallback icons), but **emoji stay allowed in content**: page icons and text. The emoji tab of the icon picker stays.
- Modules the owner chose (now in the plan): Bilgi Kutusu, Açılır Liste, Sayfa Taslağı ve İçindekiler (per-page on/off), Alt Sayfa Bloğu, Metin ve Vurgu Rengi (phase 5); Hesap Ayarları (phase 4); Dosya Eki, Bağlantı Kartı, Video ve Gömme, Tarih ve Anma (phase 7); Etiketler with colours, Herkese Açık Bağlantı that can be switched on and off (phase 8).
- Shelved by the owner ("nice, not needed now"): Yorumlar, own templates, daily note, Markdown import/export, maths and diagrams, database/board views, real-time co-editing, version history. Page duplicate/move was not on the owner's list, so it left phase 4 too.
- The owner wants to move on quickly in a single long session with a cheaper model rather than one session per phase.

**Plan (now 8 phases; the authoritative, detailed version is `docs/plans/2026-12-cleanup-plan.md`; the list below is the original outline):**
1. Session and data loss, v1.5.1. **Done 2026-12-20** (see below).
2. Security and updates, v1.5.2. **Done 2026-12-20** (see below; session revocation moved to phase 4, backup already existed). Original scope: Next 16.5.3 and `npm audit fix`, `middleware.ts` to `proxy.ts`, close registration, login rate limit, request validation (400 instead of 500), sharing authorization holes (an EDITOR can permanently delete the owner's pages by deleting their own child page above them; EDITOR can invite third parties into the owner's tree; a lower direct role overrides inherited ownership; access breaks beyond 21 levels), server-side session revocation on logout (`tokenVersion`), security headers, bind the app port to 127.0.0.1, nightly backup.
3. Save and sync robustness. **Done 2026-12-21 as v1.6.1 and v1.6.2** (see below). Original scope, v1.6.0: save state machine with a visible status, retry, safe flush on close, version precondition (409), single-flight poll paused in hidden tabs, lightweight version endpoint, trash consistency and retention, version history, child-page listing for shared trees, Turkish-aware search.
4. UI foundation and mobile, v1.7.0: shared Modal/Menu/Button/Input, unlayered CSS rules that override Tailwind utilities (`globals.css:82-89,137-141`), mobile, alignment, contrast, copy pass using the inventory, emoji to icons, sidebar (active path, favorites, duplicate/move), templates rebuilt, account settings. **Present a design draft (artifact) first.**
5. Editor and tables, v1.8.0: tables aligned with the text column and filling it, row/column handles, merge cells, header column; heading scale and outline; floating menus; slash menu; code block Tab and syntax colours; columns (cursor lands in the second column, empty column invisible); image paste/resize; callout, toggle, sub-page block, text colour. **Design draft first.**
6. Clean-up and process, v1.8.1: English comments, dead code, ESLint, Prisma migrations, docs sync, fill the "Proje" section of CLAUDE.md.
7. New modules, v1.9.0: chosen with the owner at that point (own templates, daily note, file attachments, link cards, Markdown import/export, public read-only links, tags).

**Phase 1, v1.5.1 (2026-12-20):**
- Root cause of the stuck modal: the zustand `sessionExpired` flag was raised in four places and never cleared, and the modal's button navigated to `/login`, which the middleware bounced back to `/documents` once the session was valid again. Now the flag follows `/api/auth/me` in both directions and the dialog signs the user in **in place** (`relogin-dialog.tsx`); the app behind is `inert`.
- Root cause of the background logouts: a fixed 7-day JWT with no renewal. Now 12 days sliding, renewed by the middleware; background polls send `x-kotion-background` and do not renew. Renewal stops 90 days after the last password entry (`sst` claim); this cap was added on the code reviewer's advice and the owner was told, not asked.
- The local recovery copy used to be PATCHed over the server version unconditionally on the next open. It now carries user, time and base version, and asks when the server version is newer (`src/lib/recovery.ts`).
- Also: `?next=` return path, `GET /api/auth/reset` for a stale cookie, not-found/error screens instead of silent redirects, sign-out flushes saves and clears local copies, version shown from `package.json`, CHANGELOG started.
- Verified in the browser against the local dev server: the original scenario, unsaved text surviving a session end, return to the page after login, the legacy-copy prompt, a newer server version winning over stale unsaved content, sign-out. 51 unit tests. An independent code review before release found seven real issues (all fixed before the tag).
- Deployed 2026-12-20 with `git pull` + `docker compose build app` + `docker compose up -d app` after a backup; Postgres was not touched, the schema did not change, existing sessions kept working. On production only the public behaviour was checked (login page, favicon, `?next=` redirect, 401 for the API, relative redirect of `/api/auth/reset`); signed-in flows were verified locally, not with a real production account.

**Phase 2, v1.5.2 (2026-12-20):**
- Dependencies: Next 16.5.3, Prisma 7.10.1, Tiptap 3.35.3 (`npm audit fix`, no `--force`). 3 advisories remain, all `effect` via `@prisma/config` (CLI only). The Dockerfile pins the runner's global Prisma CLI to 7.10.1. **Open point:** `npm audit fix` only raised the `prisma` CLI; `@prisma/client` and `@prisma/adapter-pg` are still 7.5.0 (package.json range `^7.5.0`). This mix passed every check and runs in production, which was fixed in v1.6.0: all three are 7.10.1 now.
- `src/middleware.ts` is now `src/proxy.ts` (export `proxy`).
- Access model rewritten: pure rules in `src/lib/access-rules.ts`, one recursive query in `src/lib/document-access.ts`. Key terms: page owner vs. **tree owner** (owner of the root page). See architecture.md 3.1.1.
- Registration closed by default (`REGISTRATION_OPEN`), rate limits, request validation, security headers, port bound to 127.0.0.1.
- Deploy check before switching: the new image's `prisma db push` was run in a throwaway container (`docker compose run --rm --no-deps -T app ...`) and answered "already in sync". After the switch the port is published on 127.0.0.1 only and the tunnel still reaches it.
- Verified with 84 unit tests and an end-to-end script against the local server (28 sharing/registration/rate-limit checks plus validation checks). No separate reviewer run this time, to save usage.
- **Deferred from phase 2:** server-side session revocation (a token stays valid after logout until it expires). It needs a sessions table and belongs with account settings (password change, sign out everywhere) in phase 4. A full CSP is also still open.
- Still open from the sharing findings (phase 3): child-page listing for shared trees, Turkish-aware search, restore not bringing children back, trash retention.

**Phase 3a, v1.6.0 (2026-12-21):** phase 3 was split in two to keep each release small.
- Done: save queue with retry and a visible status, versioned content saves (`contentVersion`, 409 on conflict, conflict dialog), version-only polling that pauses in hidden tabs, recovery copy on tab close, title flush, export from live content, Prisma packages aligned at 7.10.1, RangeError suppressor removed. See architecture.md 3.5.0.
- Schema change: `Document.contentVersion Int @default(0)` (additive; `db push` at container start adds it).
- Found while testing: `editor.setEditable(editable)` emitted an update on every page open and caused a save. Always pass `false` as the second argument.
- **Phase 3b, v1.6.2 (2026-12-21), done:** `archivedAt` (additive column) so a restore brings back what was trashed together; 30-day trash retention through `sweepTrash()` (triggered by listing the trash, legacy trash stamped on first sweep, the 30 days are Claude's proposal which the owner did not object to); child lists for everyone with access; flat favourites; next `position` for new pages; Turkish-aware search over the whole reachable tree with escaped wildcards. Because the trash now empties itself, trashing follows the deletion rule (`archiveVerdict`): a non-tree-owner cannot trash a page with other people's pages below it. This came from the automated security review of the first commit. Verified with 103 unit tests and end-to-end scripts.
- **Left open from phase 3:** uploaded files of permanently deleted pages are not removed from disk yet (needs a reference check before deleting; do it carefully in a later phase); `updatedAt` is still bumped by reorder/favourite, so "recent pages" ordering can be off; the shared list in the sidebar cannot be expanded yet (phase 4 UI); version history moved to phase 7.

**Local test data left by the audit (dev database only):** accounts `audit-test@kotion.test` and eight `qa-*@kotion.test`, about 70 pages, a few tiny files under `data/uploads/`. Safe to delete.

## Conventions
- User-facing strings Turkish, informal "sen" address (decided 2026-12-20), sentence-final period, no em/en dash, no emoji; use the glossary in `docs/audit/2026-12-copy-inventory.md`. Code and comments English. Clickables get `cursor-pointer`; icon-only buttons get `aria-label`; in-app modals, never `window.confirm/alert`.
- Git commits carry no AI signature / Co-Authored-By.
- Env files (2026-09-29): `.env` has never been committed and stays git-ignored (`.env`, `.env.*`, except `.env.example`). The current copy lives in the Bitwarden secure note "env / Kotion"; update the note whenever `.env` changes. `.env.example` lists every key.

## Gotchas
- **Never validate a required env var at module scope.** `next build` evaluates every route module while collecting page data, with no runtime env set, so a module-scope `throw` fails the build instead of the request. Resolve on first use. `npm run build` passes locally either way (Next loads `.env`); reproduce the Docker condition with `JWT_SECRET="" npx next build`.
- The Next.js standalone output copies the **whole project root** into the image, so root-level config files (e.g. `prisma.config.ts`) land in the runner even though the Dockerfile never copies them. The Prisma 7 CLI auto-loads such a config and fails if its imports are absent from the slim runtime.
- Inside the container `localhost` resolves to `::1` first, but the server binds IPv4-only. Health probes and any in-container HTTP call must use `127.0.0.1`.
- Prisma 7 `db push` does NOT auto-generate the client - run `prisma generate` and restart the dev server after a schema change.
- `generateHTML` is imported from `@tiptap/core` (transitive dep; add to package.json deps if using pnpm).
- keepalive fetch has a ~64KB body limit (used only for `beforeunload` flush).
- Editor extension schema must stay identical between `getEditorExtensions()` consumers (editor + export) or exports diverge from on-screen rendering.
- Search/recent access scope = owner + direct collaborator (inherited-through-parent is intentionally excluded).

## Known limitations / possible follow-ups
- No true real-time collaboration (polling last-write-wins).
- `getAncestors` runs on the editor's 3s poll GET (the poll doesn't use `ancestors`; could add `?ancestors=true`).
- No Prisma migration history yet (`db push`); moving to `prisma migrate` is the recommended next step (`.gitignore` no longer ignores `prisma/migrations/`).
- No rate limiting; JWT has no server-side revocation (no `tokenVersion`): a token stays valid after logout until it expires. Both are planned for phase 2 of the December 2026 clean-up.
- Export failures now show a toast; PDF fidelity depends on the browser print dialog.

## Gotchas added in December 2026
- **A local `npm run build` does not prove the Docker image builds.** v1.6.0 was tagged and pushed, then failed to build on the server because the Dockerfile hand-copied pg's transitive dependencies and two had disappeared. The list is gone (the standalone output already contains pg, the Prisma client and the adapter; verified by running `.next/standalone` copied outside the project against the database). There is no Docker on the Mac, so before tagging a release that touches dependencies or the Dockerfile, build the image on the VM from a branch first. The failed build left production on the previous version; the deploy script must check the build's exit status (`set -o pipefail`), which the first attempt did not.
- The middleware runs without Prisma: anything it imports must stay database-free. Token and cookie helpers are in `src/lib/session-token.ts` for that reason; do not import `src/lib/auth.ts` from the middleware.
- Client polls must use `backgroundFetch` (`src/lib/background-fetch.ts`), otherwise an idle open tab renews the session forever.
- Never call `setSessionExpired(true)` from a fetch handler. A 401 may belong to a request sent before a sign-in; call `reportUnauthorized()` (`src/lib/session-check.ts`) and let the flag follow `/api/auth/me`.
- Route handlers behind the standalone server see `request.url` with the internal bind address (`0.0.0.0:3000`). Redirect with a relative `Location` header, not `new URL(path, request.url)`. Middleware redirects are fine (Next rewrites them).
- After login and logout the app does a **full page load** on purpose (clean client state). Do not switch these back to `router.push`.
- Testing in the owner's Chrome: the Bitwarden extension overlays an invisible notification bar after a login form submit and swallows clicks. It is not an app bug.
