# Kotion Architecture

Kotion is a self-hosted Notion alternative: a block-based document editor with
nested pages, sharing/collaboration, full-text search, and export. It runs as a
single Next.js application backed by PostgreSQL, deployed with Docker Compose.

This document is the entry point for understanding the codebase. Companion docs:
`database.md` (full data model) and `api.md` (full endpoint reference). Version:
1.5.0.

---

## 1. Tech Stack

| Layer | Technology | Notes |
|-------|-----------|-------|
| Framework | Next.js 16 (App Router) | `output: "standalone"`, Turbopack in dev |
| UI runtime | React 19 | Client components for interactive UI |
| Language | TypeScript 5.9 | `@/*` path alias to `src/*` |
| Editor | Tiptap 3.20 (ProseMirror) | Shared extension factory (editor + export) |
| Syntax highlighting | lowlight 3 + `code-block-lowlight` | 24 languages, React NodeView |
| Database | PostgreSQL 17 | `jsonb` document content |
| ORM | Prisma 7 + `@prisma/adapter-pg` (driver adapter over `pg`) | |
| Styling | Tailwind CSS 4 (`@tailwindcss/postcss`) | Dark/light via `next-themes` |
| State | Zustand 5 | Small client stores, one persisted |
| Auth | JWT via `jose` (HS256) + `bcryptjs` | httpOnly cookie |
| Icons | `lucide-react` (1700+) | Plus emoji + custom image icons |
| Notifications | `sonner` | Toasts |
| Testing | Vitest 4 (node env) | Pure helper unit tests |
| Deployment | Docker Compose (app + postgres) | Node 22 Alpine runtime |

`next.config.ts` marks `@prisma/client`, `prisma`, `@prisma/adapter-pg`, and
`pg` as `serverExternalPackages` so they are not bundled and load as native
Node modules at runtime.

---

## 2. Directory Structure

```
src/
├── proxy.ts                   Auth gate (JWT verify, session renewal) for pages + /api
├── app/
│   ├── layout.tsx             Root layout: ThemeProvider, Toaster, favicon, metadata
│   ├── page.tsx               Root redirect (handled mostly by middleware)
│   ├── globals.css            Tailwind 4 layer + design tokens
│   ├── (auth)/                Public auth route group
│   │   ├── layout.tsx         Minimal centered layout
│   │   ├── login/page.tsx
│   │   └── register/page.tsx
│   ├── (main)/                Authenticated app route group
│   │   ├── layout.tsx         Server layout: getSession() or redirect(/login)
│   │   └── documents/
│   │       ├── page.tsx       Welcome screen: recents + template grid + blank page
│   │       └── [documentId]/page.tsx   Document view: autosave, breadcrumb, editor
│   └── api/                   Route handlers (see api.md)
│       ├── auth/              login · register · logout · me
│       ├── documents/         list/create · [id] CRUD · [id]/collaborators · reorder
│       ├── invitations/       send/list · [id] accept/decline/cancel
│       ├── search/            full-text search over title + contentText
│       ├── upload/            image upload (MIME whitelist, 5MB)
│       └── files/[...path]/   session-gated file serving (path-traversal safe)
├── components/
│   ├── main-layout.tsx        Client shell: sidebar + main + 5-min session poll
│   ├── editor/
│   │   ├── editor.tsx         Tiptap instance, polling live-sync, menus wiring
│   │   ├── extensions/
│   │   │   ├── index.ts       getEditorExtensions() - shared extension factory
│   │   │   ├── columns.ts     Columns / Column custom nodes (2-4 col layout)
│   │   │   ├── page-link.tsx  PageLink atom node (live title/icon via store)
│   │   │   ├── table-cell-extended.ts    + textAlign / verticalAlign attrs
│   │   │   ├── table-header-extended.ts  + alignment attrs
│   │   │   └── table-row-extended.ts     + row height attr
│   │   ├── code-block-component.tsx   React NodeView: language select + copy
│   │   ├── slash-command.tsx          "/" menu (block insertion, image/page-link hooks)
│   │   ├── bubble-menu-bar.tsx        Floating text-format toolbar
│   │   ├── table-menu.tsx / table-row-resize.tsx   Table toolbar + row resize
│   │   ├── columns-menu.tsx / column-resize.tsx    Columns toolbar + width resize
│   │   └── drag-handle-react.tsx      Block drag/reorder + block context menu
│   ├── sidebar/
│   │   ├── sidebar.tsx        Tree container, resize, search/trash triggers
│   │   ├── document-list.tsx  Recursive page tree + drag reorder
│   │   ├── item.tsx           Single tree row
│   │   ├── shared-list.tsx    "Shared with me" section
│   │   ├── invitation-list.tsx  In-app invitation accept/decline
│   │   ├── trash-box.tsx      Archived pages: restore / delete
│   │   └── user-item.tsx      Account menu + logout
│   ├── breadcrumb.tsx         Ancestor trail above a page
│   ├── toolbar.tsx            Page title, icon/cover controls, export, share
│   ├── share-dialog.tsx       Invite by email, role picker, collaborator mgmt
│   ├── search-command.tsx     Ctrl/Cmd+K search modal with snippets
│   ├── relogin-dialog.tsx           In-place sign-in when the session ends
│   ├── recovery-dialog.tsx          Choice between a local unsaved copy and the server version
│   ├── status-screen.tsx            Shared not-found / load-error / error screen
│   ├── icon-picker.tsx / page-icon.tsx   Emoji/Lucide/image icon UI + rendering
│   ├── image-upload-dialog.tsx / page-link-dialog.tsx   Insert dialogs
│   ├── cover.tsx / banner.tsx / title.tsx / confirm-modal.tsx / spinner.tsx / logo.tsx
│   └── providers/theme-provider.tsx   next-themes wrapper
├── lib/
│   ├── prisma.ts              Prisma client singleton (pg driver adapter)
│   ├── jwt-secret.ts          Fail-fast JWT_SECRET loader (no insecure fallback)
│   ├── auth.ts                Token sign/verify, getSession(), cookie options
│   ├── document-access.ts     Access control + ancestor/breadcrumb/shared queries
│   ├── tiptap-text.ts         extractPlainText() for search denormalization
│   ├── search-snippet.ts      buildSnippet() match window with ellipses
│   ├── export.ts              documentToHTML / HTML + PDF export, slugify
│   ├── templates.ts           20 page templates (Tiptap JSON) across 5 categories
│   ├── format-relative-time.ts   Turkish relative timestamps
│   └── utils.ts               cn() classnames + stableStringify() canonical JSON
├── stores/
│   ├── use-sidebar.ts         Sidebar open/width/refreshKey/titleOverrides (persisted width)
│   ├── use-session.ts         sessionExpired flag (drives blocking dialog)
│   ├── use-search.ts          Search modal open state
│   └── use-document-meta.ts   Live per-document title/icon fetch + cache
├── hooks/
│   ├── use-debounce.ts        Generic debounced value
│   └── use-media-query.ts     Responsive breakpoint hook
scripts/
└── backfill-content-text.ts   One-off: populate contentText for legacy rows
prisma/
└── schema.prisma              Data model (see database.md)
```

