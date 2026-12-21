# Changelog

All notable changes to Kotion are recorded here. The newest version is on top.
Versions follow Semantic Versioning.

## v1.12.0 (2026-12-21)

- Added: the first row and the first column of a table can be pinned, each on its own, with "İlk Satırı Sabitle" in the row menu and "İlk Sütunu Sabitle" in the column menu. They stay in view while a long or wide table scrolls.
- Fixed: a wide table whose columns were stored narrower than the smallest drawn width was opened a little too narrow and kept a small horizontal scroll although the screen had room.
- Changed: the outline (İçindekiler) sits at the left edge of the page; a wide table uses all the room to its right.

## v1.11.0 (2026-12-21)

- Added: tables wider than the text column. A table whose columns do not fit now reaches into the free space on both sides of the text by itself, only as far as it needs. "Tablo Genişliği" in the row and column menus switches a table between Otomatik, Tam Genişlik and Metin Sütunu. Works on read-only and public pages; tables inside columns, callouts and toggles stay in their container.

## v1.10.0 (2026-12-21)

New modules, second group. Eighth and last clean-up phase.

- Added: Etiketler. Personal tags with a name and one of eight colours; put on a page under its title, listed in the sidebar with their pages, and usable as a filter in search. Only you see your tags, also on shared pages.
- Added: Herkese Açık Bağlantı. The owner can switch a read-only public address on and off in the share dialog. Switching it off kills the address for good; switching it on again gives a new one. Sub-pages are not included, and the public page shows no owner, people, tags or links into the app.
- Changed: the sign-in and public link limiters keep a bounded number of entries.
- Security: an independent review ran before release; its findings were fixed (see `memory.md`).

## v1.9.0 (2026-12-21)

New modules, first group. Seventh clean-up phase.

- Added: Dosya Eki. Files (PDF, Office and OpenDocument documents, text, CSV, JSON, ZIP, images; 25 MB each) are attached to a page, follow that page's access rules and can be deleted for everyone from the block. Files that are pasted or dropped and are not images become attachments.
- Added: Bağlantı Kartı. A web address is shown with its title, description and picture; the server reads the page behind a guard that only reaches public addresses.
- Added: Video veya Harita. YouTube, Vimeo, Google Maps and OpenStreetMap can be embedded; pasting an address into an empty line offers a link, a card or an embed.
- Added: Tarih ve Anma. Typing "@" inserts a date, a person who can read the page or another page; page names stay current.
- Changed: search finds dates, people, attachment names and link card titles.
- Fixed: the production image no longer contains the project's source and documents; the build traced the whole project because of a path known only at run time.
- Security: an independent review ran before release; its findings were fixed (see `memory.md`).

## v1.8.1 (2026-12-21)

Clean-up and process. Sixth clean-up phase.

- Fixed: "Kaldığın Yerden Devam Et" listed pages that were only reordered or favourited; it now follows real edits to the title or content.
- Added: a read-only report of uploaded files that no page refers to (`scripts/orphan-files.cjs`). Nothing is deleted automatically.
- Changed: ESLint is set up and its findings are fixed; code comments are in English; unused code and styles are removed.
- Removed: the unused `public/logo.svg` and the finished v1.5 plan and spec under `docs/superpowers/`.

## v1.8.0 (2026-12-21)

Editor and tables. Fifth clean-up phase, built from the approved design draft.

- Changed: tables have a boxed look, start at the text's left edge, fill the column and scroll inside their own box when wide instead of pushing the page. Rows and columns are added with the bars under and beside the table; handles open menus to add, duplicate, move, align and delete; cells can be merged and split; a new table asks for its size.
- Added: Bilgi Kutusu (four colours), Açılır Liste, Alt Sayfa block, text and highlight colours, and an outline of the page's headings that can be switched on per page.
- Changed: the slash menu is grouped, searches Turkish words and keywords, opens upward when there is no room, and no longer swallows text such as a path that matches nothing.
- Changed: the format bar follows the selection without covering it and shows what is active; links are edited in a small form in the page instead of a browser prompt, and only web and mail addresses are accepted.
- Changed: code blocks indent with Tab, have a searchable language list and readable colours in both themes. Headings are 30, 24 and 20 pixels.
- Added: images can be pasted or dropped into a page, resized from the corners, aligned and captioned.
- Fixed: columns with set widths overflowed the text column; empty columns show a hint; the cursor starts in the first column.
- Fixed: a viewer could still see and use header controls; read-only pages now show a badge and no editing controls.
- Changed: the block handle finds its block reliably and its menu acts on that block; "Kopyala" that duplicated a block is now "Çoğalt".

