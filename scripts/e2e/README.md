# End-to-End Checks

Plain Node scripts that send real requests to a local dev server and print PASS or FAIL per rule. They complement the unit tests: the unit tests cover the pure rules, these cover the routes and the database.

## Run

```bash
npm run dev                      # in one terminal
node scripts/e2e/sharing.cjs     # sharing, deletion, registration, rate limit, headers
node scripts/e2e/trash-lists-search.cjs
node scripts/e2e/account.cjs     # sessions, account settings, password change
node scripts/e2e/modules.cjs     # attachments, link preview refusals, page titles, people, CSP
node scripts/e2e/tags.cjs        # personal tags: privacy, access, trash, counts, tag filter
node scripts/e2e/public-link.cjs # public links; trips the limiter for unknown links, restart the dev server before a second run
```

`shot.cjs` takes a screenshot at any viewport size while signed in as a test account, which is how phone and dark layouts are checked:

```bash
node scripts/e2e/shot.cjs /documents 390 844 /tmp/phone.png --text "Menüyü Aç"
```

Both exit with a non-zero status when a check fails. The sharing script triggers the sign-in rate limit on purpose; restart the dev server before running it a second time.

## Test Accounts

The scripts read `scripts/e2e/.accounts.json` (git-ignored; never commit it). To create it on a fresh database:

```bash
REGISTRATION_OPEN=true npm run dev
node scripts/e2e/setup.cjs
```

The accounts only exist in the local development database. Never point these scripts at production.

## Unused Uploads Report

`scripts/orphan-files.cjs` lists uploaded files that no page refers to and that are older than 30 days, with size and age, plus totals. A file counts as referenced when its `/api/files/...` address appears anywhere in a page's icon, cover or content (every page, trash included, since trashed pages can be restored) or in an account picture. The reference logic is a copy of `src/lib/file-references.ts`, the source of truth; `src/lib/file-references.test.ts` runs the same cases against both copies.

The script only reads. It has no deletion code, reads the database in a read-only transaction and refuses any argument that asks for a deletion. It needs `DATABASE_URL` (taken from `.env` in the working directory when not set) and finds the upload directory the way the app does (`UPLOAD_DIR`, otherwise `./data/uploads`).

```bash
node scripts/orphan-files.cjs                                  # local development
docker compose exec -T app node - < scripts/orphan-files.cjs   # inside the production container
```

Unlike the checks above, this one is safe to run against production.
