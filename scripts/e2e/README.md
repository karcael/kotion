# End-to-End Checks

Plain Node scripts that send real requests to a local dev server and print PASS or FAIL per rule. They complement the unit tests: the unit tests cover the pure rules, these cover the routes and the database.

## Run

```bash
npm run dev                      # in one terminal
node scripts/e2e/sharing.cjs     # sharing, deletion, registration, rate limit, headers
node scripts/e2e/trash-lists-search.cjs
node scripts/e2e/account.cjs     # sessions, account settings, password change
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