## v1.7.0 (2026-12-21)

Interface foundation and phone layout. Fourth clean-up phase, built from the approved design draft.

- Added: account settings (name, password, theme, signed-in devices). A session can be ended from another device, and "sign out everywhere" and a password change end the sessions on the other devices. Signing out now ends the session on the server as well. Everyone signs in once more after this update, because sessions from before it cannot be listed or ended one by one.
- Added: a top bar on every page with the page path, the save state, export and share. On a phone it replaces the floating menu button; the sidebar is a drawer that starts closed and no longer pushes the page off the screen.
- Added: the icon picker opens on a short list of favourites, shows every icon grouped by category and finds icons by Turkish words. Emoji stay available for page icons.
- Changed: the interface uses icons only. Template cards, fallback icons and menus no longer contain emoji; emoji you put on your own pages and in your text are untouched.
- Changed: all wording addresses the user as "sen" and follows one set of capitalisation and punctuation rules; the glossary is applied throughout ("Sayfa", "Şablon", "Görüntüleyici", "Kenar Çubuğu").
- Changed: every dialog, menu and button outside the editor is built from the same parts. Dialogs keep keyboard focus inside and give it back on close; confirmations start on "Vazgeç".
- Changed: the sidebar shows where the open page sits (its parents open automatically), remembers which pages are expanded, and lets shared pages be expanded. Page rows are real links.
- Changed: secondary text, the accent colour, input borders and the dark theme's borders were adjusted to meet contrast requirements. Notifications follow the theme.
- Fixed: utility classes were silently overridden by unlayered base styles (for example borders and focus rings); the base styles now sit in their own layer.
- Fixed: page icon, title and text did not share a left edge. Controls that only appeared on hover could not be reached by keyboard or on touch screens.
- Fixed: search no longer flashes "no results" before the first answer, keeps the selected row in view and shows the shortcut for the user's platform.

## v1.6.2 (2026-12-21)

Trash, shared lists and search. Second half of the third clean-up phase.

- Fixed: restoring a page from the trash left its sub-pages behind. Pages that went to the trash together now come back together.
- Added: pages are deleted permanently 30 days after they were moved to the trash; the trash says so. Pages already in the trash start their 30 days now.
- Changed: only the owner of a workspace can move a page to the trash when other people's pages sit below it, because the trash now empties itself.
- Fixed: in a shared page tree everyone only saw the sub-pages they had created themselves. Everyone with access to a page now sees all of its sub-pages.
- Fixed: a favourited sub-page did not appear under Favourites, and opening a favourite repeated the favourites list instead of showing its sub-pages.
- Fixed: after reordering, every new page landed in second place.
- Fixed: search did not match across upper and lower case with Turkish letters (`NOTLARI`, `KIRMIZI`, `ığdır`). Search now also matches text typed without Turkish letters, covers sub-pages of shared trees, and treats `%` and `_` as ordinary characters.

## v1.6.1 (2026-12-21)

- Fixed: the Docker image of v1.6.0 could not be built. The Dockerfile copied the database driver's dependencies from a hand-kept list, and two of them no longer exist after the Prisma update. The image now relies on the packages Next.js already traces into the standalone output. v1.6.0 was never deployed; this release carries its changes.

## v1.6.0 (2026-12-21)

Save and sync robustness. First half of the third clean-up phase.

