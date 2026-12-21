# Kotion API Reference

REST API for Kotion, a self-hosted Notion clone built on Next.js 16 (App Router).
All routes live under `src/app/api/` and return JSON unless stated otherwise.

Version: 1.5.0. Additions introduced in v1.5 are marked with **[v1.5]**.

---

## Table of Contents

- [Authentication Model](#authentication-model)
- [Common Conventions](#common-conventions)
- [Auth](#auth)
  - [POST /api/auth/register](#post-apiauthregister)
  - [POST /api/auth/login](#post-apiauthlogin)
  - [POST /api/auth/logout](#post-apiauthlogout)
  - [GET /api/auth/me](#get-apiauthme)
- [Documents](#documents)
  - [GET /api/documents](#get-apidocuments)
  - [POST /api/documents](#post-apidocuments)
  - [GET /api/documents/{documentId}](#get-apidocumentsdocumentid)
  - [PATCH /api/documents/{documentId}](#patch-apidocumentsdocumentid)
  - [DELETE /api/documents/{documentId}](#delete-apidocumentsdocumentid)
  - [PATCH /api/documents/reorder](#patch-apidocumentsreorder)
- [Collaborators](#collaborators)
  - [GET /api/documents/{documentId}/collaborators](#get-apidocumentsdocumentidcollaborators)
  - [DELETE /api/documents/{documentId}/collaborators](#delete-apidocumentsdocumentidcollaborators)
- [Invitations](#invitations)
  - [POST /api/invitations](#post-apiinvitations)
  - [GET /api/invitations](#get-apiinvitations)
  - [PATCH /api/invitations/{invitationId}](#patch-apiinvitationsinvitationid)
  - [DELETE /api/invitations/{invitationId}](#delete-apiinvitationsinvitationid)
- [Search](#search)
  - [GET /api/search](#get-apisearch)
- [Files & Upload](#files--upload)
  - [POST /api/upload](#post-apiupload)
  - [GET /api/files/{...path}](#get-apifilespath)
  - [POST /api/documents/{documentId}/attachments](#post-apidocumentsdocumentidattachments)
  - [GET /api/attachments/{attachmentId}](#get-apiattachmentsattachmentid)
  - [DELETE /api/attachments/{attachmentId}](#delete-apiattachmentsattachmentid)
- [Link Preview](#link-preview)
  - [POST /api/link-preview](#post-apilink-preview)
- [Mentions](#mentions)
  - [POST /api/documents/titles](#post-apidocumentstitles)
  - [GET /api/documents/{documentId}/people](#get-apidocumentsdocumentidpeople)
- [Tags](#tags)
- [Public Links](#public-links)
- [Access-Scope Rules](#access-scope-rules)
- [Data Model Reference](#data-model-reference)

---

## Authentication Model

Authentication is stateless, based on a signed JWT stored in an **httpOnly cookie**.

- **Cookie name:** `kotion-token`
- **Token:** JWT signed with HS256 (`jose`), payload `{ userId, email }`, issued-at set, **12-day expiration**.
- **Cookie flags:** `httpOnly`, `path=/`, `sameSite=lax`, `secure` only when `NODE_ENV=production`, `maxAge` = 12 days.
- **Sliding renewal:** when a request carries a valid token older than one day, the middleware
  answers with a fresh 12-day cookie. Requests that send the `x-kotion-background` header
  (client polls) are never renewed, so only user activity extends a session. Renewal stops
  90 days after the last password entry (`sst` claim); after that the token runs out.

### Proxy (`src/proxy.ts`, called middleware before Next.js 16)

A global middleware enforces auth before requests reach handlers. Its matcher covers
everything except `_next/static`, `_next/image`, **`/api/files`**, and static assets by
extension (`svg`, `png`, `jpg`, `jpeg`, `gif`, `webp`, `ico`, `txt`, `webmanifest`).

| Path pattern | Behavior |
| --- | --- |
| `/` | Redirect to `/documents` if the token is valid, otherwise to `/login`. |
| `/login`, `/register` | If the token is valid, redirect to the validated `next` query parameter (default `/documents`); otherwise render the page. |
| `/api/auth/*` | **Public** - passed through without a token check. |
| Any other `/api/*` | If no token or invalid/expired token, return **401 JSON** (does not redirect). |
| Any other page | If no token or invalid/expired token, **redirect to `/login?next=<path>`** (the parameter is omitted for the default landing page). |

The two distinct 401 bodies returned by middleware for protected API routes:

- No token present: `{ "error": "Yetkisiz erişim." }`
- Token present but invalid/expired: `{ "error": "Oturum süresi doldu." }`

**Notes**

- `/api/auth/*` is exempt from middleware auth. `/api/auth/me` still requires a valid
  session because its handler calls `getSession()` itself and returns 401 if absent.
- `/api/files/*` is **excluded from the middleware matcher** and performs its **own**
  cookie/JWT verification inside the handler (see that endpoint).
- Every protected handler also re-checks `getSession()` as defense in depth, returning
  `401 { "error": "Yetkisiz erişim." }` if the session is missing.

### Added in v1.10.0

- Personal tags (`/api/tags`, `/api/documents/{id}/tags`, `?tag=` on search) and public links (`/api/documents/{id}/public-link`, `/api/public/{token}`, the page `/p/{token}`). See [Tags](#tags) and [Public Links](#public-links).
- The proxy passes `/p/*` and `/api/public/*` through without a token check, without renewing the cookie and without redirecting a signed-in visitor. Those paths get `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store`.
- `GET` and `PATCH /api/documents/{id}` never contain the public link token: it lives in the separate `PublicLink` table, which no page query includes.

### Added in v1.9.0

- Six endpoints: attachment upload, download and delete, link preview, batched page titles and the people of a page. See [Files & Upload](#files--upload), [Link Preview](#link-preview) and [Mentions](#mentions).
- `GET /api/files/{...path}` answers `404` for anything under `attachments/`; those files are only served by `GET /api/attachments/{attachmentId}`, which checks page access.
- The attachment upload is excluded from the proxy matcher, because the proxy buffers request bodies only up to 10 MB and silently cuts larger ones. The route checks the session itself; the only thing it does not do is renew the session.
- `Content-Security-Policy` gained `frame-src` with exactly the four embed origins (`www.youtube-nocookie.com`, `player.vimeo.com`, `www.google.com`, `www.openstreetmap.org`); `frame-ancestors 'none'` is unchanged.

### Added in v1.8.0

- **`PATCH /api/documents/{documentId}`** accepts `showOutline` (boolean) from
  anyone who can edit the page; `GET` returns it.

### Added in v1.7.0

Sessions are now recorded on the server (see `architecture.md` 3.1.2). A
request with a correctly signed token whose session was ended answers `401`.

- **`POST /api/auth/logout`** also deletes the session record.
- Tokens issued before v1.7.0 are refused; those browsers sign in once more.
- **`POST /api/auth/logout`** answers `500` and keeps the cookie when the
  record could not be deleted, so the user can try again.
- **`GET /api/files/...`** requires a live session, not only a valid signature.
- **`PATCH /api/account`** body `{ name }`. Updates the caller's name.
  `200 { user }`, `400` for an empty or invalid name.
- **`POST /api/account/password`** body `{ currentPassword, newPassword }`.
  Changes the password, ends every session of the user and gives the caller
  a new one (new cookie), so the caller stays signed in. `400` when the current password is wrong, the new one is too
  short or equal to the current one; `429` after 8 wrong attempts in 15
  minutes.
- **`GET /api/account/sessions`** `200 { sessions: [{ id, label, createdAt,
  lastSeenAt, current }] }`, the caller's own browser first. `label` is a
  short device and browser name derived from the user agent.
- **`DELETE /api/account/sessions/{sessionId}`** ends one other session of the
  caller. `400` for the caller's own session (use logout), `404` when the id
  is not one of the caller's sessions.
- **`DELETE /api/account/sessions`** signs the caller out everywhere,
  including this browser, and clears the cookie.

### Added in v1.6.2

- **`GET /api/documents?parentId=`** lists **all** children of a page for anyone with access
  to that page, whoever created them (previously only the caller's own). No access: `[]`.
- **`GET /api/documents?favorites=true`** lists favourites flat, including nested pages.
- **`POST /api/documents`** places a new page at the end of its list.
- **Trash:** `PATCH isArchived:true` stamps `archivedAt` on the page and everything trashed
  with it; `isArchived:false` restores those pages together. Listing the trash
  (`?archived=true`) returns `archivedAt` and triggers the retention sweep: pages in the
  trash for more than 30 days are deleted permanently.
- **`GET /api/search`** covers every reachable page (own, shared, and everything below
  them), folds case and Turkish letters on both sides (`IŞIK`, `ışık` and `isik` are equal),
  treats `%` and `_` literally and caps the query at 200 characters.

### Added in v1.6.0

- **`GET /api/documents/:id/version`**: `{ contentVersion, updatedAt, isArchived, role }`.
  Polled by the editor instead of the full page. `404` when the page does not exist or the
  user has no access.
- **`PATCH /api/documents/:id`** accepts an optional integer `baseVersion` together with
  `content`. The content is written only if the page is still at that version; otherwise
  `409 { "error": "Sayfa başka bir yerde değişti.", "code": "VERSION_CONFLICT" }`. Without
  `baseVersion` the write is unconditional. Every content write increments `contentVersion`.
- The `PATCH` answer no longer includes `content` or `contentText`; `GET /api/documents/:id`
  includes `contentVersion`.

### Rules Added in v1.5.2

These apply across the endpoints below and take precedence over older wording in the
individual endpoint sections (a full pass over this file is planned).

- **Registration** (`POST /api/auth/register`) is closed unless `REGISTRATION_OPEN=true`:
  `403` for an address without a pending invitation (the first user of an empty instance
  is always allowed). Name must be 1-100 characters, password 8-200. `429` after 10
  attempts per address per hour. A duplicate address is `409`, also under concurrency.
- **Login** (`POST /api/auth/login`): `429` with `Retry-After` after 8 failed attempts per
  address and account, or 40 per address, within 15 minutes.
- **Malformed bodies** answer `400 { "error": "Geçersiz istek." }` on login, register,
  page create/update, reorder and invitations (previously `500`).
- **Page update** (`PATCH /api/documents/:id`): `title` string up to 500 characters; flags
  boolean; `icon`/`coverImage` string or null; `coverImage` must start with `/` or
  `http(s)://`; `content` object or null.
- **Page read** (`GET /api/documents/:id`): no longer returns `contentText`; adds
  `canManageSharing`. Effective `role` is the highest grant on the page or any ancestor.
- **Page create** (`POST /api/documents`): `409` under a trashed parent; `400` beyond 50
  nesting levels.
- **Permanent delete** (`DELETE /api/documents/:id`): `409` unless the page is in the trash;
  `409` if the subtree holds other users' pages and the requester is not the tree owner.
- **Restore** (`PATCH isArchived:false`): `409` when an archived ancestor belongs to someone
  else and the requester is not the tree owner.
- **Sharing** (`POST /api/invitations`, `DELETE /api/invitations/:id`,
  `GET`/`DELETE /api/documents/:id/collaborators`): only the owner of the tree (root page)
  may manage sharing; the sender may still cancel their own invitation. Invalid e-mail is
  `400`. Accepting an invitation to a trashed page is `409`. Removing a collaborator
  transfers the pages they created in the tree to the tree owner if no access remains.

---

## Common Conventions

- **Content type:** requests and responses are `application/json`, except `POST /api/upload`
  (multipart form data) and `GET /api/files/*` (binary image).
- **Error shape:** `{ "error": "<message>" }`. Error messages are in Turkish.
- **500** is returned by every handler on an unexpected exception (`{ "error": "..." }`).
- **Roles:** stored collaborator roles are `EDITOR` and `VIEWER` (Prisma enum
  `CollaboratorRole`). `OWNER` is a **derived** role returned by the access layer when the
  requesting user owns the document; it is never stored.
- **Session user object** (`getSession()`) is `{ id, name, email, image }`.

---

## Auth

### POST /api/auth/register

Create a new user account and sign them in.

- **Auth:** none (public).
- **Body:**

  | Field | Type | Required | Notes |
  | --- | --- | --- | --- |
  | `name` | string | yes | Trimmed before saving. |
  | `email` | string | yes | Normalized (trim + lowercase); must match a basic email regex. |
  | `password` | string | yes | Minimum 6 characters. Hashed with bcrypt (cost 12). |

- **Responses:**
  - `201` - `{ "user": { "id", "name", "email" } }`; sets the `kotion-token` cookie.
  - `400` - missing fields (`"Tüm alanları doldurun."`), invalid email
    (`"Geçerli bir e-posta adresi girin."`), or password shorter than 6
    (`"Şifre en az 6 karakter olmalıdır."`).
  - `409` - email already registered (`"Bu e-posta adresi zaten kullanılıyor."`).
  - `500` - server error.

- **Side effects:** creates a `User` row; issues a 12-day session cookie.

---

### POST /api/auth/login

Authenticate an existing user.

- **Auth:** none (public).
- **Body:** `{ "email": string, "password": string }` (both required). Email is normalized
  (trim + lowercase).
- **Responses:**
  - `200` - `{ "user": { "id", "name", "email" } }`; sets the `kotion-token` cookie.
  - `400` - missing email or password (`"E-posta ve şifre gereklidir."`).
  - `401` - invalid credentials (`"Geçersiz e-posta veya şifre."`).
  - `500` - server error.

- **Security note:** the handler runs `bcrypt.compare` against a constant dummy hash when the
  user is not found, so response timing does not reveal whether an email is registered
  (mitigates timing-based user enumeration).

---

### POST /api/auth/logout

Clear the session cookie.

- **Auth:** none (public route; effectively idempotent).
- **Body:** none.
- **Responses:** `200` - `{ "success": true }`; overwrites `kotion-token` with an empty value
  and `maxAge=0`.

---

### GET /api/auth/me

Return the currently authenticated user. Used by the client for periodic session validation.

- **Auth:** required (enforced by the handler via `getSession()`, not by middleware).
- **Body / params:** none.
- **Responses:**
  - `200` - `{ "user": { "id", "name", "email", "image" } }`.
  - `401` - no active session (`"Oturum bulunamadı."`). The response also clears the
    session cookie, so a stale cookie does not survive.
  - `500` - server error.

### GET /api/auth/reset

Clear the session cookie and redirect to `/login`. Used by the app layout when the cookie
is correctly signed but its user no longer exists, which would otherwise cause a redirect
loop between the middleware and the layout.

- **Auth:** none.
- **Body / params:** none.
- **Responses:** `307` with a relative `Location: /login` and a cookie-clearing `Set-Cookie`.
- **Side effects:** ends the session in this browser. Nothing else changes.

---

## Documents

A `Document` has: `id`, `title`, `content` (Tiptap JSON), `contentText` (plain-text mirror of
content used for search), `icon`, `coverImage`, `isArchived`, `isFavorite`, `isPublished`,
`position`, `parentId`, `userId`, `createdAt`, `updatedAt`.

### GET /api/documents

List documents. Behavior is selected by query flags; the first matching branch wins in this
order: `shared` → `all` → `recent` → default.

- **Auth:** required.
- **Query params:**

  | Param | Type | Effect |
  | --- | --- | --- |
  | `shared` | `true` | Return documents shared **with** the user (where they are a collaborator). |
  | `all` | `true` | Return all of the user's non-archived documents (flat), minimal fields - used by the page-link dialog. |
  | `recent` | `true` | **[v1.5]** Return the 6 most recently updated documents the user owns or collaborates on. |
  | `parentId` | string | Return non-archived children of that parent (default branch). |
  | `favorites` | `true` | Return the user's favorite, non-archived documents (default branch). |
  | `archived` | `true` | Return the user's archived documents, flat (default branch). |
  | *(none)* | - | Return the user's non-archived **root** documents (`parentId = null`). |

- **Responses (`200`):** always a JSON **array**. Shape depends on the branch:

  - **`shared=true`** - each item: `{ id, title, icon, coverImage, isArchived, isFavorite,
    isPublished, parentId, createdAt, updatedAt, user: { name, email }, _count: { children },
    role, ownerName }`. Only non-archived shared docs are included; `role` is the caller's
    collaborator role and `ownerName` is the owner's name. Here `_count.children` counts **all**
    children.

  - **`all=true`** - each item: `{ id, title, icon, parentId }`, ordered by `createdAt` asc.

  - **`recent=true` [v1.5]** - each item: `{ id, title, icon, updatedAt, parentId }`, ordered by
    `updatedAt` desc, max 6.

  - **default (parentId / favorites / archived / root)** - each item: `{ id, title, icon,
    coverImage, isArchived, isFavorite, isPublished, parentId, createdAt, updatedAt, position,
    _count: { children } }`, ordered by `position` asc then `createdAt` asc. Here
    `_count.children` counts only **non-archived** children (so an emptied trashed page does not
    show a stray expand arrow).

- `500` - server error.

- **Scope:** `shared` and `recent` include documents where the user is owner **or** a direct
  collaborator. All other branches are restricted to documents the user **owns** (`userId`).

---

### POST /api/documents

Create a document (optionally as a child of an existing page).

- **Auth:** required.
- **Body:**

  | Field | Type | Required | Notes |
  | --- | --- | --- | --- |
  | `title` | string | no | Defaults to `"Adsız"`. |
  | `parentId` | string | no | If set, caller must have at least EDITOR access to the parent. |
  | `content` | Tiptap JSON | no | If present, `contentText` is derived and stored alongside it. |
  | `icon` | string | no | Emoji / icon identifier. |

- **Responses:**
  - `201` - the full created `Document` object.
  - `403` - `parentId` was supplied but the caller has no access, or only VIEWER access, to it
    (`"Üst sayfaya erişim yetkiniz yok."`). Prevents cross-tenant nesting under someone else's page.
  - `401` / `500`.

---

### GET /api/documents/{documentId}

Fetch a single document with the caller's role and its breadcrumb chain.

- **Auth:** required.
- **Path param:** `documentId`.
- **Responses:**
  - `200` - the full `Document` plus:
    - `role` - the caller's derived role (`OWNER` | `EDITOR` | `VIEWER`).
    - `ancestors` **[v1.5]** - array of `{ id, title, icon }` from root down to the immediate
      parent (excludes the document itself). **Access-filtered:** the walk stops at the first
      ancestor the caller cannot access, so hidden parent metadata is never leaked.
  - `404` - no access or not found (`"Doküman bulunamadı."`).
  - `401` / `500`.

- **Access:** granted if the caller owns the document, is a direct collaborator, **or** has
  access via any ancestor in the parent chain (see [Access-Scope Rules](#access-scope-rules)).

---

### PATCH /api/documents/{documentId}

Update document fields; also handles archive/restore cascades.

- **Auth:** required.
- **Path param:** `documentId`.
- **Body:** any subset of the allowed fields: `title`, `content`, `icon`, `coverImage`,
  `isArchived`, `isFavorite`, `isPublished`. Unknown fields are ignored. When `content` is
  present, `contentText` is recomputed automatically.
- **Permission rules:**
  - No access → `404`.
  - `VIEWER` → `403` (`"Düzenleme yetkiniz yok."`) - cannot edit at all.
  - `isArchived`, `isFavorite`, `isPublished` are **owner-only**: a non-OWNER including any of
    these → `403` (`"Bu işlem için sahip olmanız gerekiyor."`).
- **Cascade behavior (transactional):**
  - `isArchived: true` → the document **and its entire descendant subtree** are archived in one
    transaction.
  - `isArchived: false` (restore) when the document has a parent → any archived **ancestors** up
    the chain are restored together in one transaction, so the page becomes reachable again.
  - Otherwise → a plain single-row update.
- **Responses:** `200` - the updated `Document`. `401` / `403` / `404` / `500`.

---

### DELETE /api/documents/{documentId}

Permanently delete a document and its subtree.

- **Auth:** required.
- **Path param:** `documentId`.
- **Permission:** **OWNER only.** Non-owner (including collaborators) → `403`
  (`"Silme yetkisi sadece sayfa sahibine aittir."`). No access → `404`.
- **Behavior:** deletes the document plus **all descendants** in a single `deleteMany`
  (atomic). Descendant IDs are gathered breadth-first, bounded to 100 levels.
- **Responses:** `200` - `{ "success": true }`. `401` / `403` / `404` / `500`.

---

### PATCH /api/documents/reorder

Persist the sibling ordering of pages after a drag-and-drop.

- **Auth:** required.
- **Body:** `{ "orderedIds": string[] }` - document IDs in their new order.
- **Behavior:** sets `position = index` for each ID, **scoped to the caller's own documents**
  (`updateMany` filtered by `userId`); IDs owned by others are silently skipped.
- **Responses:**
  - `200` - `{ "success": true }`.
  - `400` - `orderedIds` is not an array of strings (`"orderedIds bir string dizisi olmalı."`).
  - `401` / `500`.

---

## Collaborators

### GET /api/documents/{documentId}/collaborators

List a document's collaborators and pending invitations.

- **Auth:** required.
- **Path param:** `documentId`.
- **Permission:** **OWNER only** - collaborator and invite emails are treated as sensitive.
  Non-owner (even with access) → `403` (`"Bu işlem için sahip olmanız gerekiyor."`).
  No access → `404`.
- **Responses (`200`):**

  ```json
  {
    "owner": { "id": "<userId>" },
    "collaborators": [
      { "id", "userId", "name", "email", "role" }
    ],
    "pendingInvitations": [
      { "id", "email", "role", "status", "createdAt" }
    ]
  }
  ```

  `pendingInvitations` only includes invitations with `status = PENDING`.
- `401` / `500`.

---

### DELETE /api/documents/{documentId}/collaborators

Remove a collaborator from a document.

- **Auth:** required.
- **Path param:** `documentId`.
- **Query param:** `userId` (required) - the collaborator to remove.
- **Permission:** **strict owner** - verified by looking up the document with
  `id = documentId AND userId = caller`. Not owner → `403` (`"Yetkiniz yok."`). Ancestor-based
  access does **not** qualify here.
- **Behavior:** deletes the matching `Collaborator` row(s) and also deletes any `Invitation`
  for that document addressed to the removed user's email, so a removed user is not left with a
  stale accepted/pending invite.
- **Responses:**
  - `200` - `{ "success": true }`.
  - `400` - missing `userId` (`"Kaldırılacak kullanıcı ID gerekli."`).
  - `401` / `403` / `500`.

---

## Invitations

An `Invitation` links a document, an inviter, an email, an optional resolved invitee user, a
`role` (`EDITOR` | `VIEWER`), and a `status` (`PENDING` | `ACCEPTED` | `DECLINED`).
`(documentId, email)` is unique.

### POST /api/invitations

Invite someone (by email) to collaborate on a document.

- **Auth:** required.
- **Body:**

  | Field | Type | Required | Notes |
  | --- | --- | --- | --- |
  | `documentId` | string | yes | Caller must own this document. |
  | `email` | string | yes | Normalized (trim + lowercase). |
  | `role` | `"EDITOR"` \| `"VIEWER"` | no | Defaults to `EDITOR`. |

- **Permission:** **strict owner** of `documentId` (verified via `id + userId`). Otherwise `404`
  (`"Doküman bulunamadı veya yetkiniz yok."`).
- **Behavior:**
  - Resolves the invitee to an existing user by email if one exists (stored as `inviteeId`).
  - If an invitation for `(documentId, email)` already exists:
    - `status = ACCEPTED` → `409` (`"Bu kişi zaten işbirlikçi."`).
    - otherwise → the existing invite is reset to `PENDING` with the new `role` and returned
      (`200`).
  - Otherwise a new invitation is created (`201`).
- **Responses:**
  - `201` - new `Invitation` created.
  - `200` - existing pending invitation updated.
  - `400` - missing `documentId`/`email`, invalid `role` (`"Geçersiz rol."`), or inviting
    yourself (`"Kendinizi davet edemezsiniz."`).
  - `404` - not the owner. `401` / `500`.

---

### GET /api/invitations

List the current user's incoming pending invitations.

- **Auth:** required.
- **Params:** none.
- **Behavior:** returns invitations with `status = PENDING` where `inviteeId = caller` **or**
  `email = caller's email`, ordered by `createdAt` desc.
- **Responses (`200`):** array of `Invitation` objects, each including
  `document: { id, title, icon }` and `inviter: { name, email }`.
- `401` / `500`.

---

### PATCH /api/invitations/{invitationId}

Accept or decline an invitation addressed to the caller.

- **Auth:** required.
- **Path param:** `invitationId`.
- **Body:** `{ "status": "ACCEPTED" | "DECLINED" }`.
- **Behavior:**
  - The invitation must be `PENDING` and addressed to the caller (`inviteeId = caller` or
    `email = caller`), else `404`.
  - On `ACCEPTED`: a `Collaborator` row is **upserted** for `(documentId, caller)` with the
    invitation's `role`.
  - The invitation's `status` is updated and `inviteeId` is set to the caller (binds an
    email-only invite to the accepting account).
- **Responses:**
  - `200` - the updated `Invitation`.
  - `400` - status not `ACCEPTED`/`DECLINED`
    (`"Geçersiz durum. ACCEPTED veya DECLINED olmalı."`).
  - `404` - invitation not found / not addressed to caller / not pending. `401` / `500`.

---

### DELETE /api/invitations/{invitationId}

Cancel an invitation you sent.

- **Auth:** required.
- **Path param:** `invitationId`.
- **Permission:** the caller must be the **inviter** and the invitation must be `PENDING`, else
  `404` (`"Davet bulunamadı veya iptal edilemez."`).
- **Responses:** `200` - `{ "success": true }`. `401` / `404` / `500`.

---

## Search

### GET /api/search

Full-text search across the caller's accessible documents. **[v1.5]** now matches document
**content** in addition to titles and returns snippets.

- **Auth:** required.
- **Query param:** `q` - the search string (trimmed). If empty or missing, returns `[]`.
- **Behavior:**
  - Matches non-archived documents where the caller is the **owner or a direct collaborator**
    and where **`title` OR `contentText`** contains `q` (case-insensitive).
  - Ordered by `updatedAt` desc, capped at **20** results.
  - For each hit, a `snippet` is built from `contentText` (a ~75-char window around the first
    match, snapped to word boundaries, with ellipses; plain text, no HTML). `matchedIn` is
    `"content"` when a content snippet exists, otherwise `"title"`.
- **Responses (`200`):** array of
  `{ id, title, icon, parentId, snippet, matchedIn }` where `snippet` is a string or `null` and
  `matchedIn` is `"content"` | `"title"`.
- `401` / `500`.

- **Scope note:** search uses the **owner + direct collaborator** scope. Unlike single-document
  GET, it does **not** grant access purely through the ancestor chain.

---

## Files & Upload

### POST /api/upload

Upload an image and get back a URL to reference it.

- **Auth:** required (`getSession()`).
- **Request:** `multipart/form-data` with a `file` field.
- **Validation:**
  - Allowed MIME types: `image/jpeg`, `image/png`, `image/gif`, `image/webp`. Anything else
    (including SVG, which can carry scripts) → `400`.
  - Max size **5 MB** → `400` otherwise.
  - The stored file extension is derived from the **validated MIME type**, not the client-supplied
    filename, eliminating path-traversal and spoofed-extension risk.
- **Behavior:** stores the file at `<UPLOAD_DIR>/<userId>/<uuid>.<ext>` (`UPLOAD_DIR` defaults to
  `<cwd>/data/uploads`), creating the per-user directory as needed.
- **Responses:**
  - `200` - `{ "url": "/api/files/<userId>/<fileName>" }`.
  - `400` - no file (`"Dosya bulunamadı."`), unsupported type, or too large.
  - `401` / `500`.

---

### GET /api/files/{...path}

Serve a previously uploaded (private) file.

- **Auth:** required, **self-enforced.** This route is **excluded from the middleware matcher**,
  so it reads the `kotion-token` cookie and verifies the JWT itself. Missing/invalid token →
  `401` (`"Yetkisiz erişim."`).
- **Path:** catch-all segments resolved under `UPLOAD_DIR` (e.g. `/api/files/<userId>/<file>`).
- **Behavior & security:**
  - **Path-traversal guard:** the resolved path must equal `UPLOAD_DIR` or start with
    `UPLOAD_DIR + separator`; otherwise `403` (`"Erişim reddedildi."`). The separator check
    prevents sibling directories sharing the prefix (e.g. `uploads-evil`) from passing.
  - Non-file targets or read errors → `404`.
  - **Note:** any authenticated user who knows a valid path may fetch the file; access is gated on
    a valid session, not on ownership of the specific file.
- **Response (`200`):** raw image bytes with headers:
  - `Content-Type` inferred from extension (`jpg/jpeg`, `png`, `gif`, `webp`, `svg`; otherwise
    `application/octet-stream`).
  - `Cache-Control: private, max-age=31536000, immutable`
  - `X-Content-Type-Options: nosniff`
  - For SVG, `Content-Disposition: attachment` (served as a download so it cannot execute in the
    app origin).
- `401` / `403` / `404`.

---

### POST /api/documents/{documentId}/attachments

Attach a file to a page (the "Dosya Eki" block). Added in v1.9.0.

- **Auth:** required, plus EDIT access to the page (`OWNER` or `EDITOR`, direct or inherited, decided by `getAccessInfo` in `src/lib/document-access.ts`). Same-origin rule (`isSameOriginRequest` in `src/lib/request-origin.ts`): `Sec-Fetch-Site` must be `same-origin` when present; without it an `Origin` header must name the host the request was sent to (`X-Forwarded-Host`, else `Host`); a request with neither header (not a browser) is allowed with its session. Otherwise `403`.
- **Request:** `multipart/form-data` with one `file` field.
- **Validation** (`src/lib/attachment-rules.ts`):
  - The type is decided by the extension of the cleaned file name and then confirmed by the file's first bytes. The MIME type the client sends is ignored.
  - Allowed: `pdf` (starts with `%PDF-`); `docx`, `xlsx`, `pptx`, `odt`, `ods`, `odp`, `zip` (`PK\x03\x04`); `doc`, `xls`, `ppt` (OLE header); `txt`, `md`, `csv`, `json` (valid UTF-8 without NUL bytes); `jpg`/`jpeg`, `png`, `gif`, `webp` (magic numbers). Anything else (HTML, SVG, scripts, executables, unknown) is refused.
  - At most **25 MB** per file; there is no quota. Checked from `Content-Length` before the body is read and again while it is read.
  - The file name is cleaned for display and download: directory parts, control, direction and invisible characters are removed, the length is limited to 200 characters with the extension kept. Turkish letters stay.
- **Behavior:** stores the file at `<UPLOAD_DIR>/attachments/<documentId>/<uuid>.<ext>` (never overwrites) and creates an `Attachment` row. If the row cannot be created the file is removed again.
- **Responses:**
  - `201`: `{ "id", "name", "mimeType", "size", "url": "/api/attachments/<id>" }`.
  - `400`: not multipart (`"Geçersiz istek."`), no file, type not allowed, empty file (`"Boş bir dosya eklenemez."`), content does not match the extension (`"Dosyanın içeriği uzantısıyla uyuşmuyor."`).
  - `401`: no session. `403`: viewer (`"Bu sayfayı düzenleme yetkin yok."`) or a cross-site request.
  - `404`: page not found or no access (`"Sayfa bulunamadı."`).
  - `409`: the page or one of its ancestors is in the trash (`"Çöp kutusundaki bir sayfaya dosya eklenemez."`).
  - `413`: over 25 MB (`"Dosya boyutu 25 MB'tan büyük olamaz."`) or the body arrived cut short (`"Dosya sunucuya eksik ulaştı. Tekrar dene."`).
  - `500`: `"Dosya yüklenirken bir hata oluştu."`.

---

### GET /api/attachments/{attachmentId}

Download an attached file. Added in v1.9.0.

- **Auth:** required, plus READ access (any role, direct or inherited) to the page the file was attached to. A block copied to another page still follows the attachment's own page.
- **Responses:**
  - `200`: the file, streamed, always as a download: `Content-Disposition: attachment; filename="<ASCII fallback>"; filename*=UTF-8''<encoded name>`, `Content-Type` the verified type for images and PDF and `application/octet-stream` otherwise, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`.
  - `401`: no session.
  - `404`: `"Dosya bulunamadı."` for an unknown id, a page the user cannot read, or a file missing on disk. The answer is the same in every case, so it does not reveal whether an attachment exists.
- **HEAD:** same checks and headers, without the body.
- **Path safety:** the path is built only from database values, which are checked against strict patterns, resolved and required to stay inside `UPLOAD_DIR`. Symbolic links are not followed.

---

### DELETE /api/attachments/{attachmentId}

Delete an attached file for everyone. Added in v1.9.0.

- **Auth:** required, plus EDIT access to the page the file was attached to, whichever page the block sits on. Same-origin rule as the upload.
- **Behavior:** deletes the `Attachment` row, then the file. A file already missing is fine; any other file system error is logged and the answer is still `200`, because without the row the file can no longer be downloaded. Copies of the block on other pages then get `404` on download. The editor block removes itself after a successful delete, outside the undo history.
- **Responses:** `200` `{ "success": true }`; `401`; `403` (`"Geçersiz istek."` for a cross-site request, `"Bu sayfayı düzenleme yetkin yok."` for a viewer); `404` `"Dosya bulunamadı."` for an unknown id, a page the user cannot read or an attachment deleted meanwhile; `500` `"Dosya silinirken bir hata oluştu."`.

---

## Link Preview

### POST /api/link-preview

Reads the title, description and picture of a web page for a link card. Added in v1.9.0.

- **Auth:** required. **Rate limit:** 30 per minute per user (in memory); `429` with `Retry-After`.
- **Body:** `{ "url": string }`, http or https, at most 2048 characters.
- **Responses:**
  - `200` `{ url, title, description, image, site }`: `url` is the normalised address that was sent (not the address after redirects); `title` at most 200 characters, `description` at most 300; `image` an absolute public http(s) address or null; `site` the page's site name, otherwise the host name.
  - `200` `{ url, site }` when the page cannot be read: DNS failure, a name that resolves to a non-public address, a refused redirect or more than 3, a non-2xx status, not HTML, a compressed body, timeout or connection error, or too many previews running on the server (at most 4).
  - `400` `"Geçerli bir bağlantı adresi gönder."` for a missing or too long address.
  - `400` `"Bu adres açılamıyor."` when the address itself is not allowed: a scheme other than http/https, credentials, a port other than 80/443, local names (`localhost`, `*.local`, `*.internal`, single-label names) or a private or special IP literal.
  - `401`, `500` (`"Bağlantı önizlemesi alınamadı."`).
- Every response has `Cache-Control: no-store`. The remote body and remote error details are never returned. The guard is described in `architecture.md` 3.4.12.

---

## Mentions

### POST /api/documents/titles

Current titles and icons of several pages at once, for the page mentions on a page. Added in v1.9.0.

- **Auth:** required.
- **Body:** `{ "ids": string[] }`, at most **100** ids. Duplicates are answered once; strings that cannot be page ids are skipped.
- **Behavior:** each page is checked with `getAccessInfo`. Pages that do not exist, that the caller cannot read, that are in the trash or that sit under a trashed page are **left out silently**, so the answer reveals nothing about them.
- **Responses:** `200` array of `{ id, title, icon }`; `400` for a malformed body (`"Geçersiz istek."`) or more than 100 ids (`"Tek seferde en fazla 100 sayfa sorulabilir."`); `401`; `500`.

### GET /api/documents/{documentId}/people

The people who can be mentioned on a page: everyone who can read it. Added in v1.9.0.

- **Auth:** required, plus any read access to the page. No access or no such page: `404` (`"Sayfa bulunamadı."`).
- **Behavior:** the owners of the page and of every page above it, plus every user with a `Collaborator` row on any of those pages. Pending invitations are not included. Sorted by name in Turkish order.
- **Responses:** `200` array of `{ id, name }`. **E-mail addresses are never returned**, which is why this endpoint is open to viewers while `GET .../collaborators` stays owner-only.

---

## Tags

Tags are personal: every route filters by the caller and answers `404` (`"Etiket bulunamadı."`) for an unknown id and for someone else's tag alike. State-changing routes refuse cross-site requests with `403` (`isSameOriginRequest`). Added in v1.10.0.

- `GET /api/tags`: the caller's tags `[{ id, name, color, pageCount }]` in Turkish alphabetical order. `pageCount` counts only pages the caller can read now and that are not in the trash.
- `POST /api/tags` `{ name, color? }`: `201` with the tag. `400` for a bad name (`"Etiket adı boş olamaz."`, `"Etiket adı en fazla 40 karakter olabilir."`) or colour (`"Geçersiz etiket rengi."`); `409` when the name is taken, compared with Turkish case folding (`"Bu adda bir etiketin zaten var."`), or at the limit of 200 tags per user (held under concurrent requests by a per-user advisory lock). Without `color` the next palette colour is used. Colours are palette keys: gray, blue, green, yellow, orange, red, pink, purple.
- `PATCH /api/tags/{tagId}` `{ name?, color? }`: `200` with the tag and its count.
- `DELETE /api/tags/{tagId}`: `200` `{ success: true }`; removes the tag from every page.
- `GET /api/tags/{tagId}/documents`: `[{ id, title, icon, parentId }]`, at most 200; only pages the caller can read now, trash excluded, most recently edited first.
- `GET /api/documents/{documentId}/tags`: the caller's own tags on the page. Needs read access, else `404`. Other users' tags are never returned.
- `PUT /api/documents/{documentId}/tags` `{ tagIds }`: replaces the caller's tags on the page (any reader, viewers included). `400` for a malformed list or more than 20 tags; `404` without read access, when any id is not the caller's, or when a tag or the page is deleted while the request runs; `409` for a page in the trash or under a trashed page.
- `GET /api/search?q=&tag=`: `tag` limits results to pages with that tag of the caller; `q` may be empty when `tag` is given. Without `tag` the route behaves as before.

---

## Public Links

Added in v1.10.0. The guard and the content transformation are described in `architecture.md` 3.4.13.

- `GET /api/documents/{documentId}/public-link`: owner of the tree only. `200 { enabled, url, path, since }`. `401` without a session, `404` without access, `403` for collaborators (`"Herkese açık bağlantıyı yalnızca çalışma alanının sahibi yönetebilir."`).
- `POST /api/documents/{documentId}/public-link`: switches the link on with a new 256-bit token and answers the state as GET. A link that is already on is kept. Same-origin requests only. `409` for a page in the trash or under a trashed page. Does not change `updatedAt`.
- `DELETE /api/documents/{documentId}/public-link`: switches the link off and deletes the token for good. Same-origin only.
- `GET /api/public/{token}`: no session. `200 { title, icon, coverImage, content }` and nothing else; the content is transformed for the public. A malformed, unknown or switched-off token and a page in the trash (or under one) answer the same `404 { "error": "Bulunamadı." }`. After 30 misses from one client address (`CF-Connecting-IP`, else `X-Forwarded-For`; IPv6 counted per /64) within 15 minutes, further misses from that address answer `429` with `Retry-After`. A valid token always answers, and an unknown file or attachment under a valid token is a plain `404` that is not counted. The page `/p/{token}` shows the "Çok Fazla Deneme" screen with status 200 in that case.
- `GET /api/public/{token}/files/{file}`: an uploaded file by its opaque name `<key>[.<ext>]` as it appears in the content, only while the page's current image sources, cover, icon or link addresses show it; never by upload path and never under `attachments/`. Otherwise the same `404`. Streamed.
- `GET|HEAD /api/public/{token}/attachments/{attachmentId}`: a download, only when the attachment belongs to the page and a block in its current content shows it. Otherwise the same `404`.
- All public answers send `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer` and `X-Content-Type-Options: nosniff`.

---

## Access-Scope Rules

Access decisions come from `src/lib/document-access.ts`:

- **`getDocumentWithAccess(documentId, userId)`** resolves the caller's effective role for a
  single document, checking in order:
  1. **Owner** (`document.userId === userId`) → `OWNER`.
  2. **Direct collaborator** on that document → their stored role (`EDITOR` / `VIEWER`).
  3. **Ancestor-chain access** - walks up the `parentId` chain (bounded to 20 levels); if the
     caller owns or collaborates on any ancestor, that role is inherited by the child.
  - Used by: document GET / PATCH / DELETE, collaborators GET, and the `parentId` check in
    document POST.

- **`getAncestors(parentId, userId)`** **[v1.5]** builds the breadcrumb chain (root first). It
  is **access-filtered**: it stops at the first ancestor the caller cannot access, so a
  breadcrumb never leaks the title/icon of a hidden parent.

- **`getSharedDocuments(userId)`** returns non-archived documents where the user is a direct
  collaborator, annotated with `role` and `ownerName`.

- **Owner-only, no inheritance:** removing a collaborator (`DELETE .../collaborators`), creating
  an invitation (`POST /api/invitations`), and viewing collaborators require **strict ownership**
  of the specific document; ancestor-chain access does not qualify.

- **Owner + direct collaborator, no ancestor inheritance:** `GET /api/documents?shared=true`,
  `GET /api/documents?recent=true` **[v1.5]**, and `GET /api/search` **[v1.5]** scope results to
  documents the user owns or directly collaborates on.

---

## Data Model Reference

Prisma models backing the API (PostgreSQL). See `prisma/schema.prisma`.

- **User:** `id`, `name`, `email` (unique), `password` (bcrypt hash), `image?`, timestamps.
- **Document:** `id`, `title` (default `"Adsız"`), `content` (JSON), `contentText?`, `icon?`,
  `coverImage?`, `isArchived`, `isFavorite`, `isPublished`, `position`, `parentId?` (self
  relation, `onDelete: SetNull`), `userId` (`onDelete: Cascade`), timestamps.
- **Invitation:** `id`, `email`, `role` (`CollaboratorRole`, default `EDITOR`), `status`
  (`InvitationStatus`, default `PENDING`), `documentId`, `inviterId`, `inviteeId?`, timestamps.
  Unique on `(documentId, email)`.
- **Collaborator:** `id`, `role` (`CollaboratorRole`, default `EDITOR`), `documentId`, `userId`,
  `createdAt`. Unique on `(documentId, userId)`.
- **Enums:** `CollaboratorRole` = `VIEWER` | `EDITOR`; `InvitationStatus` = `PENDING` |
  `ACCEPTED` | `DECLINED`. `OWNER` is derived at runtime, not stored.