---

## 3. Key Architectural Decisions & Patterns

### 3.1 Authentication (JWT in an httpOnly cookie)

- On login/register the server signs an HS256 JWT (`{ userId, email }`, 12-day
  expiry) with `jose` and sets it as the `kotion-token` cookie: `httpOnly`,
  `sameSite=lax`, `secure` in production, `path=/`, `maxAge` 12 days. Token and
  cookie helpers live in `src/lib/session-token.ts` (jose only, so the
  middleware can import it); `src/lib/auth.ts` adds the database lookup. Logout
  clears the cookie with the same attributes and `maxAge: 0`.
- **Sliding expiry:** the middleware replaces a valid token that is older than
  one day with a fresh 12-day one, so the session lasts as long as the app is
  used and ends 12 days after the last activity. Background polls (editor sync,
  session check, invitation list) go through `backgroundFetch`, which sends the
  `x-kotion-background` header; those requests never renew the session, so an
  idle open tab does not keep it alive. Renewal stops 90 days after the
  password was last entered (`sst` claim, carried across renewals), so every
  session eventually asks for the password again. The rules are pure functions
  in `src/lib/session-policy.ts`.
- **Return path:** a page request without a session is redirected to
  `/login?next=<path>`. After sign-in the login page does a full page load to
  `safeNextPath(next)`, which only accepts same-origin application paths.
- **Stale cookie:** a correctly signed cookie whose user no longer exists would
  loop between the middleware (valid signature: `/login` goes to the app) and
  the `(main)` layout (no user: back to `/login`). The layout therefore
  redirects to `GET /api/auth/reset`, which clears the cookie first.
  `/api/auth/me` also clears the cookie when it answers 401.
- The signing secret is loaded once through `src/lib/jwt-secret.ts`, which
  **throws at startup if `JWT_SECRET` is unset** - the app never falls back to a
  hardcoded secret. Docker Compose also refuses to start without it.
- Passwords are hashed with bcrypt (12 rounds). Login runs `bcrypt.compare`
  against a constant dummy hash when the user is missing, so response timing does
  not reveal whether an email is registered (user-enumeration defense).
- `src/proxy.ts` is the edge gate. It distinguishes page vs. API routes:
  for an unauthenticated/expired **API** request it returns **401 JSON**; for a
  **page** request it **redirects to `/login`**. This split matters - if API
  routes redirected instead, client `fetch` would follow the redirect, receive
  HTML, and the client-side 401 session handling would never fire. The matcher
  excludes `_next/static`, `_next/image`, `api/files` (the file route does its
  own cookie verification) and static assets by extension, so the login page
  can load its favicon and logo without a session.
- **Registration is closed by default.** `POST /api/auth/register` only
  accepts an address with a pending invitation, or the very first user of a
  fresh instance, unless `REGISTRATION_OPEN=true`. Sign-in and registration
  are rate limited in memory (`src/lib/rate-limit.ts`).
- **Security headers** (`next.config.ts`): `nosniff`, `X-Frame-Options: DENY`,
  `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`, HSTS in
  production, no `X-Powered-By`. A full CSP is not set yet.
- `getSession()` (`src/lib/auth.ts`) is the server-side accessor used by every
  API route and the `(main)` layout: it reads the cookie, verifies the token, and
  loads the user record.

### 3.1.1 Page Tree Access Rules (v1.5.2)

Rules are pure functions in `src/lib/access-rules.ts` (unit tested); the
database side is `src/lib/document-access.ts`, which loads a page and all its
ancestors with **one recursive query** (`loadChain`) together with the user's
direct collaboration on each of them.

- A page belongs to the user who created it, but it lives in the tree of its
  root page. The owner of the root page is the **tree owner**.
- **Effective role** = the highest grant on the page or any ancestor
  (ownership counts as OWNER). A lower direct grant never reduces a higher
  inherited one. There is no depth cut-off; creation limits nesting to
  `MAX_NESTING_DEPTH` (50).
- **Sharing** (invite, list, remove, cancel) is decided by the tree owner
  only. A collaborator who creates a page inside someone else's tree owns the
  page but cannot share it. The document GET returns `canManageSharing`.
- **Permanent delete** only works on a page that is in the trash, and a user
  who is not the tree owner cannot delete a subtree that contains someone
  else's pages (409).
- **Restore** pulls archived ancestors out of the trash only if they are the
  requester's (or the requester is the tree owner); otherwise 409.
- No page can be created under a trashed page; an invitation to a trashed
  page cannot be accepted.
- **Removing a collaborator**: pages they created inside the tree pass to the
  tree owner when they have no access left.

### 3.1.2 Server-Side Sessions (v1.7.0)

A signed token is no longer enough on its own. Each sign-in creates a `Session`
row and the token carries its id (`sid`). `getSessionContext()` in
`src/lib/auth.ts` accepts a request only when `sessionVerdict()`
(`src/lib/session-rules.ts`, pure and tested) says the session is live: the
token names a record and the record exists.

- Signing out deletes the record; so does ending a session from the account
  settings. "Sign out everywhere" deletes all of the user's records.
- A password change deletes every record of the user, including the caller's,
  and creates a new one for the caller in the same transaction. A copied
  cookie therefore does not survive it.