- Added: the page shows whether it is saved, saving, or could not be saved.
- Fixed: a failed save is retried until it succeeds instead of being dropped after one error message.
- Fixed: two tabs or devices editing the same page no longer overwrite each other silently. A save based on an outdated version is refused; the current version is shown, what was typed is kept as a local copy, and the user chooses.
- Fixed: content typed just before closing a tab is kept as a local copy when the closing save does not get through.
- Fixed: opening a page caused a save even when nothing was changed.
- Fixed: a title changed right before switching pages was lost.
- Fixed: export uses what the editor shows, not the last loaded content.
- Changed: an open page now asks the server only for a version number every three seconds, one request at a time, and not at all while its tab is hidden. The full page is fetched only when it changed. Typing no longer serializes the whole page on every key.
- Changed: a page trashed, restored or removed elsewhere is reflected in open tabs.
- Changed: Prisma client and adapter aligned with the CLI at 7.10.1.
- Removed: the global handler that hid editor position errors.

## v1.5.2 (2026-12-20)

Security and sharing rules. Second phase of the December 2026 clean-up.

- Security: Next.js 16.2.1 to 16.5.3, Prisma 7.5 to 7.10, Tiptap 3.20 to 3.35 and other patched dependencies. Known advisories went from 28 (2 critical) to 3, all in the Prisma command line tool.
- Fixed: a collaborator with edit rights could permanently delete the owner's pages by deleting a page of their own above them. Permanent deletion now only works from the trash and never removes other people's pages unless the owner of the workspace does it.
- Fixed: a collaborator could invite third parties into the owner's page tree through a page they created there, and the owner could not undo it. Sharing is now decided by the owner of the tree only.
- Fixed: a lower direct permission could override a higher inherited one, including ownership.
- Fixed: pages nested more than 21 levels deep answered "not found" even to their owner. Access is now resolved in one query at any depth; nesting is limited to 50 levels when a page is created.
- Fixed: restoring a page could pull someone else's page out of the trash; a page could be created under a trashed page and then appear nowhere.
- Changed: when a person is removed from a shared page, the pages they created inside it pass to the owner of the tree.
- Changed: registration is closed. Only invited e-mail addresses (and the first user of a new installation) can create an account. Set `REGISTRATION_OPEN=true` to open it.
- Added: sign-in and registration are rate limited.
- Fixed: malformed requests answer 400 instead of 500; names, e-mail addresses, passwords, titles, cover addresses and page content are validated.
- Added: security headers (no framing, no MIME sniffing, referrer policy, HSTS).
- Changed: `middleware.ts` became `proxy.ts` (Next.js 16 convention); the application port is bound to the loopback interface in Docker Compose.

## v1.5.1 (2026-12-20)

Session and data-loss fixes. First phase of the December 2026 clean-up.

- Fixed: after the session ended and the user signed in again, the "session ended" dialog came back and could not be closed until the page was reloaded by hand. The expired flag now follows the server in both directions.
- Changed: when the session ends, the password is asked in place. The page and anything typed into it stay as they are, and unsaved content is saved right after signing in.
- Changed: sessions now last 12 days and are renewed while the app is being used (previously a fixed 7 days). An idle open tab does not extend a session, and the password is asked again at the latest 90 days after it was last entered.
- Fixed: an unsaved local copy could overwrite newer content on the server the next time the page was opened. The copy now records its user, time and base version, and the user is asked when the server version is newer.
- Added: after being sent to the login page, signing in returns to the page the user came from.
- Added: a "page not found" screen and a load-error screen with retry on the page view, plus Turkish not-found and error pages. A page that cannot be opened no longer drops the user on the welcome screen without a message.
- Fixed: a redirect loop for a session cookie whose account no longer exists.
- Fixed: the favicon and logo were redirected to the login page for signed-out visitors.
- Changed: signing out waits for pending saves, removes local unsaved copies from the browser and reloads the app.
- Changed: when another account signs in in the same browser, tabs still showing the previous account reload instead of mixing the two.
- Changed: the version shown in the sidebar is read from `package.json`.

## v1.5.0 (2026-07-16)

- Added: full-text search over page content with highlighted snippets.
- Added: HTML and PDF export.
- Added: breadcrumb trail on pages.
- Added: recently edited pages on the welcome screen.
- Added: Vitest and unit tests for the pure helpers.

## v1.4.1 (2026-07-15)

- Fixed: editor live-sync data loss caused by non-canonical content comparison.
- Fixed: authentication hardening (no fallback JWT secret, 401 for API routes), file upload security, access checks, and a range of interface issues found in the first audit.
