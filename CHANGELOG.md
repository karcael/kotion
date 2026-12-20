# Changelog

All notable changes to Kotion are recorded here. The newest version is on top.
Versions follow Semantic Versioning.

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