- Sign-in re-reads the password hash after creating the record and takes the
  record back if the hash changed meanwhile, so a sign-in with the old
  password cannot slip past a concurrent password change.
- Tokens issued before v1.7.0 name no record and are refused. Those browsers
  sign in once more after the upgrade (an open tab gets the in-place sign-in
  dialog and keeps its unsaved text). An independent review showed that
  keeping them valid would leave sessions that cannot be ended one by one.
- `/api/files` checks the live session too, not only the signature.

The proxy still verifies only the signature (it cannot reach the database)
and carries `sid` over when it renews a token. A revoked session therefore
passes the proxy and is refused by the route handler or the layout.
`lastSeenAt` is written at most every 10 minutes; rows not seen for longer
than a token can live are removed at the user's next sign-in.

### 3.2 Access Control Model

`src/lib/document-access.ts` centralizes authorization. `getDocumentWithAccess`
resolves a user's role for a document by checking three sources in order:

1. **Owner** - `document.userId === userId` → `OWNER`.
2. **Direct collaborator** - a `Collaborator` row for `(documentId, userId)`
   → its role (`EDITOR` / `VIEWER`).
3. **Inherited through parent** - `checkAncestorAccess` walks up the `parentId`
   chain (bounded to depth 20); the first ancestor the user owns or collaborates
   on grants that role to the descendant. This is what makes sharing a parent
   page transparently share its whole subtree.

Role semantics enforced in the API:
- `VIEWER` cannot edit (PATCH content/title returns 403).
- `isArchived` / `isFavorite` / `isPublished` are **owner-only**.
- Delete is **owner-only** and cascades to the whole subtree.
- Collaborator/invitation lists are owner-only (they expose emails).

`getAncestors` (used by the breadcrumb) is **access-filtered**: it stops at the
first ancestor the user cannot access, so the breadcrumb never leaks hidden
parent titles/icons. `getSharedDocuments` powers the sidebar "Shared with me"
section.

Note: the Prisma `CollaboratorRole` enum only has `VIEWER` / `EDITOR`; `OWNER`
is a computed role in the `DocumentRole` TypeScript type, never stored.

### 3.3 Editor (Tiptap) and the Shared Extension Factory

- The editor is built in `src/components/editor/editor.tsx` with `useEditor`.
  `immediatelyRender: false` avoids SSR hydration mismatches.
- **`getEditorExtensions()`** (`extensions/index.ts`) is the single source of
  truth for the document schema. It is used by **both** the live editor **and**
  the export path (`generateHTML` in `lib/export.ts`). This guarantees exported
  HTML matches the editor's node/mark schema exactly - a custom node added once
  is understood by both renderers.
- Extension composition: `StarterKit` (with its own `codeBlock`, `link`, and
  `underline` disabled to avoid duplicate registration), plus Placeholder,
  Task list/item, Image, Highlight, Underline, Link (`openOnClick:false` - see
  below), TextStyle+Color, and the custom set.
- **Custom nodes:**
  - `CodeBlockLowlight` extended with `ReactNodeViewRenderer(CodeBlockComponent)`
    - a React NodeView giving a language selector and copy button.
  - `Columns` / `Column` (`columns.ts`) - a grid container holding 2-4 columns
    (`content: "column{2,4}"`), with a `widths` attribute for resizable columns.
  - `PageLink` (`page-link.tsx`) - an atom block embedding a navigable link to
    another page. Its React NodeView calls `useDocumentMeta(pageId)` so the
    displayed title/icon stay **live** (reflect the target page's current name),
    falling back to a stored snapshot. It also implements `renderHTML` so it
    survives static export.
  - `TableCellExtended` / `TableHeaderExtended` / `TableRowExtended` - add
    `textAlign` / `verticalAlign` (and row height) attributes on top of the base
    Tiptap table nodes.
  - `SlashCommand` - the `/` menu; image and page-link items call back into the
    editor via `onImageRequest` / `onPageLinkRequest` to open insert dialogs.
- **Link click handling:** all Tiptap `Link` marks have `openOnClick:false`; a
  single delegated click handler in `editor.tsx` routes page-links via
  `router.push` (SPA nav), honors modifier/middle-click for new tabs, and opens
  external `http(s)` links in a new tab. This prevents the double-navigation that
  would occur if both Tiptap and the handler acted on a click.
- A small root-layout inline script suppresses the dev error overlay for rare
  ProseMirror `Position` RangeErrors during concurrent edits (they are handled
  locally in the editor).

### 3.4 Live Sync via Polling (no Y.js / CRDT)

Real-time collaboration is intentionally implemented with **polling**, not a
CRDT, to keep the stack simple and stateless. The editor polls
`GET /api/documents/[id]` every **3 seconds** and reconciles using a
**two-hash model** (`editor.tsx`):

- `lastLocalEditRef` - timestamp of the last local keystroke.
- `lastLocalHashRef` - canonical hash of the content the editor currently shows.
- `lastRemoteHashRef` - canonical hash of the content last agreed with the server.

Two separate hashes prevent a poll from overwriting local edits with stale
server content while a save is in flight. Reconciliation logic per tick:

1. Skip entirely unless it is safe to apply remote content (`canApplyRemote`):
   at least 3s since the last local edit, not mid-IME-composition, and no insert
   dialog open (which holds a pending insertion range).
2. If the server hash equals `lastRemoteHashRef` → nothing changed, skip.
3. If the server hash equals `lastLocalHashRef` → our own save came back; just
   advance `lastRemoteHashRef`, do not touch the document.
4. Otherwise a collaborator wrote something different → apply it.

- **Canonical hashing:** `stableStringify` (`lib/utils.ts`) serializes JSON with
  recursively **sorted keys**. PostgreSQL `jsonb` does not preserve object key
  order, so a plain `JSON.stringify` comparison of local vs. round-tripped
  content would always differ; sorting keys makes the comparison stable.
- **Applying remote content:** `applyRemoteContent` replaces the doc via a
  ProseMirror transaction with `addToHistory:false` and `preventUpdate:true`
  (so it is neither undoable nor treated as a local edit that would trigger a
  save), and restores the cursor within safe bounds. On failure it leaves the
  editor untouched and returns `false`.
- A `401` during polling raises the `sessionExpired` store flag, which opens
  the in-place sign-in dialog.

### 3.4.9 Trash, Lists and Search (v1.6.2)

- **Trash:** archiving stamps `archivedAt` on the page and on every page that
  goes to the trash with it; restoring brings back the pages with the same
  stamp (pages trashed separately stay). `sweepTrash()` in `src/lib/trash.ts`
  deletes pages 30 days after `archivedAt`; it runs at most every 6 hours,
  triggered by listing the trash, because the app has no scheduler. Old trash
  without a stamp is stamped on the first sweep, so nothing is deleted the day
  this ships. Uploaded files of deleted pages are not removed automatically:
  `scripts/orphan-files.cjs` (read-only) lists files that no page refers to and
  that are older than 30 days; deleting them is a manual, owner-approved step.
- **Lists:** children of a page are listed for everyone with access to it.
  New pages get the next `position`. Favourites are a flat list.
- **Search:** `src/lib/text-fold.ts` folds case and Turkish letters to a common
  form, length-preserving so snippet offsets stay valid; the SQL side applies
  the same folding with `translate()`. The reachable set is a recursive query
  over own pages, shared pages and their descendants.

### 3.4.10 Interface Foundation (v1.7.0)

- **Shared primitives** live in `src/components/ui/`: `Modal` (portal, focus
  kept inside and returned to the opener, Escape and backdrop close only when
  `onClose` is given), `Popover` and `Menu` (positioned with
  `@floating-ui/dom`, rendered at the top of the page so no scrolling
  container clips them), `Button`, `IconButton` (a label is mandatory),
  `Input` and `Field`. Dialogs, menus and buttons outside the editor are
  built from these; do not hand-write a backdrop or a click-outside handler.
- **Base layer:** element defaults in `globals.css` sit in `@layer base`.
  Outside a layer they override Tailwind utilities, which was the root cause
  of several ignored classes.
- **Colours:** `text-danger` is red text (differs per theme),
  `bg-destructive` is the red fill, `accent` is readable as text and as a
  fill in both themes, `accent-soft` is its pale background, `border-input`
  is the 3:1 input border. Secondary text is `text-muted-foreground` at full
  strength; do not add opacity to text colours.
- **Layout:** `MainLayout` sets `--sidebar-w` and renders `TopBar` above a
  scrolling area. Pages put their own content into the bar with
  `TopBarSlot`. On a desktop the sidebar pushes the page aside; below 768
  pixels it is a drawer (`mobileOpen` in `useSidebar`) that starts closed,
  closes on navigation and is `inert` while hidden. Visibility is decided by
  responsive classes, not by JavaScript, so the first paint is right.
- **Touch:** controls that appear on hover also appear on keyboard focus and
  are always visible on coarse pointers (`pointer-coarse:`), where hit areas
  grow to 44 pixels.
- **Sidebar tree:** a row is a real link with its actions next to it.
  Expanded pages are remembered (`expanded` in `useSidebar`, persisted) and
  the open page's ancestors are expanded automatically. Shared pages can be
  expanded but offer no actions there.
- **Helpers:** `displayTitle()` for empty titles, `createPage()` for every
  "new page" control, `searchIconNames()` for the Turkish-aware icon search.
- **Icons:** the interface uses lucide icons only. Emoji remain available
  as page icons and in text, because that is the user's content.

### 3.4.11 Editor Rework (v1.8.0)

Built from the approved draft in `docs/design/2026-12-phase5/`.

- **Styles** are split by area under `src/app/styles/` (`table.css`,
  `blocks.css`, `menus.css`, `code-media.css`), imported from `globals.css`.
- **Tables** (`src/components/editor/table/`): boxed look, the table fills the
  text column and scrolls inside its own wrapper (`renderWrapper`, minimum
  column 120 pixels, edge shadows from `ScrollAwareTableView`). `table-menu`
  places row and column handles, add bars and the merge toolbar itself and
  renders nothing when read-only. Targeted operations live in `table-ops.ts`
  (tested). Shift+F10 in a cell is the keyboard entry to the controls.
- **Slash menu** (`menus/`): entries follow the `SlashItem` contract
  (`slash-item.ts`); blocks added later register in `new-block-items.ts`.
  Filtering is a pure, tested function over title, description and Turkish
  keywords through `foldForSearch`. A query that matches nothing closes the
  menu so the keys go to the text.
- **Format bar, link form and colours** (`menus/`): positioned with Floating
  UI, shown only for text selections. Colour marks store a named key and
  render the light value inline plus the dark value in a CSS variable, so
  exports keep colours and the dark theme swaps them. Link addresses pass
  `normalizeLinkUrl` (http, https and mailto only).
- **New blocks:** `callout` (four tones), `details` (official
  `@tiptap/extension-details` 3.20.4 with our own accessible view),
  `subPage` (creates a page under the open one; `setSubPageParent` in
  `editor.tsx` tells the extension which page is open).
- **Outline:** `Outline` lists headings 1 to 3 from the live document. The
  page shows it in a right rail on wide screens and above the text on narrow
  ones when `Document.showOutline` is on; the switch is in the top bar.
- **Code block, columns, images:** Tab indents inside code, searchable
  language list; column widths render as `fr` (old percentages keep their
  ratio); the standard `image` node gained `width`, `align` and `caption`,
  and paste and drop upload through the shared `uploadImage`.
- **Drag handle** is split into `drag-handle/` (controller hook, handle,
  menu) and finds blocks from editor positions.
- **Read-only:** one `canEdit` value hides the header controls, makes the
  title read-only and shows a "Salt Okunur" badge; editor controls check
  `editor.isEditable`.

### 3.5.0 Save Queue and Versioned Saves (v1.6.0, supersedes the debounce description below)

- **Save queue** (`src/lib/save-queue.ts`, unit tested): content changes go into
  a queue that debounces (1 s), sends one request at a time, saves again if the
  content changed during a save, and **retries** a failed save after 2, 5, 15
  and then every 30 seconds. Its status (`saved`, `pending`, `saving`,
  `retrying`, `paused`, `conflict`) is always visible through `SaveIndicator`
  in the toolbar. A 401 pauses the queue until the session is back.
- **Versioned saves:** `Document.contentVersion` is incremented on every
  content write. The queue sends `baseVersion`; the server writes with a single
  conditional statement and answers **409** if the page changed elsewhere. The
  page then shows the server version, keeps the local content as a recovery
  copy and asks through `RecoveryDialog` (reason `conflict`). Last-write-wins
  is gone for content; title, icon and cover remain field-level last-write-wins.
- **Polling:** the editor polls `GET /api/documents/:id/version` (a few bytes)
  every 3 s, one request at a time, only while the tab is visible. The full
  page is fetched only when `contentVersion` differs from the one the tab
  holds, and is applied only when the user is idle and nothing waits to be
  saved. The old two-hash comparison (and the per-keystroke stringify of the
  whole document) is gone. The same poll reports trash/role changes and a
  removed page.
- **Leaving:** on `pagehide`/`beforeunload` with unsaved content a recovery
  copy is written first, then a keepalive save is attempted when the body is
  small enough. On the next open a copy identical to the server content is
  dropped silently. An SPA navigation flushes the queue with a normal request.
  The title field flushes a pending change on blur and on unmount.
- `editor.setEditable(editable, false)`: the second argument matters. With the
  default, Tiptap emits an update and every page open caused a save.
- The global `RangeError` suppressor in the root layout was removed.

### 3.5 Autosave, Manual Save, and Recovery

In `app/(main)/documents/[documentId]/page.tsx`:

- **Debounced autosave:** editor `onChange` stores the latest content in a ref
  and schedules a `PATCH` after **1000 ms**. After the debounce fires, the timer
  ref is cleared so later flushes don't re-send already-saved content (which
  would clobber a collaborator's edit).
- **Ctrl+S / Cmd+S:** cancels the debounce and saves immediately, with a
  "Kaydedildi" toast.
- **Flush on exit:** `beforeunload` sends a `keepalive` PATCH so edits survive a
  tab close/reload; the unmount/navigation cleanup sends a normal (non-keepalive)
  PATCH so switching documents in the SPA never drops the last edits.
- **Session recovery:** when the session expires with unsaved content, that
  content is written to `localStorage` under `kotion-recovery-<id>`. On the next
  open of that document, the page PATCHes the recovered content to the server
  **first**, and only removes the local copy once the save succeeds (retried
  otherwise), then shows a recovery toast.
- **Session guard:** `main-layout.tsx` polls `/api/auth/me` on mount, on tab
  re-focus (`visibilitychange`), and every 5 minutes, through `checkSession()`
  in `src/lib/session-check.ts`. The `sessionExpired` flag follows the answer
  in both directions: 401 raises it, a successful answer for the same user
  clears it (so signing in from another tab also unblocks this one), and a
  different user reloads the tab. Code that receives a 401 from any API call
  never raises the flag itself; it calls `reportUnauthorized()`, which re-checks
  the session, because a 401 can belong to a request sent before a sign-in.
  While the flag is raised the whole app is `inert` and `ReloginDialog` asks
  for the password in place; the page behind and its unsaved content stay
  untouched. When the session is back, the open document compares the server
  version with the one its unsaved content was based on: unchanged means the
  content is saved, newer means the server version is shown and the user is
  asked (`RecoveryDialog`). (Before v1.5.1 the flag was never cleared, which
  left the dialog stuck after signing in again.)
- **Recovery copy rules** (`src/lib/recovery.ts`): the copy stores the content,
  the user, the time, and the server `updatedAt` it was based on, and is only
  written when the editor holds unsaved content. On open, `decideRecovery`
  discards a copy from another user, applies it silently only if the server
  version is unchanged since, and otherwise shows `RecoveryDialog` so newer
  server content is never overwritten without asking. Copies written before
  v1.5.1 carry no metadata and always ask. A tab only replaces or removes the
  copy it wrote itself. Sign-out first awaits pending saves
  (`src/lib/pending-saves.ts`) and then removes all copies.
- **Load failures:** the document page shows `StatusScreen` for not-found /
  no-access (403, 404) and for load errors (with retry) instead of redirecting
  to the welcome screen. `src/app/not-found.tsx` and `src/app/error.tsx` cover
  unknown routes and unexpected errors.

---

**Wide tables (v1.11.0).** A table at the top level of the page may leave the text column. The table node has a `layout` attribute: `auto` (default: wider than the text only when its columns need it, and only as wide as they need), `wide` (always the full usable width) and `column` (never). `src/lib/table-width.ts` holds the pure rules (`naturalTableWidth` from the stored column widths, `placeWideTable`); `table/wide-tables.ts` measures the text column and the usable area (the nearest scrolling parent minus a margin, stopping before anything marked `data-wide-avoid`, which is the outline rail) and applies the result as a node decoration (`width`, negative `margin-left`), so it works with and without the table's node view, on read-only and public pages too. Nothing is measured from the table's own box, so a placement cannot feed back into the next measurement. A table that needs more than the usable width scrolls inside its wider box. Tables inside columns, callouts and toggles stay in their container. The setting is "Tablo Genişliği" in the row and column menus. `naturalTableWidth` counts a column stored narrower than the minimum cell width at the minimum, because the table view never draws it narrower (v1.11.0 added the raw widths and left such tables a little too narrow).

**Pinned first row and first column (v1.12.0).** Two more table attributes, `pinRow` and `pinColumn`, switched separately with "İlk Satırı Sabitle" (row menu) and "İlk Sütunu Sabitle" (column menu). The same plugin puts `data-pin-row` / `data-pin-column` on the wrapper and `table.css` does the drawing. The first column is plain `position: sticky` inside the wrapper. The first row cannot be sticky, because the wrapper scrolls sideways and would become its sticky box; it is moved down with a transform by the distance its table has scrolled past the top of the page. That distance is written per table as `--pin-y-<n>` on the editor's parent element (outside the document view, so no transaction per scroll frame) and read by the wrapper through its decoration style. Pinning works for nested tables too.

**Outline rail on the left (v1.12.0).** With the outline on, the rail sits at the left edge of the page and the text column is centred in the rest; wide tables stop before the rail (`data-wide-avoid`). The plugin re-measures when elements appear or disappear beside the editor (a mutation observer on the scrolling parent), since that moves the text column without resizing it.

### 3.4.12 Attachments, Link Cards, Embeds, Dates and Mentions (v1.9.0)

Four modules built as separate packages; each brings its own node, slash entries, style file under `src/app/styles/` and export styles, and is registered in `extensions/index.ts`.

- **Attachment** (`attachment`, `extensions/attachment.tsx`, rules in `src/lib/attachment-rules.ts`): atom block with `attachmentId`, `name`, `mimeType`, `size`. The file belongs to a page (`Attachment` row) and is served only by `GET /api/attachments/{id}`, which asks `document-access.ts`; the general files route refuses the `attachments/` folder. Uploads run through XHR for progress; the in-progress and failed states are a decoration widget, not document content, so a half-finished upload is never saved or polled to other people (`hasPendingAttachmentUploads` pauses remote updates the way image uploads do). Files that are pasted or dropped and are not images become attachments (`image-upload.ts`). Removing a block deletes neither the row nor the file, so undo works; the block's "Dosyayı Kalıcı Olarak Sil" action (confirmation, `DELETE /api/attachments/{id}`, edit access) removes both for everyone. Attributes are normalised on every render (`normalizeAttachmentAttrs`), since a shared document can carry crafted values. Otherwise the file becomes an orphan when its page is deleted for good, and `scripts/orphan-files.cjs` counts a file under `attachments/` as in use while its row exists.
- **Link card** (`linkCard`, `extensions/link-card.tsx`): atom block with `url`, `title`, `description`, `image`, `site`, stored in the document (no refetch on open). Values are checked again on every render. The host line comes from the address, not from what the page says about itself. Pictures load straight from the remote host with `referrerpolicy="no-referrer"`.
- **SSRF guard** (`src/lib/link-preview/`): `address-rules.ts` allows only http/https on ports 80/443, no credentials, no local names and no private or special IPv4/IPv6 ranges (IPv4 inside mapped and NAT64 addresses is checked; 6to4 and Teredo are refused). `fetch-preview.ts` resolves the name itself (a c-ares `Resolver` with a timeout, cancelled on abort, so slow DNS cannot occupy the libuv thread pool that file reads use; at most 4 previews run at once on the server), refuses it if any answer is not public and connects to the validated address (`node-network.ts` pins it through the socket `lookup`, so DNS rebinding cannot move the connection). At most 3 redirects, each checked the same way; one 6 second limit; at most 512 KB; HTML only, no compression; a generic User-Agent, no cookies. `parse-meta.ts` is a linear-time scanner for Open Graph, Twitter tags, `<title>` and the meta description.
- **Embed** (`embed`, `extensions/embed.tsx`, rules in `src/lib/embed-providers.ts`): atom block with `provider`, a strictly validated `ref` and `start`; never a raw address. YouTube (through `youtube-nocookie.com`), Vimeo (`dnt=1`), Google Maps embed addresses (`/maps/embed?pb=` only; ordinary share links cannot be embedded without an API key) and OpenStreetMap. The frame address is rebuilt from these values on a fixed origin; untrusted values show "Bu içerik gösterilemiyor.". Sandbox `allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox`. Export writes a link to the original page, never a frame. A test keeps the CSP `frame-src` list in `next.config.ts` equal to `EMBED_FRAME_ORIGINS`.
- **Entry points for addresses:** the slash entries "Bağlantı Kartı" and "Video veya Harita" open a small address form (`menus/url-prompt.tsx`). Pasting a single http(s) address into an empty paragraph (`extensions/url-paste.ts`) inserts a link and offers "Bağlantı Olarak Bırak", "Kart Yap" and, for allowed providers, "Göm".
- **Dates and mentions** (`extensions/mention.tsx`, `src/lib/date-mention.ts`): three inline atoms. `dateMention { date }` stores a calendar day as `YYYY-MM-DD` with no time zone; all arithmetic runs on day numbers. The editor shows "Bugün", "Yarın" or "Dün" around today and the full date otherwise; a click opens a picker. `pageMention { pageId, title }` is a real link with the page icon; `title` is only a fallback, the shown name comes from one batched `POST /api/documents/titles` for all mentions on screen (cached 30 seconds). A page that is not returned shows "Erişilemeyen Sayfa", muted, without a link, in the editor and in exports. The stored title is still part of the document JSON, so do not treat it as hidden. `personMention { userId, name }` reads "@Ad Soyad" and notifies nobody.
- **"@" menu** (`menus/mention-plugin.ts`, `menus/mention-menu.tsx`): a second `@tiptap/suggestion` plugin with the slash menu's look and keys. Groups: Tarih (parsed from the query with Turkish letter folding), Kişiler (`GET /api/documents/[id]/people`, never a global user search) and Sayfalar (`/api/search`, debounced). It opens only at a line start or after a non-word character and never in code, so e-mail addresses can be typed.
- **Search text:** `extractPlainText` includes date and person mentions, attachment names and link card titles, so they can be found by search. Page mention titles are left out, because search snippets are shown to everyone who can read the page.
- **Same-origin rule for uploads and deletes:** `isSameOriginRequest` (`src/lib/request-origin.ts`) accepts `Sec-Fetch-Site: same-origin`, falls back to comparing `Origin` with `X-Forwarded-Host`/`Host`, and lets requests with neither header through (not a browser).
- **Files route guard:** `/api/files` refuses anything inside the attachments folder by identity on disk (`isInsideDirectory`, `src/lib/path-inside.ts`), not by spelling, because some file systems fold case and Unicode.
- **Known duplication, left for later:** `mention-menu.tsx` copies the list pieces of `slash-menu.tsx`; `page-link` and `sub-page` still fetch titles one by one instead of using the batched lookup. `page-link.tsx` does not normalise crafted attributes the way `sub-page` and the new nodes do.

### 3.4.13 Tags and Public Links (v1.10.0)

**Tags (Etiketler).** Personal: a tag belongs to the user who made it and only that user ever reads it, also on shared pages. Rules are pure in `src/lib/tag-rules.ts` (name cleaning, Turkish folding key, palette), database helpers in `src/lib/tags.ts`; `readablePagesCte` there is the one SQL definition of "pages a user can read" and is shared with search. Routes filter by `userId = caller` and answer 404 for foreign ids; putting a tag on a page needs read access through `document-access.ts`, and access is checked again on every listing and count, so a page drops out of a tag's list when access is lost and returns with it. On the client `useTags` (Zustand, `src/stores/use-tags.ts`) keeps the tag list and per-page tag ids in sync between `PageTags` (chips under the title with the "Etiket Ekle" picker), `TagSection` (sidebar: a tag opens its pages in place; menu with Aramada Göster, Yeniden Adlandır, Rengi Değiştir, Sil) and `SearchTagFilter` (chips in the search dialog). Automatic loads use `backgroundFetch`. Colour values live in `components/tags/tag-colors.ts`.

**Public links (Herkese Açık Bağlantı).** The owner of the tree can switch a read-only public address `/p/<token>` on and off in the share dialog. The token is 32 random bytes (base64url) and lives in its own table, `PublicLink` (one row per page while the link is on); switching off deletes the row, switching on again creates a new token, so an old address never works again. Trashing keeps the row; deleting the page for good removes it by cascade. Sub-pages are not included. A page in the trash or under a trashed page is answered like an unknown link; a restore brings the same address back.

- **Code:** pure rules in `src/lib/public-link.ts`, lookup in `src/lib/public-document.ts`, responses in `src/lib/public-response.ts`, routes under `src/app/api/public/` and `src/app/api/documents/[id]/public-link/`, the page in `src/app/p/[token]/`. The page renders the transformed content with the editor's extensions read-only (`getEditorExtensions({ publicToken })`, which makes the attachment block download through the public route); no polling and no session calls.
- **What leaves the server** (`buildPublicDocument`): an allow list of node types, marks and attributes. A test keeps it equal to the editor schema, so **a new editor node must be classified in `PUBLIC_NODE_RULES`** or that test fails. Page links and sub-page blocks lose their page id and show the current title of a direct, untrashed child (same lookup for both), otherwise "Erişilemeyen Sayfa"; their icon only when it is a lucide name or a short text icon, never a picture; page mentions always read "Erişilemeyen Sayfa"; person mentions read "@Kişi". Addresses the browser loads by itself (images, cover, icon, link card picture) keep only external http(s) addresses outside the app, inline image data or uploaded files; every address into the app is removed, `/p/` and `/api/public/` included. Clickable links and link cards may still lead to another public page. Files are served only from real file slots (image `src`, cover, page icon, link `href`); text attributes that merely mention an upload path stay text and serve nothing. Uploaded files are rewritten to `/api/public/<token>/files/<key>.<ext>`, where the key is base64url of the first 128 bits of SHA-256 over the token and the normalised upload path (`src/lib/public-file-key.ts`), so no user id leaves the server. Every attribute is checked by its rule in `PUBLIC_NODE_RULES` / `PUBLIC_MARK_RULES` (wrong types become the schema default) and the root is always a doc node. Attachment blocks keep id, name, type and size only for the page's own attachments; others keep nothing and show a neutral "Dosya bulunamadı." line. The public page shows no owner, collaborators, tags or page id.
- **Threat cases covered:** guessing (256-bit tokens, one 404 body for every miss; only misses are counted, 30 per address per 15 minutes, IPv6 per /64, after which only that address's misses get 429; a valid token always answers, and unknown files or attachments under a valid token are not counted, so nobody can lock readers out); leaking the token (`Referrer-Policy: no-referrer` in `next.config.ts` after the general rule and in each response, `no-store`, error logs without messages, the token lives in `PublicLink`, which no page query includes, so collaborators never receive it (a route test checks the `GET` and `PATCH /api/documents/{id}` answers); embed frames get the origin only); private files (served only when the current page shows them, never from `attachments/`, path and identity checks as in `/api/files`); other pages and people (ids, mentioned titles and names removed); signed-in visitors (the proxy passes public paths untouched; addresses into the app are removed so a public page cannot make a reader's browser call the app's own endpoints); indexing (`noindex` header and meta); framing (`frame-ancestors 'none'` unchanged); CSRF on switching (same-origin check).
- **Performance:** the built page is cached in memory per token and host for 10 seconds (at most 64 entries), validated by `contentVersion` and `updatedAt`; the token and the trash state are checked against the database on every request, so switching off or trashing takes effect at once. Files are streamed.
- **Accepted:** restoring a trashed page brings its old public address back; a collaborator who created a page inside the tree keeps editing it after being removed from sharing (older rule in `access-rules.ts`), which matters when that page is public; editors of a public page publish what they write, including addresses of uploaded files they know; requests with a valid token are not limited; a page moved into another tree is managed by that tree's owner.

## 4. v1.5 Feature Slices

### Content Search
- Document content is **denormalized** to a plain-text `contentText` column.
  `extractPlainText` (`lib/tiptap-text.ts`) walks the Tiptap JSON, concatenating
  text nodes and separating block-level nodes with newlines. It is called on
  every create (`POST /api/documents`) and content update
  (`PATCH /api/documents/[id]`). `scripts/backfill-content-text.ts` backfills
  legacy rows (idempotent - only `contentText: null`).
- `GET /api/search?q=` queries the user's own + collaborated, non-archived
  documents with case-insensitive `contains` over `title` **and** `contentText`,
  then builds a highlighted-match snippet with `buildSnippet`
  (`lib/search-snippet.ts`) - a word-boundary-trimmed window around the first
  match with ellipses. Rows without a content snippet are flagged as title
  matches. The UI is the `Ctrl/Cmd+K` `SearchCommand` modal.

### Export (HTML / PDF)
- `documentToHTML` (`lib/export.ts`) renders the stored Tiptap JSON to HTML via
  Tiptap's `generateHTML` using the **same** `getEditorExtensions()`, so export
  fidelity matches the editor. It then **inlines app-hosted images as `data:`
  URIs** (`isAppInternal` compares the resolved URL origin - not a naive
  `startsWith` - and `toDataUri` fetches + base64-encodes) so the output file is
  fully self-contained.
- `buildDocumentHTML` wraps the body in a standalone HTML document with inlined
  `EXPORT_STYLES` (mirroring editor styles, including columns and page-links).
  All interpolated values (title, icon, cover) go through `escapeHtml` to prevent
  XSS in the exported file.
- `exportAsHTML` downloads a Blob; `exportAsPDF` writes the HTML into a hidden
  same-document iframe and calls `print()` (uses the browser print-to-PDF dialog,
  avoiding popup blockers). `slugify` produces the filename (with Turkish-char
  transliteration).

### Breadcrumb & Recent Documents
- The breadcrumb uses `getAncestors` (access-filtered, depth-bounded) returned
  alongside the document from `GET /api/documents/[id]`.
- The welcome screen fetches `GET /api/documents?recent=true` (own + shared,
  non-archived, `updatedAt desc`, top 6) for a "continue where you left off"
  grid, rendered with `formatRelativeTime`.

---

## 5. Data Model (summary - full detail in `database.md`)

PostgreSQL via Prisma. IDs are `cuid()`. Key models:

- **User** - `id`, `name`, `email` (unique), `password` (bcrypt), `image?`;
  owns documents, sends/receives invitations, has collaborations.
- **Document** - self-referential tree via `parentId` (`onDelete: SetNull`);
  belongs to a `User` (`onDelete: Cascade`). Fields: `title`, `content` (`Json?`,
  Tiptap doc), `contentText` (`String?`, search denormalization), `icon?`,
  `coverImage?`, `isArchived`, `isFavorite`, `isPublished`, `position` (sidebar
  order). Indexed on `userId`, `parentId`, and `(userId, isArchived)`.
- **Invitation** - email-based share invite: `role` (`VIEWER`/`EDITOR`),
  `status` (`PENDING`/`ACCEPTED`/`DECLINED`), `inviter`, optional `invitee`.
  Unique on `(documentId, email)`.
- **Collaborator** - accepted access grant: `role` (`VIEWER`/`EDITOR`), unique
  on `(documentId, userId)`. Created when an invitation is accepted.

Enums: `InvitationStatus`, `CollaboratorRole`.

---

## 6. API Summary (full detail in `api.md`)

All routes are Next.js App Router handlers under `src/app/api`. Every route
except `auth/*` requires a valid session (enforced by middleware **and**
re-checked via `getSession()` in the handler). Turkish user-facing error
messages, standard HTTP status codes.

| Area | Endpoints |
|------|-----------|
| Auth | `POST auth/login`, `POST auth/register`, `POST auth/logout`, `GET auth/me` |
| Documents | `GET/POST documents` (list variants: `parentId`, `favorites`, `archived`, `shared`, `all`, `recent`); `GET/PATCH/DELETE documents/[id]`; `PATCH documents/reorder` |
| Collaborators | `GET/DELETE documents/[id]/collaborators` (owner-only) |
| Invitations | `POST/GET invitations`; `PATCH invitations/[id]` (accept/decline), `DELETE invitations/[id]` (cancel) |
| Search | `GET search?q=` |
| Files | `POST upload` (MIME whitelist jpg/png/gif/webp, 5 MB, per-user dir); `GET files/[...path]` (session-gated, path-traversal-safe, SVG forced to download) |

Archive/restore and delete on `documents/[id]` operate on the **whole subtree**
(level-by-level descendant collection, wrapped in a transaction for archive; a
single `deleteMany` for delete). Restoring a page also un-archives its archived
ancestor chain.

---

## 7. Deployment

- **Docker Compose** (`docker-compose.yml`) runs two services:
  - `postgres` (postgres:17-alpine) with a persistent `postgres-data` volume and
    a `pg_isready` healthcheck.
  - `app` (built from `Dockerfile`) with a persistent `uploads` volume, depending
    on postgres being healthy, and a `/login` HTTP healthcheck.
- **`Dockerfile`** is a multi-stage Node 22 Alpine build (`deps` → `builder` →
  `runner`). It uses Next's **`standalone`** output (`server.js` + minimal
  `node_modules`) and explicitly copies the Prisma client and the `pg` driver
  adapter's transitive modules, since those are externalized from the bundle.
- **Startup command:** `prisma db push --schema ... && node server.js`. `db push`
  is run **without `--accept-data-loss`** on purpose - a destructive schema
  change aborts startup with an error instead of silently dropping production
  data.
- **Secrets:** `JWT_SECRET` is required; both `jwt-secret.ts` and Compose fail
  fast if it is missing. `DATABASE_URL` points at the `postgres` service inside
  the Compose network. `UPLOAD_DIR` defaults to `/app/data/uploads`.
- **HTTPS / public exposure:** the app listens on port 3000; TLS and a custom
  domain are provided externally via **Cloudflare Tunnel** (or Nginx/Traefik).
  Uploaded files are private and only served to authenticated sessions.

---

## 8. Testing

- **Vitest 4**, node environment, includes `src/**/*.test.ts`
  (`vitest.config.ts`). Run with `npm test` (`vitest run`) or `npm run test:watch`.
- Tests cover the **pure helper functions** - no database, network, or DOM:
  - `tiptap-text.test.ts` - `extractPlainText` (block separation, nesting,
    blank-line collapsing).
  - `search-snippet.test.ts` - `buildSnippet` (match window, ellipses,
    case-insensitivity, near-start handling).
  - `format-relative-time.test.ts` - `formatRelativeTime`.
  - `export.test.ts` - `slugify` and `buildDocumentHTML` (including that
    dangerous characters in title/icon/cover are HTML-escaped).
- Rationale: the deterministic, side-effect-free helpers carry the subtle logic
  (search indexing, snippet windows, export escaping), so they are the highest
  value to lock down with fast unit tests. Route handlers and React components
  are not unit-tested.

---

## Scripts Reference

| Command | Description |
|---------|-------------|
| `npm run dev` | Dev server (Turbopack) |
| `npm run build` | `prisma generate && next build` |
| `npm run start` | Production server |
| `npm run db:push` | Push Prisma schema to the database |
| `npm run db:studio` | Prisma Studio |
| `npm run db:backfill-content-text` | Backfill `contentText` for legacy rows |
| `npm test` / `npm run test:watch` | Vitest |
