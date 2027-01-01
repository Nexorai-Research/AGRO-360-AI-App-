# Tracker: Phase 0 (foundation)

A row is DONE only when a test for it passed when last run. Last run: `npx jest` on the four suites below, 4 suites, 31 tests, all passed.

| Item | Status | Evidence / limit |
| --- | --- | --- |
| API client: bearer, `X-Correlation-Id`, `X-Device-Id`, `X-App-Version` headers | DONE | `__tests__/client.test.ts` |
| `Idempotency-Key` only on mutations, caller key kept, same key reused on the 401 retry | DONE | `__tests__/client.test.ts` |
| `If-Match` sent as `"<version>"` | DONE | `__tests__/client.test.ts` |
| One refresh then one retry on 401; second 401 or failed refresh signs out | DONE | `__tests__/client.test.ts` |
| Network failure, 204, error body mapped to `ApiError` | DONE | `__tests__/client.test.ts` |
| Error code to translation key mapping | DONE (keys only) | `__tests__/errors.test.ts`. The translated texts themselves are not part of this row. |
| Money maths (Decimal, Indian grouping) | DONE | `__tests__/money.test.ts` |
| Config for dev, staging, production | DONE (parsing only) | `__tests__/config.test.ts`. No real staging or production values exist yet. |
| CI (lint, typecheck, test on pull request) | WRITTEN, NOT RUN | `.github/workflows/ci.yml` has not run on GitHub yet. |
| OpenAPI types generation | SCRIPT ONLY | `scripts/gen-api-types.mjs` exists. Types are NOT generated: no `openapi.json` is on disk and no staging URL is known. Untested. |
| Keycloak PKCE login, secure token storage, logout | NOT TESTED | No staging URL, no `agro360-mobile` client, no test users. Not run on a real Android phone. |
| i18n (English, Hindi, Marathi) and language picker | NOT TESTED | No test in this tracker row. |
| Sign in on a real Android phone, see name and permissions | NOT DONE | Needs staging API URL, Keycloak client and test users from the owner. |

# Tracker: Phase 1 (field and POS core)

| Screen | Status | Evidence / limit |
| --- | --- | --- |
| Home dashboard (`app/index.tsx`, `src/features/home/`) | DONE for the component logic, NOT RUN against the real backend | `__tests__/home.test.tsx`, 14 tests passed with a mocked API client: loading, empty, error with retry, offline with cached data and "as of" time, permission denied (by permission and by a 403), per user cache key, sign-out clears the cache, English, Hindi and Marathi, rupee formatting. Uses only `GET /reports/dashboard/owner?period=today` (backend M13 UC-223, marked DONE there, needs permission `reports.sales`). Response types are written by hand from the backend source, not generated (no OpenAPI file yet). The Maestro flow `maestro/home.yaml` is written and NOT run. Limits: the cache is in memory only, so after the app restarts with no network the screen shows the error state, not old numbers. The web home also shows payment mix, latest bills, expiring batches, "needs attention", insights, a sales goal and quick actions; those are NOT built here. The branch manager dashboard (UC-224 is only PARTIAL in the backend) is not used. Hindi and Marathi texts need a native speaker review. |
| Collections and receipts (`app/collections/index.tsx`, `app/collections/receipt-new.tsx`, `src/features/collections/`) | DONE for the component logic, NOT RUN against the real backend | `__tests__/collections.test.tsx`, 32 tests passed with a mocked API client (full suite 90 tests, 8 suites; lint and typecheck clean). Covers: outstanding list biggest first with decimal totals, follow-up tab, loading, empty, error with retry, offline with cached data and "as of" time, permission denied (by permission and by a 403), calling a customer; receipt form: amount checked as a decimal string, cheque fields, only enabled modes and never CREDIT, ONE Idempotency-Key reused on retry after a lost answer, a new key when the body changes, no double submit while sending, save blocked offline with a message, branch chosen for single-branch users, English and Hindi text. Backend: M09 UC-164 receive payment, UC-167 aging and UC-169 follow-up tasks are marked DONE there; endpoints `GET /reports/receivables/aging` (needs `reports.receivables`), `GET /credit/tasks` (needs `credit.followup`), `POST /receipts` (needs `receipt.create`), `GET /settings/payment-modes` and `GET /branches` (both need `org.config.view`), `GET /customers`. Response and body types are written by hand from the backend source, not generated (no OpenAPI file yet). The Maestro flow `maestro/collections.yaml` is written and NOT run. Limits: recording a task outcome (paid, promise, not reachable, dispute), promises to pay, cheque register, allocating a receipt by hand, receipt list and receipt share/print are NOT built. There is no connectivity listener (no NetInfo): "offline" is recognised when a call fails for lack of network, so the save button is not disabled the moment airplane mode is switched on, only after a failed call; a save that fails for lack of network keeps its key and is safe to tap again. Lists are cached in memory only. The receipt date is today in India time, taken when the form opens. Hindi and Marathi texts need a native speaker review. |

# Tracker: Phase 1, customer search and customer 360
A row is DONE only when a test for it passed when last run. Last run: `npx jest __tests__/customers` on 2 suites, 16 tests, all passed (mocked API client; nothing here was run against the real backend or on a phone).
| API calls: `GET /customers` (q, limit up to 500), `/customers/:id/360`, `/customers/:id/ledger` | DONE (mocked client) | `__tests__/customers-api.test.ts`. Request shapes were read from the backend code (`sales.controller.ts`), not checked against a running server. |
| Customer search: debounce, list, open a customer, load more | DONE (mocked client) | `__tests__/customers-screens.test.tsx`. The API pages only by raising `limit`, so "load more" re-reads the list with a larger limit (max 500). |
| Customer 360: profile, credit limit and outstanding, season totals, recent purchases | DONE (mocked client) | `__tests__/customers-screens.test.tsx`. Money shown with Indian grouping from strings. Purchase text comes from the API as sent. |
| Ledger (opening, closing, entries, newest first) | DONE (mocked client) | Loaded only when the user taps "Show ledger". Entry descriptions are the backend's English `purpose` text, not translated. |
| States: loading, empty, error with retry, permission denied, offline | DONE (mocked client) | Offline = no network after data was loaded: old data stays with "saved data as of HH:MM". The saved data lives in memory only, so after the app is closed there is no offline data. No SQLite cache yet. |
| Permission handling | DONE (mocked client) | A role without `customer.view` sees "no permission" and the API is not called; ledger hidden without `customer.ledger.view`; a 403 from the server also shows "no permission". The server stays the authority. |
| English, Hindi, Marathi texts | WRITTEN | Hindi and Marathi were written by the app team, not reviewed by a native speaker. |
| Maestro flow `maestro/customers.yaml` | WRITTEN, NOT RUN | No emulator or staging backend. The flow assumes a signed-in session and a customer named in `CUSTOMER_NAME`. |
| Link from the home screen to `/customers` | DONE later | The home menu's Customers module opens it (`src/features/home/modules.ts`, `__tests__/home-modules.test.tsx`). |
| Real data, real phone | NOT DONE | Needs the staging API, the Keycloak client and test users. |

# Tracker: Phase 1, screen "Stock check" (`app/stock.tsx`, branch `screen-stock`)
Backend used (all DONE in `docs/modules/M05-status.md`, UC-068): `GET /inventory/stock`, `GET /inventory/batches`, `GET /products/by-barcode/:code`, and for the branch and warehouse filters `GET /branches`, `GET /warehouses` (these need `org.config.view`; without it the filters are hidden).
| Stock list with search by code or name, branch and warehouse filter, paging | DONE (mocked API) | `__tests__/stock.test.tsx`, `__tests__/stock-logic.test.ts`. Not run against a real backend: no staging URL. |
| Batch and expiry view (with stock, expiring in 60 days, expired) | DONE (mocked API) | `__tests__/stock.test.tsx`. The batches endpoint has no text search or branch filter, so those are hidden on that tab. |
| Expiry highlighting in colour and words | DONE | `__tests__/stock.test.tsx`, `__tests__/stock-logic.test.ts` |
| Quantities and money as decimal strings, value hidden when the API sends none | DONE | `__tests__/stock.test.tsx`, `__tests__/stock-logic.test.ts` |
| States: loading, empty, error (with correlation id), offline, permission denied | DONE (mocked API) | `__tests__/stock.test.tsx` |
| Stale data labelled when a refresh fails for lack of network; "as of" time shown | DONE (mocked API) | `__tests__/stock.test.tsx`. LIMIT: the cache is in memory only. After the app is closed there is nothing to show offline (the SQLite cache from `docs/ARCHITECTURE.md` is not built). |
| Barcode scan to filter by product | PARTLY | The flow (scan, lookup, filter, not found) is tested with the scanner replaced by a fake. The real camera (`src/features/stock/BarcodeScanner.tsx`, `expo-camera`) has NOT been run on a device. `expo-camera` must be installed. |
| English, Hindi, Marathi strings | DONE (texts) | `src/i18n/locales/*.json`, key `stock`. Hindi and Marathi written by hand, need a native speaker review. |
| Maestro end to end flow | WRITTEN, NOT RUN | `maestro/stock.yaml`. Needs a signed-in session on a device or emulator. |
| Link to the Stock screen from home | DONE later | The home menu's Operations module opens it (`src/features/home/modules.ts`, `__tests__/home-modules.test.tsx`). |
| Branch filter shows only when the user may list branches | NOT TESTED against a real user | Depends on the user's permissions on staging. |

| Attendance check in and out (`app/attendance.tsx`, `src/features/attendance/`) | DONE for the component logic, NOT RUN against the real backend or on a phone | `__tests__/attendance.test.tsx`, 22 tests passed with a mocked API client: loading, empty history, check in and check out, recent days list, server refusal translated (ALREADY_CHECKED_IN), the same Idempotency-Key AND the same body (location included) reused on a retry after a network failure, a fresh key for the next action, no location asked before consent, consent saved with its own key, "Not now", phone refuses the location permission (punch still goes, without coordinates), stop sharing, no location card when the franchise does not allow it, offline (today not loaded, saved data shown, punch fails), 403 and missing permission (`hr.attendance.self`), English, Hindi, Marathi. Uses `GET hr/attendance/today`, `GET hr/attendance/mine`, `POST hr/attendance/check-in`, `POST hr/attendance/check-out`, `POST hr/me/geo-consent` (backend M12 UC-214, marked DONE there, with the note that its integration tests are pending). Response and request shapes are written by hand from the backend source, not generated (no OpenAPI file yet). The Maestro flow `maestro/attendance.yaml` is written and NOT run. Added `expo-location` (needs a new native build; the permission text is in `app.json`). Limits: check in and out are online only, nothing is queued offline; the route `/attendance` exists but no button on the home screen opens it yet; the geo-fence flag text and the "flag" field from the server are English only and not shown; the branch geo-fence only flags, the app never blocks; the web screen also lets HR mark and correct days and export a register, those are NOT built here. Hindi and Marathi texts need a native speaker review. |

# Tracker: Phase 1, POS billing (`app/pos.tsx`, `src/features/pos/`)
| POS billing counter | DONE for the component logic, NOT RUN against the real backend or on a phone | `__tests__/pos.test.tsx`, 13 tests passed with a mocked API client: product search, add and merge lines, qty/price/discount checked as decimal strings, the server prices the bill (`POST /sales/invoices/preview`, only the newest answer is shown), customer or walk-in, split tenders by enabled mode (never CREDIT), walk-in must pay in full, change on cash, ONE Idempotency-Key per bill reused after a lost answer (new key if the bill changes), no double submit, offline message, no permission (`sales.pos.use`) makes no API call, English and Hindi. Uses `GET /branches`, `/warehouses`, `/settings/payment-modes`, `/products`, `/products/by-barcode/:code`, `/customers`, `POST /sales/invoices/preview`, `POST /sales/invoices`. Types are written by hand from the backend source. Limits NOT built: hold and resume bill, invoice list, returns and cancel, invoice print/share/PDF, shifts and day-end, quick-add customer, batch pick and FEFO override, crop-protection capture, wholesale. The real barcode camera is not run on a device. Offline is recognised only after a failed call (no NetInfo). No Maestro flow yet. Hindi and Marathi texts need a native speaker review. |

# Tracker: Phase 1, POS step 1 rest (branch `pos-invoices-shifts`)
Last run: `npx jest __tests__/pos` 2 suites, 29 tests passed (mocked API client; nothing here was run against the real backend or on a phone).
| Item | Status | Evidence / limit |
| --- | --- | --- |
| Hold and resume a bill (`GET/POST /sales/held`, `GET/DELETE /sales/held/:id`) | DONE (mocked client) | `__tests__/pos-more.test.tsx`: resume restores lines, customer and bill discount, then drops the held bill; hold sends label and cart with a key. Held bills are on the server, not on the phone. |
| Quick-add customer (`POST /customers/quick`) | DONE (mocked client) | Mobile checked 10 digits starting 6-9; hidden without `customer.create`. |
| Invoice list (`app/invoices.tsx`) | DONE (mocked client) | Last 100 only; no paging, search or filter. |
| Return (credit note) and cancel | DONE (mocked client) | Quantity checked as a decimal against what is left; one Idempotency-Key kept across a lost-answer retry. One line per credit note (the web does the same). Buttons hidden without `sales.return` / `sales.invoice.cancel`. |
| Invoice share link / send to customer | DONE (mocked client) | Opens the phone share sheet with the server link (`POST /sales/invoices/:id/share`). Send to customer only queues it; the WhatsApp provider is a mock on the backend. |
| Print, PDF (`src/features/pos/print.ts`, buttons on `app/invoices.tsx`) | DONE (mocked client and mocked `expo-print` / `expo-sharing`) | `__tests__/pos-print.test.tsx` (7 tests) and 2 new tests in `__tests__/client.test.ts`. The API client got a text mode (`as: 'text'`) so it can read `GET /sales/invoices/:id/print?paper=A4` with the bearer token. Print opens the phone print dialog; PDF makes a file with `expo-print` and opens the share sheet with `expo-sharing`; message when the phone cannot share; server refusal shown; buttons hidden without `sales.invoice.print`. Limits: the PDF is made on the phone from the server's HTML page, not the server's `/pdf` endpoint; A4 only (the 80mm paper option is not used); the real print dialog, the share sheet and a real printer were NOT run on a phone; Bluetooth thermal printing is still out of scope; the server marks a reprint as Duplicate, so each tap is a counted print. Credit note PDF (`GET /sales/returns/:id/pdf`) is NOT built. |
| Shifts: open, close, day-end (`app/shifts.tsx`) | DONE (mocked client) | Cash as decimal strings; difference shown before closing; day-end only with `pos.dayend`. Cash in / out inside an open shift (`POST /pos/shifts/:id/cash-movements`: kind, amount 1 paisa to 1,00,00,000 as a 2-place string, reason 2 to 200 letters, one Idempotency-Key kept on retry) and the day-end history list (`GET /pos/day-end`, last 100 closed days, only with `pos.dayend`) are DONE (mocked client): `__tests__/pos-shifts-extra.test.tsx`, 9 tests. Limits: the history shows sales, bills and cash difference only (the full summary, bank deposits and per-tender totals are not shown); no day-end preview before closing; denominations count on close is not built; only the cashier of a shift can record a movement (the server refuses others and the message is shown). |
| Sales register report (Reports screen, kind "Sales register", `GET /reports/sales-register`, needs `reports.sales`) | DONE (mocked client) | `__tests__/reports-register.test.tsx`, 6 tests: totals and rows in rupees from strings, tax invoice / bill of supply / credit note labels, first 100 rows shown with a count of the rest, empty, offline, hidden without `reports.sales`, Hindi. Limits: period is last 7 / 30 / 90 days only; no branch, customer, cashier or status filter; the server's CSV export is not used; the first 100 rows of up to 5,000 are shown; cancelled bills are listed but the server leaves them out of totals (the screen says so). NOT built: the accounting entries of an invoice (web "Entries" button). |
| Links | DONE | Home quick links to Invoices and Shifts. |
| Maestro flows, real phone, staging | NOT DONE | Needs staging URL, Keycloak client and test users. |

# Tracker: Step 2, Products and Inventory (branch `products-inventory`)
Last run: `npx jest __tests__/products-inventory` 1 suite, 17 tests passed (mocked API client; nothing here was run against the real backend or on a phone).
| Item | Status | Evidence / limit |
| --- | --- | --- |
| Product list with search and status filter (`app/products/index.tsx`) | DONE (mocked client) | First 100 only, no paging. Needs `product.view`. |
| Product detail: prices, status, activate / deactivate / archive | DONE (mocked client) | Stock-on-hand warning from the server needs a second deliberate tap (`confirmStock`). |
| Product create and edit (`app/products/form.tsx`) | DONE (mocked client) | Decimal checks; MRP rule; edit sends `If-Match` version and clears blank optional fields; duplicate warning asks then resends with `confirmDuplicate`. NOT built: pack size and pack unit, HSN-not-in-library confirm, grade, crop, variety, composition and units tabs, regulated flags. |
| Barcodes: list, generate internal EAN-13, add, remove | DONE (mocked client) | Hidden without `product.barcode`. The barcode picture is not drawn, only the number. |
| Price history and set price | DONE (mocked client) | Cost shown only with `inventory.value.view`; loss warning when cost is above selling price. |
| Stock adjustments: create draft, submit, cancel, approve, reject (`app/adjustments.tsx`) | DONE (mocked client) | One line per adjustment (the web does the same). A decrease above stock on hand is refused on screen. Approve and reject follow the server's maker-checker rule; the app only hides buttons. |
| Transfers inside a branch and move to damaged stock (`app/transfers.tsx`) | DONE (mocked client) | Between branches is not available in the backend either. NOT built: write-off. |
| Batches with stock: block and release (`app/batches.tsx`) | DONE (mocked client) | NOT built: expiry extension request and approval, expired and expiring tabs (the Stock check screen shows expiry). |
| NOT built | | Categories, brands, units, price lists, tax mapping, import / export, labels, opening stock, stock ledger, reorder rules and alerts, valuation. |
| Real data, real phone, Maestro flows | NOT DONE | Needs staging URL, Keycloak client and test users. Hindi and Marathi texts need a native speaker review. |

## Step 4: HR self-service, owner reports, accounts and compliance (view)

All lines below: mocked API, not run against the real backend. Tests: `__tests__/wp38-leave.test.tsx` (27 passing), `__tests__/reports-accounts.test.tsx` (24 passing). tsc and eslint clean. No device run was done.

DONE (screen plus passing test)
- Leave (`/leave`, `src/features/hr/LeaveScreen.tsx`): balances, my requests, apply (date checks, one Idempotency-Key reused on retry, new key when the body changes), cancel, and for hr.leave.approve a team tab with approve and reject (reject needs a reason of 3 or more letters). Endpoints: GET /hr/leaves, /hr/leave-balances, /hr/leave-types; POST /hr/leaves, /hr/leaves/:id/cancel, /approve, /reject.
- My payslips (`/payslips`): list and expandable detail, money by formatINR from strings. GET /hr/payslips.
- Field visits and beat plans (`/visits`): planned beats, last 7 days of visits, record a visit (offlineRef equals the Idempotency-Key, so a lost answer cannot store it twice), plan a beat, cancel a beat. GET /hr/beat-plans, /hr/field-visits; POST /hr/field-visits, /hr/beat-plans, /hr/beat-plans/:id/cancel.
- Advances (`/advances`): list with open and outstanding totals, request (amount validated as a decimal string, 2 places, max 1,00,00,000; installments 1 to 60; sent as strings). GET /hr/advances, /hr/me; POST /hr/advances.
- Reports (`/reports`): sales analysis, profitability, collection efficiency (with ageing), tax summary, losses; 7/30/90 days; group by; plain View bars. Only reports the user has permission for are offered (reports.sales, reports.financial, reports.receivables). GET /reports/sales/analysis, /profitability, /collections/efficiency, /tax/summary, /losses.
- Accounts (`/accounts`, view only): day book, trial balance, ledger balances. GET /reports/day-book, /reports/trial-balance, /finance/accounts?balances=true.
- Compliance (`/compliance`, view only): GST summary (GSTR-3B figures), HSN summary, input credit register, this month or last. GET /gst/gstr3b, /gst/hsn-summary, /gst/itc-register.
- Each screen has loading, empty, error, offline and permission-denied states, and English, Hindi, Marathi texts (`i18n-parts/step4.json`, to be merged into the locale files).

NOT built
- Beat plan creation for another employee, mark-missed, visit summary (planned vs actual), field visit location (no GPS captured), photo on a visit.
- Advance approve, cancel, repay (payroll and cash roles, web only). Advance request is for the logged-in employee only.
- Payslip print or HTML download or share; payslip PDF.
- Leave: leave type and balance admin, applying on behalf of another employee, attachments.
- Payroll runs, salary structures, incentives, performance, employee master (web only).
- Reports: purchase analysis, inventory reports, staff productivity, customer analytics, branch comparison, audit, saved views, custom reports, CSV/Excel/PDF export, branch filter, custom date range.
- Accounts: cash book, bank book, general ledger of one account, profit and loss, balance sheet, vouchers, journals, expenses, petty cash, bank reconciliation, budgets, any posting.
- Compliance: GSTR-1 tables, snapshots and freeze, GSTR-2B import and reconciliation, ITC block rules, RCM, TDS, e-invoice, agri registers (compliance-agri).

Limits
- Day book shows the first 200 entries. Reports show the top 30 rows.
- Dates are typed as YYYY-MM-DD (no date picker). Month pickers are fixed to this month and last month.
- Percentages from the server are used only for bar width; displayed numbers stay strings. The "per installment" hint rounds up to match the server.
- Reports, accounts and compliance have no cache-age banner; pull to retry on error only.
- `src/features/hr/kit.tsx` adds useAction, Gate, Bar, Line on top of `src/ui/kit.tsx` (which is untouched).
- Jest in a `.claude/worktrees` folder needs `--testPathIgnorePatterns=/node_modules/` because package.json ignores `/.claude/`.
- Home QuickLinks, locale files and `app/_layout.tsx` are not edited; the nav texts (`nav.leave`, `nav.payslips`, `nav.visits`, `nav.advances`, `nav.reports`, `nav.accounts`, `nav.compliance`) are in the parts file for the integrator to wire to routes /leave, /payslips, /visits, /advances, /reports, /accounts, /compliance.

## Step 5: account and admin screens

All lines below: mocked API, not run against the real backend. Evidence: `__tests__/step5-account.test.tsx` and `__tests__/step5-admin.test.tsx` (51 tests passing).

DONE (each covered by loading / empty / error / offline / permission-denied tests where it applies):
- My account (`/account`, needs `identity.session.view`): display name and language (`GET/PUT /me/preferences`, only changed fields sent), sign-ins list (`GET /auth/sessions`, address already masked by the server), end one sign-in (`DELETE /auth/sessions/:id`), sign out everywhere with a confirm step (`POST /auth/logout-all`, then this phone signs out), own devices (`GET /devices`) and revoke with a reason of 5+ characters (`POST /devices/:id:revoke`). Idempotency-Key is reused on a lost-answer retry and renewed when the body changes. No device key, token or password is shown.
- Users (`/users`, needs `identity.user.manage`): list with search, status filter, load more (`GET /users`), details, deactivate with a 10+ character reason (`POST /users/:id:deactivate`), activate again (`POST /users/:id:reactivate`). Role names come from `GET /roles` only when the person also holds `identity.role.manage`; otherwise a count is shown.
- Roles (`/roles`, `identity.role.manage`): view only, permissions grouped by area, approval limits (`GET /roles`).
- Audit trail (`/audit`, `identity.security.manage`): read only list with action, entity, user id, from and to filters, validated before sending, load more (`GET /audit`). India-day range, `to` is exclusive.
- Documents (`/documents`, `org.document.view`): list with search, status and category filters, load more (`GET /documents`); deactivate and restore only with `org.document.manage` (`POST /documents/:id:deactivate|restore`).
- Settings (`/settings`): view only. Company (`org.company.manage`, bank account number masked to the last 4), branches, payment modes, business rules (`org.config.view`). Each part fails on its own.

NOT built:
- Change password, two-factor sign-in setup, registering a new device (the device key is shown once, so it is left to the web app).
- Add or edit user, unlock, reset 2FA, user sessions of other people.
- Create, edit or delete roles; change permissions or limits.
- Document upload, replace, versions list and file download (file content is base64 in the API; not done on the phone).
- Editing any setting; tax, number series, print templates, field and menu configuration (`configuration.js`), import history, Security centre (`security.js`).
- Platform-owner screens (Franchises, Plans, platform audit) skipped on purpose.
- Nav entries exist only as texts (`nav.*` in `i18n-parts/step5.json`); the Home quick links and locale files are not edited here, so merge the texts and links in a later step.

Limits: shapes are hand-copied from the backend source and not checked against a running server. The `/.claude/` path is ignored by the jest config, so in a worktree run jest with `--testPathIgnorePatterns=/node_modules/`.

## Step 3: purchases, complaints, collection follow-up

All lines below: mocked API, not run against the real backend, not run on a phone or emulator. Evidence is Jest only (`__tests__/purchase.test.tsx` 24 tests, `__tests__/complaints-followup.test.tsx` 22 tests). Shapes were copied by hand from the backend source (no OpenAPI file exists yet).

### Done (with passing test)

| Feature | Screen | Endpoints used | Test evidence |
|---|---|---|---|
| Purchase order list with status filter, approvals tab, supplier list, goods-receipt list | `/purchase` | GET `/procurement/purchase-orders`, `/procurement/purchase-orders/approvals`, `/procurement/suppliers`, `/procurement/goods-receipts` | list, loading, empty, offline, error, 403 denied, no permission, view-only hides buttons |
| Purchase order detail, submit, approve, reject, cancel | `/purchase/[id]` | GET `/procurement/purchase-orders/:id`; POST `.../submit`, `.../approve`, `.../reject`, `.../cancel` (If-Match = version read) | approve sends version and one key, lost answer reuses the key, changed reason gets a new key, reason of 5 letters, own order has no approve button, hidden without permission |
| New purchase order (supplier, branch, warehouse, lines by search or barcode scan) | `/purchase/order-new` | POST `/procurement/purchase-orders`; GET `/branches`, `/warehouses`, `/products`, `/products/by-barcode/:code` | empty form refused, decimal checks (qty 6 places, rate 4, discount 0..100), scan adds line, same body same key after lost answer |
| Goods receipt against an order, barcode scan counts one unit, reject reason, batch and expiry | `/purchase/receive/[id]` | POST `/procurement/goods-receipts`, POST `.../:id/receive` | scan counts as decimal, product not on order reported, nothing entered refused, receipt saved then post retried with the same key without creating a second receipt, over-receipt answer shown |
| Complaints list, new complaint, status change with resolution text, comment | `/complaints`, `/complaints/new`, `/complaints/[id]` | GET `/complaints`, `/complaints/:id`; POST `/complaints`, `/complaints/:id/transition` (If-Match), `/complaints/:id/comments`; GET `/customers` | list states, resolve needs text, version sent, retry same key, changed body new key, controls hidden without `customer.complaint` / `customer.complaint.resolve` |
| Collection follow-up: record task outcome, promise to pay (create, cancel, list), receipt list | `/collections/follow-up` | POST `/credit/tasks/:id/outcome`, `/customers/:id/promises`, `/credit/promises/:id/cancel`; GET `/credit/promises`, `/receipts` | promise needs amount (2 places) and a date after today, dispute needs a note, same key on retry, tabs follow permissions |

Texts: `i18n-parts/step3.json` (en, hi, mr; namespaces purchase, complaints, followup, nav). Not yet merged into `src/i18n/locales/*.json`; a test checks the three languages have the same keys. Hindi and Marathi wording has not been reviewed by a native speaker.

### Not built
- Supplier create or edit, supplier bank accounts, ledger, block or activate.
- Purchase order edit of a draft (PATCH), revise, send to supplier, close.
- Goods receipt: discard of a saved draft, approve over-receipt, reverse, receipt without an order, free quantity, per-line damaged quantity.
- Purchase bills, three-way match, supplier returns and claims, payments, payables ageing, purchase register, requisitions, RFQs, schemes, landed cost.
- Complaints: photos, assign or claim, rating, reopen window message, trends, SLA policy.
- Customers screens beyond the existing list and detail, villages and territories, customer tools, engagement (admin screens, skipped).
- Collections: reassigning tasks, reminders, cheques, write-offs, settlements.
- Offline queue: all of these are online only; nothing is saved on the phone.
- Links from the home quick links and menu: the shared `QuickLinks.tsx` and `_layout.tsx` were not edited, so the new routes are reachable only by path until the owner adds them.

### Limits
- Order totals and GST on the new-order form are an estimate for the screen only (quantity x rate less discount); the server computes the real totals.
- If a receipt is saved but posting fails, the saved receipt id is kept only while the screen is open. Leaving the screen leaves a draft receipt that has to be posted or discarded from the web app.
- Jest needs `--testPathIgnorePatterns /node_modules/` when run from inside a `.claude` worktree, because the project config ignores paths containing `/.claude/`.

## Customers: more sections on Customer 360 (branch `customers-gaps`)

Mocked API, not run against the real backend or a phone. Evidence: `__tests__/customers-more.test.tsx` (12 tests).

DONE (read only; each section closed until opened, then one query; states: loading, empty, error with retry, denied):
- Farms and crops: farms with plots, area and soil as strings (`GET /customers/:id/farms`).
- KYC documents: type, masked number, expired mark (`GET /customers/:id/documents`, needs `customer.kyc.view`; the server writes an access log on each list, so it loads only when opened). The document file is never opened on the phone.
- Loyalty: tier, points, spend and the spend still needed for the next tier as a decimal (`GET /customers/:id/loyalty`).
- Household: members, who decides, who pays (`GET /customers/:id/household`).
- Consent: current consent per purpose and channel (`GET /customers/:id/consents`).
- Activity and advice: visits and calls with crop issue, advice, follow up date (`GET /customers/:id/interactions`).
- Texts in English, Hindi, Marathi (`customers.more.*`); Hindi and Marathi not reviewed by a native speaker.

NOT built here: adding or editing a farm, plot, crop plan or KYC document (no upload from the phone), changing consent, loyalty point adjustments, household edits, recording a new interaction, photos on interactions, service cases, purchase plans, crop plans, guarantors, hold history, customer statement, credit limit change and credit hold or release, creating or editing a customer (only quick-add exists), merge, anonymise. Interactions show the first answer the server sends (no paging).

## Inventory: stock reports (branch `inventory-gaps`)

Mocked API, not run against the real backend or a phone. Evidence: `__tests__/stock-reports.test.tsx` (12 tests). Screen `/stock-reports` (`app/stock-reports.tsx`, `src/features/inventory/`), linked from the Home quick links.

DONE (read only; loading, empty, offline, error with retry, denied; English, Hindi, Marathi):
- Expiry: batches with stock that are already expired, or expire within 30 / 60 / 90 days (`GET /inventory/batches` with `withStockOnly`, `expired` or `expiringWithinDays`), with days left and value at risk. Cost fields the server hides (null) are not shown.
- Stock ledger: the latest 50 movements with movement name, quantity, balance after, batch, reason (`GET /inventory/ledger`).
- Reorder rules: reorder level, minimum, maximum and order quantity per product and branch (`GET /inventory/reorder-rules`); the product default is labelled "All branches".
- Valuation: total stock value and quantity, per product and branch, with the server's warning (`GET /inventory/valuation`, needs `inventory.value.view`; the server values at weighted average even when the franchise method is FIFO and says so).

NOT built: filters (product, warehouse, branch, date range, movement type) and paging beyond the first 50 rows; reorder suggestions; creating or editing reorder rules; opening stock; stock counts and cycle plans; investigations; reservations; serial numbers; batch genealogy and trace; damage report; reconciliation and integrity reports; FIFO valuation; expiry extension request and approval; labels; import and export. Hindi and Marathi texts need a native speaker review.

## Purchase: bills and payables view (branch `purchase-gaps`)

Mocked API, not run against the real backend or a phone. Evidence: `__tests__/purchase-money.test.tsx` (11 tests). Screen `/purchase-money` (`app/purchase-money.tsx`, `src/features/purchase/`), linked from the Home quick links. `src/ui/ReadBox.tsx` is a small shared read-only query box; the stock reports screen now uses it too (its 12 tests still pass).

DONE (read only; loading, empty, offline, error, denied; English, Hindi, Marathi):
- Purchase bills: unpaid (default) or all, with supplier, number, date, due date, match status, total, paid, outstanding (`GET /procurement/purchase-bills`, `open=true`, last 50).
- Supplier payments: mode, reference, amount, TDS withheld, cash paid, advance not yet allocated (`GET /procurement/supplier-payments`, last 50).
- Returns to suppliers: number, bill, reason, total (`GET /procurement/purchase-returns`, last 50).
- Payables ageing: total payable and the five buckets (not due, 1-30, 31-60, 61-90, 90+), per supplier, with advance not yet allocated (`GET /procurement/reports/payables-aging`, needs `purchase.supplier.ledger.view`).

NOT built: creating or posting a bill, three-way match actions and override, paying a supplier, supplier returns and claims, supplier create and edit, supplier ledger, bank accounts and contacts, requisitions, RFQs and comparison, schemes and free quantity, landed cost, purchase register, GRNI report, pending orders report, purchase order edit / revise / send / close, goods receipt discard / approve over-receipt / reverse. Bills, payments and returns show the first 50 only (the server gives no total, so the screen only says there may be more); no search or date filter. Hindi and Marathi texts need a native speaker review.

## Accounts: financial statements view (branch `accounts-gaps`)

Mocked API, not run against the real backend or a phone. Evidence: `__tests__/statements.test.tsx` (9 tests). Screen `/statements` (`app/statements.tsx`, `src/features/accounts/`), linked from the Home quick links. All need `reports.financial`.

DONE (read only; loading, empty, offline, error, denied; English, Hindi, Marathi):
- Profit and loss for the last 7 / 30 / 90 days: net sales, cost of sales, gross profit, operating expenses, other income, net profit, and each section's accounts (`GET /reports/profit-loss`).
- Balance sheet as of today: assets, liabilities, equity, totals, profit this year; a warning when the server says it does not balance (`GET /reports/balance-sheet`).
- Cash book and bank book for the period: opening, receipts, payments, closing per ledger, with a note when the balance went below zero (`GET /reports/cash-book`, `/reports/bank-book`).

NOT built: comparison with the previous period; custom dates, branch and cost-centre filters; branch-wise profit; the day-by-day lines of the cash and bank book; general ledger of one account; vouchers, journals, expenses, petty cash, bank reconciliation, budgets, opening balances, periods, year-end; exports (CSV, Excel, PDF); any posting. Hindi and Marathi texts need a native speaker review.

## Parity with the web app (branch `parity-forms`, one item per commit)

### Customer create and edit
Mocked API, not run against the real backend or a phone. Evidence: `__tests__/customer-form.test.tsx` (14 tests). Screen `/customers/form` (`app/customers/form.tsx`, `src/features/customers/CustomerFormScreen.tsx`, `form-logic.ts`, `form-api.ts`); a "New customer" button on the customer list (needs `customer.create`) and an "Edit customer" button on Customer 360 (needs `customer.update`).

DONE: create (`POST /customers`) and edit (`PATCH /customers/:id`, version sent as If-Match, only changed fields sent, a cleared optional field sent as null). Checks copy the server: name 2 to 120, mobile 10 digits starting 6 to 9, alternate mobile, state code 2 digits, PIN 6 digits, GSTIN pattern and its first two digits equal to the state code, 80 letters for village, taluka and district. One Idempotency-Key per action, kept on a retry after a lost answer, renewed when the body changes. A same name in the same village (DUPLICATE_WARNING) asks and then sends `confirmDuplicate`; a same mobile (DUPLICATE_MOBILE) is shown in words. Category chosen from active categories. English, Hindi, Marathi.

Limits: the village is typed text; picking from the village and territory master (`villageId`) is not built. The GSTIN checksum is checked only by the server. Recording consent while creating, credit term, and the activate / deactivate action are not built here. Hindi and Marathi texts need a native speaker review.

### Credit limit and hold (branch `parity-all`)
Mocked API, not run against the real backend or a phone. Evidence: `__tests__/credit-panel.test.tsx` (11 tests). `src/features/customers/CreditPanel.tsx` and `credit-api.ts`, shown on Customer 360 for `customer.ledger.view`.

DONE: credit review (`GET /customers/:id/credit`: account, last 5 limit changes, last 5 hold changes); change limit (`PUT /customers/:id/credit-limit`, needs `credit.limit.manage`, decimal strings up to 4 places, optional season limit and reason, account version as If-Match); put on hold and release (`POST .../credit-hold` and `.../credit-release`, need `credit.hold`, reason of 3 to 500 letters). One Idempotency-Key per action, kept on a retry. A limit above the approver's own limit (APPROVAL_REQUIRED) and a stale version (STALE_VERSION) are shown in words. English, Hindi, Marathi.

Limits: credit term choice, guarantors and promises to pay (also in the same server answer) are not shown or edited. The override right for releasing an automatic hold is decided by the server only. Hindi and Marathi texts need a native speaker review.

### Farm and plot add and archive (branch `parity-all`)
Mocked API, not run against the real backend or a phone. Evidence: `__tests__/farm-editor.test.tsx` (9 tests). `src/features/customers/FarmEditor.tsx` and `farm-api.ts` on Customer 360, shown only with `customer.farm`.

DONE: add farm (`POST /customers/:id/farms`: name, ownership, optional area with unit), add plot (`POST /customers/:id/plots`: farm, name, area and unit, optional soil and irrigation), archive farm (`PATCH .../farms/:farmId` with status ARCHIVED, farm version as If-Match). Area is a decimal string, more than 0, up to 4 places. One Idempotency-Key per action, kept on a retry. English, Hindi, Marathi.

Limits: editing an existing farm or plot (rename, change area), survey number, location (geo) and geo consent, and plot archiving are not built. Crop plans are not built yet. Hindi and Marathi texts need a native speaker review.

### Record consent and log a call or visit (branch `parity-all`)
Mocked API, not run against the real backend or a phone. Evidence: `__tests__/crm-actions.test.tsx` (7 tests). `src/features/customers/CrmActions.tsx` and `crm-api.ts` on Customer 360; the consent button needs `customer.consent`, the visit button `customer.interaction`.

DONE: record one consent answer (`PUT /customers/:id/consents`, purpose from `GET /crm/consent/purposes` with inactive ones hidden, channel, agreed or refused, source STAFF); log a call, field visit or shop visit (`POST /customers/:id/interactions`: type, notes, optional crop problem, advice and follow-up date). One Idempotency-Key per action, kept on a retry. English, Hindi, Marathi.

Limits: the follow-up date is typed as YYYY-MM-DD (no date picker yet). Visit location, location consent and photos are not built. Evidence text for a consent and recording several answers at once are not built. Hindi and Marathi texts need a native speaker review.

### Loyalty points adjust (branch `parity-all`)
Mocked API, not run against the real backend or a phone. Evidence: `__tests__/loyalty-adjust.test.tsx` (4 tests). `src/features/customers/LoyaltyAdjust.tsx` and `loyalty-api.ts` on Customer 360, shown only with `crm.loyalty.manage`.

DONE: add or take away points (`POST /customers/:id/loyalty/points`): a whole number, not zero, from -100000 to 100000, with a reason of 3 to 200 letters. One Idempotency-Key per action, kept on a retry. A result below zero (INSUFFICIENT_POINTS) is shown in words. English, Hindi, Marathi.

Limits: the points ledger list (`GET .../loyalty/ledger`), tier management and recompute are not built. Hindi and Marathi texts need a native speaker review.

### Supplier create and edit (branch `parity-all`)
Mocked API, not run against the real backend or a phone. Evidence: `__tests__/supplier-form.test.tsx` (10 tests). Screen `/purchase/supplier-form` (`src/features/purchase/SupplierFormScreen.tsx`, `supplier-logic.ts`); a "New supplier" button and an edit button per supplier on the Purchase suppliers tab, shown only with `purchase.supplier.manage`.

DONE: create (`POST /procurement/suppliers`) and edit (`PATCH /procurement/suppliers/:id`, version as If-Match, only changed fields, a cleared optional field as null, a changed GSTIN sent together with the state as the server asks). Checks copy the server shapes: name 2 to 120, state code 2 digits, GSTIN pattern and first two digits equal to the state, PAN pattern, credit days and lead time whole 0 to 365, credit limit decimal up to 4 places. One Idempotency-Key per action, kept on a retry. Same GSTIN or name (DUPLICATE_WARNING) asks, then sends `confirmDuplicate`. English, Hindi, Marathi.

Limits: opening balance (needs a branch), brands, contacts, bank accounts (add, verify, retire) and active / inactive status are not built. The GSTIN check digit and whether the state code is a real GST state are checked only by the server. Hindi and Marathi texts need a native speaker review.


# Tracker: Home menu as module cards and sign-in for the test server

| Item | Status | Evidence / limit |
| --- | --- | --- |
| Home shows one card per module (Operations, Customers, Accounts, Reports, Staff, Administration, Setup, My account), like the web top menu; a module opens its screens as cards; a module with one screen opens it directly (`src/features/home/modules.ts`, `ModuleGrid.tsx`, `ModuleScreen.tsx`, `app/module/[id].tsx`) | DONE (component logic) | `__tests__/home-modules.test.tsx`, 10 tests: all 30 screens listed once, each route file exists, every feature card opens its own route, English, Hindi and Marathi texts exist, Hindi renders, Back works, unknown module. Not looked at on a phone by the developer. Limits: cards are NOT hidden by permission (the server still refuses; a denied screen shows its own message); icons are emoji; the web screens "Security centre", "Villages and territories", "Customer tools", "Engagement", "Import history", "Configuration" and "Inventory/Sales" hubs have no app screen yet. Hindi and Marathi texts need a native speaker review. |
| Sign-in with username and password for TEST servers only (`EXPO_PUBLIC_PASSWORD_LOGIN=true`, never in production) | DONE (mocked client) | `__tests__/password-login.test.ts`, `__tests__/config.test.ts`. Used because the Keycloak client `agro360-mobile` does not exist on the cloud server. Password is never stored or logged. Retries once without a stray space; server error, no network and wrong password have separate messages. To be removed when `agro360-mobile` exists. |
| The app no longer sends `X-Device-Id` | DONE | `__tests__/client.test.ts`. The backend treats that header as a registered device and answers 403 DEVICE_INVALID for any other id. Device registration is NOT built in the app. |
| On/off switch for today's numbers on Home (tiles, sales trend); module cards and profile always show | DONE (component logic) | `__tests__/home-switch.test.tsx`, 3 tests: on by default, off hides numbers and is saved, saved off starts hidden and on shows again. The choice is kept in secure storage (a non-secret flag). Not looked at on a phone by the developer. |

## Admin gaps: security, devices, imports, configuration, settings edit

All lines below: mocked API, not run against the real backend, not run on a phone or emulator. Evidence is Jest only: `__tests__/adm-security.test.tsx`, `__tests__/adm-devices-import.test.tsx`, `__tests__/adm-config-settings.test.tsx`, `__tests__/adm-logic.test.ts` (69 tests). Shapes were copied by hand from the backend source. Hindi and Marathi texts need a native speaker review. Every screen handles loading, empty, error (with the reference), offline (recognised only after a failed call, no NetInfo) and permission denied. Every write sends one `Idempotency-Key` that is reused on retry and renewed when the body changes; edits send `If-Match`. No tenant id is sent.

### Done (with passing test)

| Feature | Screen | Endpoints used | Test evidence |
|---|---|---|---|
| Security centre: password and 2FA policy (view and save, lower limits checked, roles that need 2FA) | `/security` (`identity.security.manage`) | GET and PUT `/settings/security` (If-Match = version, 0 on first save) | `adm-security.test.tsx`: shows values, save sends version, numbers and sorted roles, lost answer reuses the key, changed body gets a new key, value under the system minimum blocks save |
| Security centre: incidents (filter by status, open, view, move to next status, add note) and recent sign-in events | `/security` | GET `/security/incidents`, `/security/incidents/:id`, `/security/events`; POST `/security/incidents`, `:transition` (If-Match), `/notes` | open needs a 5+ character title and sends severity, transition sends the version, note added, closed incident has no steps or note box, status filter sent to the server, a failing part shows its reference while the rest loads, empty, offline, denied |
| Devices: list own devices, register this phone, revoke with a reason | `/devices` (`identity.session.view`) | GET `/devices`; POST `/devices`; POST `/devices/:id:revoke` | `adm-devices-import.test.tsx`: list, loading, empty, offline, error with reference, denied, register sends name and platform with a key, the returned device key goes to secure storage (`agro360.registeredDevice`) and is never shown, lost answer reuses the key, revoke needs 5+ characters |
| Import history: product imports with outcome, load more, error report handed to the share sheet | `/import-history` (`product.import`) | GET `/products/import-jobs` (cursor), GET `/products/import/:id/report` (text) | list with outcome, checked-only job, load more passes the cursor, report is fetched and shared, failed download shows the error and shares nothing, loading, empty, offline, 403, denied |
| Forms and menu configuration: per screen show or hide, required, order, name per language (English, Hindi, Marathi; labels of other languages the server holds are kept); menu rename and reorder | `/configuration` (read: `identity.session.view`, save: `org.settings.manage`) | GET `/config/fields`, `/config/fields/:screen`, `/config/menu`; PUT `/config/fields/:screen`, `/config/menu` | `adm-config-settings.test.tsx`: locked field has no toggles, save payload, hiding drops required, bad order blocks save, lost answer reuses key, view only without the manage permission, menu save, loading, error, offline, denied |
| Edit company profile (only changed fields sent, emptied optional fields sent as null, light GSTIN, PAN, IFSC and email checks) | `/settings-edit` (`org.company.manage`) | GET and PUT `/settings/company` (If-Match = version) | patch and version, bad values block save, stale-version error shows the reference and the retry reuses the key |
| Edit payment modes: turn on or off a mode that already has a ledger account; UPI address | `/settings-edit` (`org.payment_mode.manage`) | GET and PUT `/settings/payment-modes` (If-Match = mode version) | turn off sends code, flag and version; mode without a ledger shows a message instead of a button; UPI address checked and saved |
| Edit business rules (yes or no, whole numbers, choices, text) and schedule a costing method change | `/settings-edit` (`org.settings.manage`) | GET and PUT `/settings/general` | only changed values sent, whole numbers sent as numbers, non-number blocks save, costing needs a valid date, view only with `org.config.view` alone, a failing part shows its reference |
| Unlock a user, reset a user's 2FA, see and end another user's sign-ins (reason of 10 to 500 characters is recorded by the server) | `/user-security` (`identity.user.manage`) | GET `/users`; GET and DELETE `/users/:id/sessions`; POST `/users/:id:unlock`, `/users/:id:reset-2fa` | `adm-security.test.tsx`: reason length, unlock body and key, reset-2fa refused for a stale sign-in shows the message and the retry reuses the key, end one sign-in, user not yet signed in shows the error with its reference, empty, denied |

### NOT built (and why)

- Device key use: the app registers a device and keeps its key in secure storage, but the global API client still sends only the random per-install `X-Device-Id` and no `X-Device-Key`. The backend answers 403 for an unregistered `X-Device-Id`. To make the app device-bound, the client would need to send the registered id (`agro360.registeredDevice`) as `X-Device-Id` and the key as `X-Device-Key` on every call, only after a successful registration, and the sign-in flow must handle `DEVICE_REVOKED` and `DEVICE_INVALID`. This is a decision for the owner and the client owner, so it is not done here.
- Device permission limits (`PUT /devices/:id/permissions`, needs `identity.user.manage`) and other users' devices (`GET /devices?userId=`).
- 2FA reset needs a fresh sign-in (`FRESH_AUTH_REQUIRED`, HTTP 403). The app has no step-up sign-in screen, so the person sees the message and must sign out and in again before retrying.
- Security centre: assigning an incident to a person (`:assign`), adding a security event by hand (`POST /security/events`).
- Configuration: the server keeps the field and menu setup, but no screen of this app reads it, so the app's own forms and menu do not change. Only the English, Hindi and Marathi labels are editable (labels in other languages already stored are kept).
- Settings: branches, warehouses and bins, licences, financial years and months, tax rates and HSN mapping, tax settings, number series, print templates and previews, logo upload; choosing the ledger account of a payment mode (a mode without a ledger cannot be turned on from the phone).
- Import history: starting an import (file upload), validating and committing it. Only the history and the error report (shared as text, nothing saved on the phone).
- Users, roles, documents, audit, account (compared with the web pages): add user, edit user (name, mobile, roles, branches), role create, clone, permission matrix, limits and delete, document upload, replace, download and version list, and the document dashboard are NOT built. The existing screens (`/users`, `/roles`, `/documents`, `/audit`, `/account`) cover the read side and the actions listed in the Step 5 section; "My account" already lists and revokes own devices, and `/devices` adds registering.

## Compliance parity (GST returns, tax records, agri registers, licences, recalls and safety)

All lines: mocked API, not run against the real backend. Response field names were copied from the web pages, not from a live server. Evidence: `__tests__/cmp-screens.test.tsx` (23 tests passing). The app shows what the server computes; it computes no tax.

DONE:
- GSTR-1 (`/gstr1`, `compliance.gst.view`): summary, register checks, warnings, sections B2B, B2C large, B2C small, credit notes, exempt, HSN, documents, amendments (`GET /gst/gstr1`); freeze a GSTR-1 or GSTR-3B snapshot after a confirm, with warnings acknowledged (`POST /gst/gstr1/snapshot`, `/gst/gstr3b/snapshot`, needs `compliance.gst.snapshot`, one Idempotency-Key reused on retry). Test: cmp-screens.
- Tax records (`/tax-records`): reverse-charge entries with reverse after confirm (`POST /rcm/entries/:id/reverse`), blocked credit list with remove (`POST /gst/itc-blocks/:id/remove`), TDS/TCS report for the month (`GET /reports/tds`), TDS/TCS sections (`GET /tax/tds-config`), frozen returns list (`GET /gst/snapshots`). Test: cmp-screens.
- Agri registers (`/agri-registers`): pesticide, fertiliser and seed registers by month, seed lots (`GET /compliance/*-register`, `/compliance/seed-lots`). Test: cmp-screens.
- Licences (`/licences`): product registrations with suspend (reason, If-Match) and restore (If-Match), dealer authorisations with revoke, document vault list, open expiry alerts with acknowledge, renewal tasks with mark done, restricted ingredients with withdraw (reason). Test: cmp-screens.
- Recalls and safety (`/recalls-safety`): recalls, quarantine, cases, incidents, samples, authenticity checks, sale-check decisions (`GET /compliance/evaluations`), rules (view). Test: cmp-screens.
- Each screen has loading, empty, error with correlation id, offline and permission-denied states in English, Hindi and Marathi; tabs and buttons are hidden without the permission (the server still decides).

NOT built (view only or absent):
- GSTR-1 JSON/CSV download and GSTR-3B CSV export: needs saving a file on the phone; not built.
- GSTR-2B import and reconciliation, ITC decision per bill, add ITC block, RCM rules and posting RCM from a bill: forms and file import not built.
- TDS/TCS run, add section, switch on or off, compliance settings (PUT with If-Match): not built; tax policy for the owner and tax adviser.
- Creating records (registration, authorisation, document, restricted ingredient, seed lot, renewal task, recall, case, incident, sample, quarantine, authenticity check) and later steps (renew, recall scope, notify, send notices, return, close, triage, decide, custody, result, release, dispose): not built; list and view only for now.
- Rule authoring and approval, report templates and generated runs, evidence packs and audit pack download, batch trace, document access log, override report: not built.
- E-invoice and e-way bill: the backend has no endpoint in these controllers (GSP provider parts are blocked), so nothing is built. Fertiliser subsidy and POS machine reports: no endpoint found in these controllers.
- Row actions send an empty body or `{reason}`; the withdraw, revoke and suspend body fields were taken from the web page, not checked against the server validators.

## Customers: villages, customer tools, engagement, complaint trends (branch `agent-a437b7b2a7c39b418`)

All lines below: mocked API client, NOT run against the real backend, NOT run on a phone or emulator. Evidence is Jest only: `__tests__/cus-logic.test.ts`, `__tests__/cus-villages.test.tsx`, `__tests__/cus-tools.test.tsx`, `__tests__/cus-engagement.test.tsx`. Shapes and checks were copied by hand from the backend source (`agri.controller.ts`, `crm.controller.ts`, `crm-admin.controller.ts`, `domain/agri.ts`, `domain/privacy.ts`, `domain/crm.ts`); there is no OpenAPI file yet. Every screen has loading, empty, error (with the reference code), offline and permission-denied states in English, Hindi and Marathi (`i18n-parts/cus.json`, namespace `cus`; Hindi and Marathi not reviewed by a native speaker). Every write sends an Idempotency-Key made once per action and kept for a retry after a lost answer; edits send the version as If-Match.

| Feature | Route | Calls | Status and test |
| --- | --- | --- | --- |
| Villages: list with search, add, edit (only changed fields, cleared PIN sent as null), deactivate and activate (asks first), paste-CSV import with rejected rows shown | `/crm/villages` | GET/POST `/villages`, PATCH `/villages/:id`, POST `/villages/import` | DONE (mocked), `cus-villages.test.tsx`, `cus-logic.test.ts`. Add and edit need `territory.manage`. |
| Territories: list with officers, create, edit (name, status, villages), assign field officers | `/crm/villages` (tab) | GET/POST `/territories`, GET/PATCH `/territories/:id`, PUT `/territories/:id/assignees`, GET `/users`, `/roles` | DONE (mocked), `cus-villages.test.tsx`. Officers are offered only if the Field Officer role is found, as on the web; listing users and roles needs the identity permissions, otherwise the screen says nobody can be assigned. |
| Crop master: list, add with seasons, mark reviewed | `/crm/villages` (tab) | GET/POST `/crops`, POST `/crops/:id:review` | DONE (mocked), `cus-villages.test.tsx`. Add needs `customer.crop`, review needs `agri.reference.manage`. Crop stages and varieties are NOT entered. |
| Duplicates and merge (choose the record to keep, reason), merge history and undo (asks first) | `/crm/tools` | GET `/customers/duplicates`, `/customers/merges`, POST `/customers/merge`, `/customers/merges/:id:undo` | DONE (mocked), `cus-tools.test.tsx`. A group of three or more merges one other record per action. |
| Segments: list, create with one rule, count customers (small counts shown as "too few") | `/crm/tools` (tab) | GET/POST `/customer-segments`, GET `/customer-segments/:id/preview` | DONE (mocked), `cus-tools.test.tsx`, `cus-logic.test.ts`. Only fields typed by hand are offered (crop, season, land, village, language, days since last purchase, purchase value, outstanding, credit hold); rules by territory, category or product need an id picker and are NOT built; one rule per segment. The web form offers field names the server does not accept; the app uses the server's list. Amounts in rules go as JSON numbers because the server requires numbers there. Segment members list and campaign sending are NOT built. |
| Retention cohorts (6 months, small cohorts hidden) | `/crm/tools` (tab) | GET `/customer-segments/cohorts` | DONE (mocked), `cus-tools.test.tsx`. |
| Customer groups: list, create with a leader, add and remove members | `/crm/tools` (tab) | GET/POST `/customer-groups`, GET `/customer-groups/:id`, POST `/customer-groups/:id/members` | DONE (mocked), `cus-tools.test.tsx`. Group shares, allocations, exposure, dissolve and edit are NOT built. |
| Customer import: branch, opening-dues date, pasted CSV, preview with errors, confirm, earlier imports | `/crm/tools` (tab) | GET `/branches`, `/customers/import/template`, `/customers/import-jobs`, POST `/customers/import`, `/customers/import/:id/commit` | DONE (mocked), `cus-tools.test.tsx`. The CSV is pasted as text; there is no file picker (no document-picker package in the app). The commit mode is row-wise as on the web; the full error report download is NOT built. |
| Loyalty tiers: list, add tier (amounts as decimal strings), recalculate all tiers | `/crm/engagement` | GET/POST `/crm/loyalty/tiers`, POST `/crm/loyalty/recompute` | DONE (mocked), `cus-engagement.test.tsx`. Needs `crm.loyalty.manage` to write. Editing a tier is NOT built. |
| Consent: purposes, new purpose, new wording (English, Hindi, Marathi), coverage | `/crm/engagement` (tab) | GET/POST `/crm/consent/purposes`, POST `/crm/consent/purposes/:code/wording`, GET `/crm/consent/coverage` | DONE (mocked), `cus-engagement.test.tsx`. Needs `privacy.consent.manage` to write. Switching a purpose on or off is NOT built. |
| Farming calendar: events from today, add event | `/crm/engagement` (tab) | GET/POST `/crm/events` | DONE (mocked), `cus-engagement.test.tsx`. Editing or cancelling an event is NOT built. |
| Greetings: rules, add rule, run now, recent messages | `/crm/engagement` (tab) | GET/POST `/crm/greetings`, GET `/crm/messages`, POST `/crm/comms/process` | DONE (mocked), `cus-engagement.test.tsx`. Messages stay queued until a provider is connected on the backend; the screen says so. Editing a rule is NOT built. |
| Complaint trends and late-complaint check | `/complaints/insights` | GET `/crm/complaints/trends`, POST `/crm/complaints/sla-sweep` | DONE (mocked), `cus-engagement.test.tsx`. Needs `customer.complaint.resolve`. |

NOT built from the web customer and CRM pages (customer 360 actions): adding or editing a farm, plot, crop plan, purchase plan, KYC document or guarantor, changing consent or contacts for one customer, loyalty point adjustment, household create, recording an interaction, service cases, credit limit change, credit hold and release, sending a statement, customer status change, anonymise (needs fresh sign-in and the owner's policy), complaint assign, claim, photos and rating. Targets: not started in this branch; a later branch can reuse `crm-kit.tsx` (`FormCard`, `DoButton`, `Panel`).

# Tracker part: sales and collections gaps (branch of the `sal` agent)

Last run: `npx jest __tests__/sal` 2 suites, 46 tests passed (mocked API client). Together with the older `pos`, `collections` and `complaints-followup` suites: 8 suites, 146 tests passed. `tsc --noEmit` and eslint clean. Nothing here was run against the real backend or on a phone. Shapes are written by hand from the backend source. Texts: `i18n-parts/sal.json` (en, hi, mr; namespaces `cheques`, `receipts`, `credit`, `desk`, `nav`, `featureDesc`, plus new keys inside the existing `pos` namespace: merge deeply). Hindi and Marathi wording needs a native speaker review.

| Feature | Status | Test file and notes |
|---|---|---|
| Cheque register (`/cheques`, `GET /cheques?status`, `POST /cheques/:id/deposit`, `/clear`, `/bounce`; view needs `customer.ledger.view`, actions need `receipt.cheque`) | DONE (mocked client) | `__tests__/sal-collections.test.tsx`: status filter, empty, offline, 403, error with reference, no permission makes no call, deposit with a date and ONE key reused after a lost answer, clear only for a deposited cheque, bounce needs a reason (3 to 500) and sends the bank charge as a 2 place string, buttons hidden without `receipt.cheque`, Hindi and Marathi. Limits: first 100 cheques; no search by customer; the cheque history events (`GET /cheques/:id`) are not shown. |
| Receipt list, detail, apply to oldest dues, take back allocation, share (`/receipts`, `GET /receipts`, `GET /receipts/:id`, `POST /receipts/:id/allocate`, `/unallocate`) | DONE (mocked client) | Same test file: advance on account shown, allocations listed, allocate sends an empty body with one key, take back asks first, share opens the phone share sheet, hidden without `receipt.allocate`, error with reference, empty. Limits: allocation to chosen bills by hand is NOT built, because the backend has no endpoint that lists a customer's open items to pick from (the server accepts `allocations` but the app cannot get the receivable ids); only "oldest dues first" is offered. Receipt share sends plain text built on the phone (number, date, mode, amount); there is no server receipt print or PDF endpoint, so receipt print/PDF is NOT built. Last 50 receipts only. |
| Customer credit: limit, outstanding, available, hold and release, set limit (`/customer-credit`, `GET /customers/:id/credit`, `PUT /customers/:id/credit-limit` with If-Match, `POST /customers/:id/credit-hold`, `/credit-release`) | DONE (mocked client) | Same test file: figures from strings, limit checked as a decimal (0 or more, 4 places), version sent as If-Match, one key, hold needs a reason of 3 letters, controls hidden without `credit.limit.manage` / `credit.hold`, denied without `customer.ledger.view`. Limits: limit history, hold history, guarantors list (only a count), season limit and credit terms are NOT shown or edited; guarantor add and remove NOT built. |
| Collection desk: team tasks, make today's list, assign, efficiency (`/collections/desk`, `GET /credit/tasks`, `POST /credit/tasks/generate`, `POST /credit/tasks/:id/assign`, `GET /credit/tasks/efficiency`; needs `credit.followup.assign`) | DONE (mocked client) | Same test file. Assign list of officers comes from `GET /users`, which needs a user-management right; when that is refused the screen says so and "Branch manager list" still works. Officers are shown by name; the assigned person on a task is shown as the last 6 characters of the id (the task row carries no name). |
| Write-offs: list with totals, propose, approve, reject, record recovery (`GET/POST /credit/write-offs`, `/approve`, `/reject`, `/recover`) | DONE (mocked client) | Same test file: propose checked (customer, amount decimal, reason, evidence 10+ letters) before sending, note on approve, recovery with enabled payment modes, hidden without `credit.writeoff.approve` / `credit.writeoff`, needs `reports.receivables` to view. Limits: which bills a write-off covers cannot be chosen (the server then picks); the CSV export is NOT built. |
| Settlement discounts: list, propose, approve, reject (`GET/POST /credit/settlements`, `/approve`, `/reject`) | DONE (mocked client) | Same test file. Limit: cannot choose which bills (same reason). |
| POS crop-protection capture (crop, target pest, dose per line; `src/features/pos/LineExtras.tsx`, `cart.ts`) | DONE (mocked client) | `__tests__/sal-pos.test.tsx`: the three fields go on the line sent to preview and invoice; a half-filled capture blocks pricing with a message. Which products require it is decided by the server. |
| POS batch pick and FEFO override (`GET /inventory/batches?product&warehouse&withStockOnly`; needs `inventory.view`) | DONE (mocked client) | Same test file: batches listed oldest expiry first and marked, the first needs no reason, a later one asks for a reason (3+ letters) and sends `batchId` and `fefoOverrideReason`, "let the system pick" clears it, button hidden without `inventory.view`. The server decides if the override right exists. |
| POS wholesale (dealer) sale | DONE (mocked client) | Same test file: toggle shows only with a customer chosen and `sales.wholesale`; sends `wholesale: true`; the server checks the GSTIN rule (`B2B_GSTIN_REQUIRED`) and the answer is shown. |
| Held bills keep crop, batch and wholesale when resumed | DONE (mocked client) | Code path in `PosScreen.tsx`; covered by the existing resume test only for lines, customer and discount, NOT specifically for the new fields. |
| Hold and resume, returns and cancel, invoice print/PDF/share, quick-add customer, shifts | Already DONE before this step | See the POS rows of `docs/TRACKER.md`. |
| Record a task outcome, promises to pay, receipt list | Already DONE in step 3 | `__tests__/complaints-followup.test.tsx`. |
| Quotations, sales orders, price override approvals, credit-note PDF | NOT built | The web `sales.js` page has no quotation, sales order or approval tab. Price override is a right on the invoice itself (the server decides). Credit note PDF (`GET /sales/returns/:id/pdf`) is not built. |
| Collections web tabs: interest runs, reminder rules and log, credit settings, ageing with filters, guarantors | NOT built | Interest runs, reminder rules and credit settings are owner policy screens (rates, rules); ageing exists in the older Collections screen without the as-on date or filters. |
| Offline | Online only | All new screens work online; "offline" is recognised after a failed call. No queue. |

## Stock, catalogue and purchase gaps (branch `stk`)

All lines below: mocked API client, not run against the real backend, not run on a phone or emulator. Evidence is Jest only: `__tests__/stk-inventory.test.tsx` (21 tests), `__tests__/stk-catalogue.test.tsx` (16 tests), `__tests__/stk-purchase.test.tsx` (19 tests); 56 passing. Shapes were copied by hand from the web pages and `apps/api/src/{inventory,catalogue,procurement}.controller.ts`. Every write sends one Idempotency-Key per action (reused when the same request is retried), edits send If-Match from the version read, no tenant id is sent, money and quantities stay text. Each screen has loading, empty, error (with reference), offline and permission-denied states. Texts: `i18n-parts/stk.json` (en, hi, mr), not yet merged into `src/i18n/locales/*.json`; a test checks the three languages have the same keys. Hindi and Marathi were written by hand and need a native speaker review. The jest config ignores paths containing `/.claude/`, so in a worktree run with `--testPathIgnorePatterns=/node_modules/`.

### Inventory (new screens)

| Feature | Route | Status | Test / note |
| --- | --- | --- | --- |
| Stock counts: list, start (warehouse, freeze), record counts per line with live difference, send, approve, reject with note, cancel | `/inventory-counts` | DONE (mocked client) | `stk-inventory`. Not in the web page; the backend has it. The server decides who may approve. |
| Stock ledger with movement type and product filter, running balance, value hidden when the server sends none | `/inventory-ledger` | DONE (mocked client) | `stk-inventory`. First 100 rows, no paging. No date range filter. |
| Opening stock: list, one-line entry, CSV paste with full dry-run check before posting | `/inventory-opening` | DONE (mocked client) | `stk-inventory`. Needs `inventory.opening`. No file picker (CSV is pasted). |
| Expiry: batches within 60 days, expired, pending extension requests, request extension, approve or reject, run expiry and alert jobs | `/inventory-expiry` | DONE (mocked client) | `stk-inventory`. Block and release stay on the existing Batches screen. |
| Reorder levels and low-stock alerts: set, edit, remove, suggestion from sales | `/inventory-reorder` | DONE (mocked client) | `stk-inventory`. Minimum <= level <= maximum checked on screen. Bulk-by-category not built. |
| Stock value (valuation by product and branch or by warehouse, as-on date) | `/inventory-valuation` | DONE (mocked client) | `stk-inventory`. Needs `inventory.value.view`. FIFO valuation and damage-value report not built. |
| Write off damaged or expired stock | `/inventory-write-off` | DONE (mocked client) | `stk-inventory`. Needs a tick to confirm. The server applies the approval limit. |
| NOT built: warehouse and bin master, branch-to-branch transfers (dispatch, receive, shortage), in-transit report, cycle-count plans, investigations, capacity, safety-stock and lot-size suggestions, serial numbers, reservations, loading sheets, batch genealogy | | NOT built | The web inventory page does not offer them either (the backend has most). Warehouses and bins have no create or edit endpoint used by the web page. |

### Catalogue (new screens)

| Feature | Route | Status | Test / note |
| --- | --- | --- | --- |
| Categories: tree list, add, edit (If-Match), merge, delete when empty | `/catalogue-categories` | DONE (mocked client) | `stk-catalogue` |
| Brands and manufacturers: list, add, edit brand, add manufacturer, duplicate warning asks then resends with the flag | `/catalogue-brands` | DONE (mocked client) | `stk-catalogue`. Manufacturer edit not built (web has none either). |
| Units of measure: list, add | `/catalogue-units` | DONE (mocked client) | `stk-catalogue` |
| Price lists: list, create, open, edit lines (code and price or percent), publish, end, revise, delete draft | `/price-lists` | DONE (mocked client) | `stk-catalogue`. Customer and category assignments are shown as a count only; editing them is NOT built. Lines are looked up by product code, one request per line. |
| Products with no HSN | `/catalogue-hsn` | DONE (mocked client) | `stk-catalogue`. Bulk tax update NOT built. |
| Product extras: alternate units (view, edit), tax mapping (view, change from a date), change history, composition (view), regulated flags (edit) | `/products/more?id=` (button on product detail) | DONE (mocked client) | `stk-catalogue`. Composition editing and new ingredients NOT built. |
| NOT built: bulk import and export of products, barcode label sheet and printing, product groups and variants, bundles, price tiers and quantity breaks, branch prices, substitutes, crop map, attribute definitions | | NOT built | Import, export and labels are file and printer work (printer choice belongs to the owner). The rest is in the backend but not on the web products page. |

### Purchase (new screens)

| Feature | Route | Status | Test / note |
| --- | --- | --- | --- |
| Suppliers: search, add (GSTIN and state code checked, opening balance), edit (If-Match), block with reason, activate, ledger, bank accounts add and verify, duplicate warning | `/purchase-suppliers` | DONE (mocked client) | `stk-purchase`. Contacts not built. |
| Goods receipts: post a draft, discard, approve over-receipt, reverse | `/purchase-receipts` | DONE (mocked client) | `stk-purchase`. Creating a receipt is on the existing receive screen. |
| Purchase bills: enter from receipt lines (three-way match is done by the server, quantity capped on screen), direct purchase with batch and expiry, post, discard, accept price variance, return goods with a debit note | `/purchase-bills` | DONE (mocked client) | `stk-purchase`. Journal entries view not built. |
| Pay a supplier (warns when the amount is above what is due) | `/pay-supplier` | DONE (mocked client) | `stk-purchase`. Manual allocation to bills and the TDS entry are NOT built. |
| Purchase reports: pending order quantities, purchase register | `/purchase-reports` | DONE (mocked client) | `stk-purchase`. No date range on the register. Payables ageing is on the earlier Bills and payables screen. |
| Order actions: send to supplier, revise, close the rest | `/purchase/more?id=` (button on order detail) | DONE (mocked client) | `stk-purchase`. Editing a draft order (PATCH) is NOT built. |
| NOT built: purchase requisitions, quotation requests (RFQ) and comparison, supplier claims, supplier return lifecycle (acknowledge, dispatch, settle, replacement), schemes and scheme claims, landed cost, supplier performance, goods receipt by barcode scan on the new screens | | NOT built | The web purchase page does not offer them (the backend has them). The existing receive screen already counts by barcode. |

## Finance: vouchers, chart, expenses, bank, petty cash, periods, budgets, checks (branch `worktree-agent-a6d2d2e787b430b65`)

All lines below: mocked API, not run against the real backend, not run on a phone or emulator. Shapes were copied by hand from `modules/finance/src/application/*` and `apps/api/src/finance*.controller.ts`. Texts are in `i18n-parts/fin.json` (en, hi, mr; namespace `fin`, plus `nav.fin*` and `featureDesc.fin*`), not yet merged into the locale files; `__tests__/fin-logic.test.ts` checks the three languages have the same keys. Hindi and Marathi wording needs a native speaker review. Every write sends one Idempotency-Key per user action (reused on a retry of the same request, renewed when the body changes) and edits send the version as If-Match. No tenant id is sent.

| Feature | Route | Status and evidence |
| --- | --- | --- |
| Vouchers list with status filter; voucher detail with lines; post, submit for approval, approve, reject (reason), cancel, reverse (reason) | `/finance-vouchers` | DONE (mocked client). `__tests__/fin-vouchers.test.tsx` (19 tests). Buttons follow status, the server's `needsApproval` flag and permissions. |
| New journal, payment, receipt and contra voucher (saved as a draft, then Post from the detail) | `/finance-vouchers` | DONE (mocked client). `__tests__/fin-vouchers.test.tsx`, `__tests__/fin-logic.test.ts` (10 tests: decimal balance check, bodies, buttons). Unbalanced journal refused on the phone; lost answer retried with the same key. |
| Accounting entries (journals of the last 30 days, expand to see lines) | `/finance-vouchers` tab | DONE (mocked client), shown in the screen code; covered only by the list tests, no dedicated test. |
| Chart of accounts: list with balance, search, type filter; ledger of one account (last 90 days, running balance); add account; edit name, description, active (If-Match); add group; cost centres (view) | `/finance-chart` | DONE (mocked client). `__tests__/fin-chart.test.tsx` (12 tests). System accounts cannot be switched off from the phone. |
| Expenses: list with status filter, detail, new expense (with duplicate warning and "record anyway"), submit, approve, reject, pay (cash or bank ledger and date), reverse | `/finance-expenses` | DONE (mocked client). `__tests__/fin-expenses.test.tsx` (16 tests). |
| Bank accounts: list (masked number), add, edit holder, UPI and active (If-Match) | `/finance-bank` | DONE (mocked client). `__tests__/fin-bank.test.tsx` (20 tests, with reconciliation). The account number goes to the server once and is not kept or logged. |
| Bank reconciliation: book against bank, statement lines by status, accept a suggestion, manual match to a book entry of the same direction and amount, unmatch, run matching again, enter the statement balance and sign | `/finance-bank` tab | DONE (mocked client). `__tests__/fin-bank.test.tsx`. A refusal from the server on signing is shown in the server's words (English). |
| Petty cash: funds, new fund, spend, replenish, count the box, counts list, approve or reject a count | `/finance-petty` | DONE (mocked client). `__tests__/fin-petty.test.tsx` (16 tests). |
| Financial year periods: view, lock a month, reopen the latest locked month (reason of 10+ characters) | `/finance-control` | DONE (mocked client). `__tests__/fin-control.test.tsx` (19 tests, with budgets and checks). |
| Budgets: list, view lines, against actual (variance), submit, approve, reject, new version | `/finance-control` tab | DONE (mocked client). `__tests__/fin-control.test.tsx`. |
| Exception queue (accounting checks): list by status, run the checks, acknowledge, resolve with a written resolution | `/finance-control` tab | DONE (mocked client). `__tests__/fin-control.test.tsx`. |

NOT built, and why:
- Editing a draft voucher or expense (PUT with If-Match): the phone can cancel and re-enter a draft voucher; a draft expense cannot be edited from the phone (Reject path exists for approvers only). Not built to keep the forms small.
- Save-and-post in one step: the phone saves a draft, then the user presses Post (two real user actions, two keys).
- Opening balances (view and save), posting rules, ineligible input tax entry, gateway fee posting, finance settings, cost centre create and edit, expense templates and generate, petty cash fund edit.
- Creating or revising a budget (the web form enters monthly figures per account), year-end closing, accounting export (Tally and others), consolidation, inter-branch entries, cash flow, forecast, working capital, tax reconciliation, expenses report, profit and loss by branch, general ledger CSV and other exports, control-account reconciliation, GRNI report.
- Bank statement import (needs picking a CSV file and mapping its columns), posting a bank charge or interest from a statement line, reopening a signed reconciliation.
- Printable voucher.
- Filters by date, branch and cost centre on lists; lists show the latest 100 only (the server gives no total).
- Trial balance, day book, cash book, bank book, profit and loss and balance sheet already exist in `/accounts` and `/statements` (earlier steps) and were not changed.
- Hindi and Marathi texts need a native speaker review.

## Users, roles, documents, audit and account extras

All rows: mocked API, not run against the real backend or a phone. Paths, bodies and permissions were copied from `apps/api/src/{identity,security,org}.controller.ts` and the web pages `users.js`, `roles.js`, `documents.js`, `audit.js`, `account.js`. No new routes: these extend `/users`, `/roles`, `/documents`, `/audit` and `/account`. Texts are in `i18n-parts/usr.json` (English, Hindi, Marathi) and must be merged into the locale files.

| Feature | State | Test |
|---|---|---|
| Add user (`POST /users`): name, username, mobile (+91 and spaces accepted), email, roles, all-branches or chosen branches, warning when no email | DONE | `__tests__/usr-users.test.tsx`, `__tests__/usr-logic.test.ts` |
| Edit user (`PATCH /users/:id` with `If-Match` version, only changed fields): name, mobile, email, roles, branch scope | DONE | `__tests__/usr-users.test.tsx` |
| Deactivate and activate again (already built in Step 5) | DONE | `__tests__/step5-admin.test.tsx` |
| Unlock account, reset two-factor (reason of 10+ characters; the server needs a sign-in within 15 minutes for the reset and the screen shows its refusal) | DONE | `__tests__/usr-users.test.tsx` |
| Sign-ins of another user: list and end one (`GET/DELETE /users/:id/sessions`) | DONE | `__tests__/usr-users.test.tsx` |
| Invite: the server sends the invitation in the background when a user with an email is created. There is no separate resend endpoint in the backend, so none in the app | DONE as far as the backend goes | `__tests__/usr-users.test.tsx` |
| Create role, or copy of a role (`POST /roles`) | DONE | `__tests__/usr-roles.test.tsx` |
| Rename role (`PATCH /roles/:id`, version) and delete role (`DELETE /roles/:id`, confirm step, blocked while users hold it) | DONE | `__tests__/usr-roles.test.tsx` |
| Permission matrix (`GET /permissions`, `PUT /roles/:id/permissions`): grouped by area, locked when the module is not in the plan or you do not hold the permission | DONE | `__tests__/usr-roles.test.tsx` |
| Approval limits (`PUT /roles/:id/limits`): 8 limits, decimals as strings, percentages up to 100, empty means not set | DONE | `__tests__/usr-roles.test.tsx`, `__tests__/usr-logic.test.ts` |
| System roles stay read only | DONE | `__tests__/usr-roles.test.tsx` |
| Documents: status counts (`GET /documents/dashboard`), tap to filter | DONE | `__tests__/usr-docs.test.tsx` |
| Documents: upload with the phone file picker (`POST /documents`, base64 body, 4 MB and file type checked first) | DONE (mocked) | `__tests__/usr-docs.test.tsx` |
| Documents: replace file (`POST /documents/:id/versions`), versions list, download of any version through the share sheet | DONE (mocked) | `__tests__/usr-docs.test.tsx` |
| Audit trail: detail per row (full ids, username, outcome), "only this user" and "only this action" shortcuts, Today and Last 7 days ranges (existing text filters and date range kept) | DONE | `__tests__/usr-audit-account.test.tsx` |
| Account: date format, theme, default printer (`PUT /me/preferences`, only changed fields). Display name and language were already built | DONE | `__tests__/usr-audit-account.test.tsx` |

NOT built or limits:
- Document storage: the backend keeps files inside the database (4 MB limit) while the storage decision M02-OD-14 is open. The endpoints exist and are coded, but nothing here was run against a server, a real picker or a real share sheet. If the owner picks object storage the upload body may change.
- Account: the date format and theme are saved on the server but this app does not change its own look or dates from them yet. The default branch of the preferences is not offered (needs the branch list for every role).
- The audit trail has no before and after values: the server leaves the detail field out of `GET /audit`. Nothing to show.
- Users: no resend-invitation action (no such endpoint). The user form does not set a default branch (the server picks the first branch).
- Branch names and role names appear in the user form only when the person may read them (`GET /branches`, `GET /roles` with `identity.role.manage`); otherwise that part is left out of the request and a line says so.
- Prettier is not installed in this checkout, so the new files were not run through it; eslint and tsc are clean.

## Staff, payroll, more reports and home extras (branch `stf`)

All lines: mocked API client, NOT run against the real backend or a phone. Response and request shapes are written by hand from the backend source (`apps/api/src/hr.controller.ts`, `reporting.controller.ts`, `modules/hr`, `modules/reporting`), not generated. Every write sends one Idempotency-Key per user action (same key on a retry after a lost answer, new key when the body changes); edits and exit send `If-Match` (the version read earlier). No tenant id is sent. Texts: `i18n-parts/stf.json` (en, hi, mr, same keys; Hindi and Marathi need a native speaker review). Tests: `__tests__/stf-hr.test.tsx` (15), `__tests__/stf-payroll.test.tsx` (21), `__tests__/stf-reports-home.test.tsx` (14); `__tests__/home.test.tsx` still passes (14; one assertion now counts only the dashboard calls).

| Feature | Status | Evidence and limits |
| --- | --- | --- |
| Employees: list with search and status filter, profile, add, edit, record exit (`/staff`, `src/features/staff/EmployeesScreen.tsx`) | DONE (mocked client) | `stf-hr.test.tsx`. `GET /hr/employees`, `GET /hr/employees/:id`, `POST /hr/employees`, `PATCH /hr/employees/:id` (If-Match), `POST /hr/employees/:id/exit` (If-Match). Needs `hr.employee.manage`. Bank details shown (account masked by the server) and editable only with `hr.salary.view`. NOT built: ID proof fields, linking a login to an employee, geo consent switch for another person. |
| Attendance register for HR: month sheet per employee, open an employee's days, mark or correct a day with a reason, share the register as CSV (`/attendance-register`) | DONE (mocked client) | `stf-hr.test.tsx`. `GET /hr/attendance/register` (needs `hr.attendance.view`), `GET /hr/attendance`, `POST /hr/attendance/mark` (needs `hr.attendance.manage`). The CSV is handed to the phone share sheet as text. A correction in a month payroll already used is refused by the server with its code; the screen shows the reference. |
| Payroll: runs list, new run, run detail with exceptions and payslips, calculate, adjust a payslip, reopen, approve and post, reverse, publish payslips, pay a payslip, share the bank file (`/payroll`) | DONE (mocked client) | `stf-payroll.test.tsx`. `/hr/payroll-runs*`, `/hr/payslips/:id/payments`, `GET /hr/payroll-runs/:id/bank-file`. Approver must differ from the preparer: the server answers SELF_APPROVAL and the screen shows it with the reference. NOT built: the salary payments list (`GET /hr/payments`), the payroll register CSV (`/register`), full payslip print view of another employee. |
| Salary setup: pay heads and structures list, new pay head, new structure (CODE=amount or formula lines), assign a structure to an employee (`/salary-setup`) | DONE (mocked client) | `stf-hr.test.tsx`. NOT built: editing or switching off a pay head or structure, per-employee overrides, salary history, HR settings (`/hr/settings`). |
| Advances desk: all advances, new advance for any employee, approve, cancel a pending one, early repayment, recoveries list (`/advance-desk`) | DONE (mocked client) | `stf-payroll.test.tsx`. Approve needs `hr.payroll.approve`; the paying account is not chosen (server default). Own-advance request stays in `/advances`. |
| Field team review: planned against actual per officer, planned visits (cancel), visits made, plan a visit for an officer, mark past plans missed (`/field-review`) | DONE (mocked client) | `stf-payroll.test.tsx`. Needs `hr.field.manage`. Period 7 or 30 days. NOT built: customer-linked plans, map view of visit places. |
| Incentives and performance: rules (new fixed-rate rule, retire), month figures (preview, calculate and save, approve drafts), performance report per month (`/incentives`) | DONE (mocked client) | `stf-payroll.test.tsx`. Rules need `hr.incentive.manage`, approval `hr.payroll.approve`, performance `hr.performance.view`. NOT built: slab rules, category rules, the invoices behind a figure. |
| More reports: purchase analysis (with price movement), customer analytics, staff productivity, branch comparison, seasonal comparison, run saved custom reports; period 7/30/90 days or own dates, branch filter, group by, CSV share (`/reports-more`, `src/features/reportsmore/`) | DONE (mocked client) | `stf-reports-home.test.tsx`. Each needs its own permission (`reports.purchase`, `reports.sales`, `reports.financial`). CSV comes from the same GET with `format=csv`, read as text, then the share sheet. Not checked: that the server accepts the `Accept` header the client sends for text. NOT built: Excel and PDF export (binary files), building or editing custom reports, editing season months, the branch dashboard, the audit report (the Audit trail screen exists), the existing Reports screen (`/reports`) still has no branch filter or own dates. |
| Home extras: payment mix (7 days), latest bills, expiring batches, needs attention counts, insights, daily sales goal (inside `HomeScreen`, `src/features/home/HomeExtras.tsx`, `extras.ts`) | DONE (mocked client) | `stf-reports-home.test.tsx`. Uses `/reports/sales-register`, `/sales/invoices`, `/inventory/batches`, `/procurement/purchase-orders/approvals`, `/complaints`, `/alerts`. Each part loads and fails alone, shows the reference code, and is skipped when the user lacks its permission. The goal is kept on the phone only (secure storage, per user), not on the server. NOT built: biggest stock lines and customer dues cards of the web home, quick actions, setup banner, auto refresh. |
| Leave approvals | DONE earlier (Step 4, `/leave`) | Not changed. NOT built: leave types create/edit, leave balance edit, applying leave for another employee. |
| Home menu entries for the new screens | DONE later | Added to `modules.ts`; every route of the menu is checked to exist (`__tests__/home-modules.test.tsx`). |

## Credit interest, payment reminders and credit settings (web parity)

All rows: mocked API, not run against the real backend or on a phone. Paths, bodies, limits and permissions were copied from `apps/api/src/collections.controller.ts`, `modules/credit/src/domain/collections.ts` and the web page `collections.js`. New routes `/credit-interest`, `/credit-reminders`, `/credit-settings` (home module Operations, next to Cheques). Texts are in `i18n-parts/crx.json` (English, Hindi, Marathi). Tests: `__tests__/crx-credit-admin.test.tsx`, 19 passed.

| Feature | State | Test |
|---|---|---|
| Interest runs: list, draft a run up to a date (`POST /credit/interest-runs`), open a run with its lines and the days per bill | DONE (mocked) | `crx-credit-admin.test.tsx` |
| Post a draft run as debit notes, cancel a run (reason), waive one customer's interest (reason); posted runs have no actions | DONE (mocked) | same |
| Payment reminders: rules list, add and edit (the whole list is sent, as the server replaces it; 12 rules at most), send due reminders now, delivery log with the reason a message was held back | DONE (mocked) | same |
| Credit settings: view (`customer.ledger.view`), change with `If-Match` version (`credit.settings.manage`): interest on/off, rate, grace days, receipts pay interest first, automatic hold (days, amount), hold on bounce, bounce charge, settlement limit; rates and money stay decimal strings, blank means none | DONE (mocked) | same |
| Run the daily pass now (`POST /credit/collections/run`) | DONE (mocked) | same |
| One Idempotency-Key per action, reused when the same save is sent again after a lost answer; a new key when the body changes | DONE | same |

NOT built or limits:
- Reminder rules cannot be deleted or re-ordered one by one; the web page does not do it either (it sends the list). Turn a rule off instead.
- The reminder message text is not previewed with real values.
- Lists show what the server sends (interest runs: all; delivery log: latest 100). No filters.
- Dates are typed as YYYY-MM-DD (no date picker).
- Hindi and Marathi texts need a native speaker review.

## Setup: financial years, tax, numbering, print templates, branches, warehouses and bins (web parity)

All rows: mocked API, not run against the real backend or on a phone. Paths, bodies, limits and permissions were copied from `apps/api/src/org.controller.ts`, `modules/org/src/domain/org.ts` and the web page `settings.js`. New routes `/setup-years`, `/setup-tax`, `/setup-numbering`, `/setup-print`, `/setup-branches`, `/setup-warehouses` (home module Setup). Texts are in `i18n-parts/setup.json` (English, Hindi, Marathi). Tests: `__tests__/setup-screens.test.tsx`.

| Feature | State | Test |
|---|---|---|
| Financial years: list, add the next year (start filled from the last year), months of a year | DONE (mocked) | `setup-screens.test.tsx` |
| Lock a month or a whole year (reason of 10+ letters; locked rows have no button) | DONE (mocked) | same |
| Tax rates: list, add or change a rate (rate as a decimal string, 0 unless the kind is GST, code in capitals) | DONE (mocked) | same |
| HSN mapping: list, map a 4, 6 or 8 digit code to a tax code | DONE (mocked) | same |
| Tax settings (composition dealer, rounding) saved with `If-Match` version | DONE (mocked) | same |
| Document numbering: pick branch and year, edit prefix, digits and next number of an unused series; a used series is shown as frozen; GST invoice numbers checked for 16 characters | DONE (mocked) | same |
| Print templates: paper, which fields print, terms and footer, saved with the version; HSN and licence numbers cannot be switched off where the server forbids it | DONE (mocked) | same |
| Branches: add, edit (only changed fields, `If-Match`), deactivate (reason), reactivate; head office cannot be deactivated | DONE (mocked) | same |
| Warehouses: add, edit name and type, deactivate (reason), reactivate | DONE (mocked) | same |
| Bins of a warehouse: list, add, switch on or off | DONE (mocked) | same |
| One Idempotency-Key per action, kept on retry after a lost answer, new when the body changes | DONE | same |

NOT built or limits:
- Print template preview (the server answers with a web page of sample data); use the web app.
- Branch manager choice and time zone are not editable here; the server keeps the existing values.
- GSTIN check digit and whether the state code is a real GST state are checked only by the server.
- Dates are typed as YYYY-MM-DD (no date picker). Lists show what the server sends, no paging.
- Hindi and Marathi texts need a native speaker review.

## Customer 360: crop plans, purchase plans, service cases, contacts, preferences, access log, status and anonymise (web parity)

All rows: mocked API, not run against the real backend or on a phone. Paths, bodies, limits and permissions were copied from `apps/api/src/{agri,crm,crm-admin,sales}.controller.ts` and `modules/customer/src/domain/{agri,crm,privacy}.ts`. New cards on the customer page (`app/customers/[id].tsx`), each closed until opened so nothing is read before. Texts are in `i18n-parts/custx.json` (English, Hindi, Marathi). Tests: `__tests__/custx-panels.test.tsx`, 16 passed.

| Feature | State | Test |
|---|---|---|
| Crop plans: list, add (crop from the master, season, year, plot, area as a decimal string and unit, sowing date, intercrop), move to sown / growing / harvested (date, yield) or abandon (reason); only the moves the server allows are offered | DONE (mocked) | `custx-panels.test.tsx` |
| Seasonal purchase plans: list, add one line, confirm a draft with the farmer | DONE (mocked) | same |
| Service cases: list and record a query, visit or advice; advice must name its source and reference | DONE (mocked) | same |
| Extra contacts: list, add (10 digit mobile), remove (`crm.household.manage`) | DONE (mocked) | same |
| Communication preferences: view and change with `If-Match` version (channel, quiet hours, weekly limit); only changed fields sent | DONE (mocked) | same |
| Document access log (`customer.privacy`) | DONE (mocked) | same |
| Make a customer inactive or active again (`customer.update`) | DONE (mocked) | same |
| Anonymise (`customer.privacy`): reason and the exact text `ANONYMIZE <code>` must be typed | DONE (mocked) | same |
| One Idempotency-Key per action, kept on retry, new when the body changes | DONE | same |

NOT built or limits:
- Adding a crop to the master list, crop stage log, editing a crop plan (only the status moves) and the purchase plan variation view.
- A purchase plan is entered with one item; more lines and editing a plan are not built.
- Service case: no photos, no linked crop plan, no status change after saving.
- Households (`POST /crm/households`), crop-input applications and their verify step, and sharing the statement (`/statement/share`) are not built.
- Dates are typed as YYYY-MM-DD (no date picker). Lists show what the server sends, no paging.
- Hindi and Marathi texts need a native speaker review.

## Finance: settings, opening balances, year-end, accounting export, inter-branch cash, recurring expenses (web parity)

All rows: mocked API, not run against the real backend or on a phone. Paths, bodies, limits and permissions were copied from `apps/api/src/{finance,finance-ops}.controller.ts` and `modules/finance/src/domain/{finance,finance-b}.ts`. New screens are in the Accounts group on Home. Texts: `i18n-parts/fx.json` (English, Hindi, Marathi). Tests: `__tests__/fx-finance.test.tsx`, 18 passed.

| Feature | State | Test |
|---|---|---|
| Accounting settings: view, change with `If-Match` version, blank = no limit (`finance.settings.manage`) | DONE (mocked) | `fx-finance.test.tsx` |
| Opening balances: add lines (account search, debit or credit), live difference to equity, save; reverse with a reason; hidden when locked (`finance.opening.manage`) | DONE (mocked) | same |
| Year-end: pick a year, see checks, close with a reason of 10+ letters (`finance.yearend.close`) | DONE (mocked) | same |
| Accounting export: Generic CSV or Tally XML for a period, saved and opened in the share sheet; account mapping; export history (`finance.export.run`) | DONE (mocked) | same |
| Cash between branches: list and post (`finance.intercompany.manage`) | DONE (mocked) | same |
| Recurring expenses: list, add, switch on or off, make due drafts; expenses by category report | DONE (mocked) | same |
| One Idempotency-Key per action, kept on retry | DONE | same |

NOT built or limits:
- The file share sheet and the real file content were not tried on a phone; the test only checks the call.
- Opening balances list shows up to 8 accounts per search; the mapping list shows the first 60 accounts.
- Recurring expense: no tax amount, branch or cost centre, and no edit besides on/off.
- Not built yet in Finance: bank statement import and bank line entry, period lock from a voucher post, GRNI report, ITC reconciliation.
- Dates are typed as YYYY-MM-DD. Hindi and Marathi texts need native review.

## AI and intelligence, slice 1: assistant chat and daily alerts (branch `web-gaps-3`)

Web side: M15 AI & Intelligence, 49 of 49 use cases marked DONE in `docs/modules/M15-status.md` of the web repo (read only). This branch builds the first two screens on the phone. All lines below: mocked API client, NOT run against the real backend, NOT run on a phone or emulator. Request and answer shapes were copied by hand from `apps/api/src/assistant*.ts`, `apps/api/src/ai-insights.controller.ts` and `modules/ai/src/domain/digest.ts` (no OpenAPI file yet). Texts are in `i18n-parts/ai.json` (English, Hindi, Marathi; Hindi and Marathi were written by the app team and need a native speaker review).

| Feature | Route | Status and evidence |
| --- | --- | --- |
| AI assistant chat: typed question, answer, new chat; the model's tool calls are run on the phone with the signed-in person's own token (`GET` of allowed areas only, open a screen, open a customer, change language) and their results go back to the model, at most 8 model calls per question | `/assistant` | DONE (mocked client). `__tests__/ai-screens.test.tsx`, `__tests__/ai-tools.test.ts` (41 tests in the two files). Uses `POST /assistant/chat`. |
| Changes made by the assistant (add customer, record payment, sign out) wait for a Yes card; the customer name is read back from the API; No changes nothing; amounts are decimal strings; every POST has its own Idempotency-Key; no tenant id is sent | `/assistant` | DONE (mocked client). `__tests__/ai-tools.test.ts`, `__tests__/ai-screens.test.tsx`. |
| Read allow-list and block-list for the assistant's `get` tool (same rules as the web) | `/assistant` | DONE. `__tests__/ai-tools.test.ts`. The server still decides what the person may read. |
| Daily alerts (digest): all branches or one, findings by severity, summary, hidden count, "not checked" warning, open the evidence screen, hide a finding for 7 days (needs `ai.recommendation.decide`) | `/ai-digest` | DONE (mocked client). `__tests__/ai-screens.test.tsx`. Uses `GET /ai/digest`, `POST /ai/digest/snooze`, `GET /branches`. |
| Errors: assistant not configured, service unavailable, rate limit, AI off, AI quota used up | both | DONE (texts). `__tests__/ai-screens.test.tsx` covers ASSISTANT_NOT_CONFIGURED; the others are text only. |

NOT built in this slice, and why:
- Voice input and spoken answers (the web uses the browser's speech); needs a native speech package and a device test.
- Streaming of words as they are written (`POST /assistant/chat/stream`); the phone waits for the whole answer. A React Native stream reader has not been tried.
- The assistant tools set_theme and toggle_header: the app has one theme and no top bar; the assistant says so.
- The assistant's `navigate` only opens screens that exist in the app; web-only names (engagement, territories, customer-tools, import-history, configuration) answer "no such screen".
- Digest: the inbox of scheduled runs (`/ai/inbox`), un-hide a hidden finding, weekly insights.
- Every other M15 screen: reports by question, forecast and seasonal planning, reorder suggestions, crop advisory and pest photo, weather alerts, credit risk and collection plan, churn, anomalies, pricing and expiry advice, multilingual search, voice billing, supplier invoice OCR, marketing drafts, AI actions and approvals, AI governance and quota.
- The conversation is kept in memory only; it is gone when the screen is closed.
- Link from the home screen: added as the module "AI assistant" in `src/features/home/modules.ts`; not seen on a real home screen.

## AI and intelligence, group 8: search, voice, documents, training (branch `web-gaps-3`)

Same limits: mocked API client, NOT run against the real backend, NOT run on a phone. The document picker is mocked in tests, so it was never tried with a real file. Hindi and Marathi texts were written without a native reader and need review.

| Use case | Route | Status and evidence |
| --- | --- | --- |
| UC-264 Smart product search (name, local name, brand, category, crop, shop aliases; shows why each product matched) | `/ai-search` | DONE (mocked client). Needs `product.view`. NOT built: managing aliases (`ai.governance.manage`). Tests: `__tests__/ai-g8.test.tsx`. |
| UC-265 Voice order draft: the words are parsed to customer and product lines with quantity; lines with an assumed quantity are flagged; nothing is billed | `/ai-voice` | PARTLY. The parsing (`POST /ai/voice/parse`, intent order or search, English, Hindi, Marathi) is DONE (mocked client). NOT built: reading from the microphone (no speech package in the app; the person types or uses the phone keyboard's dictation) and turning the draft lines into a bill. |
| G10 Document classification: upload a PDF, PNG or JPEG (up to 4 MB), see the suggested category and reason, choose the category, confirm to file it | `/ai-classify` | DONE (mocked client and mocked picker). Needs `ai.assistant.use` and `org.document.manage`. NOT built: camera capture, the list of earlier classifications, reject. |
| G13 Staff training: ask the shop's training notes (quoted passages with source and version), read the notes, take a quiz, see my results | `/ai-training`, `/ai-training-quiz` | DONE (mocked client). NOT built: adding or editing notes, retired notes and everyone's results (owner, `ai.governance.manage`). |

## AI and intelligence, slice 6: reports, strategy, branches, expansion (branch `web-gaps-3`)

Same limits: mocked API client, NOT run against the real backend, NOT run on a phone. Hindi and Marathi texts were written without a native reader.

| Use case | Route | Status and evidence |
| --- | --- | --- |
| UC-250 / UC-380 Ask a report in words: understood plan, summary, table; clarifying options and name choices (branch, product, customer) re-run with the chosen id; follow-up keeps the earlier answer's memory | `/ai-report` | DONE (mocked client). The report runs under the person's own access on the server. Tests: `__tests__/ai-g5.test.tsx`. NOT built: saved filter sets. |
| UC-379 Save the written summary as a draft; list saved drafts | `/ai-report`, `/ai-report-drafts` | PARTLY. Save and list are DONE (mocked). NOT built: editing a draft as a new version, wording by the model (polish), version history. |
| UC-268 Monthly strategy and quarterly roadmap draft (findings, targets with formula, milestones), shop health score with its parts; Approve or Reject sends the payloadHash that was on screen, reject needs a reason | `/ai-strategy` | DONE (mocked client). Needs `reports.financial`; deciding needs `ai.recommendation.decide`. NOT built: owner edits to a draft, the weekly insights run. |
| UC-386 Branch comparison for a product: status per branch, suggested moves with cost per unit; shows "cost not set" when the owner has not set one | `/ai-branch-compare` | PARTLY. View is DONE (mocked). NOT built: turning a move into a transfer suggestion, and the transfer-cost setting. Needs `inventory.view`. |
| UC-G14 Expansion what-if: investment, fixed cost, mature sales, ramp-up, margin (own history when empty), working capital; break-even, payback, sensitivity; save and delete | `/ai-expansion` | DONE (mocked client). The server needs JSON numbers for these what-if assumptions, so they are sent as numbers after the text is checked; results are shown, never added up in the app. |

## AI and intelligence, group 4 rest: scans, shelf photo, villages, crop map, cases (branch `web-gaps-3`)

Same limits: mocked API client and mocked file picker, NOT run against the real backend, NOT run on a phone, no file was ever picked on a real device. Tests: `__tests__/ai-g4.test.tsx` (14). Hindi and Marathi texts were written without a native reader and need review. Nothing here posts a bill, creates a product or changes stock.

| Use case | Route | Status and evidence |
| --- | --- | --- |
| UC-266 Supplier bill scan: PDF, PNG or JPEG up to 4 MB (base64), fields with how sure each is, low ones flagged, checks (sum, GSTIN, date, duplicate) listed, same file again shows the earlier result, reject | `/ai-bill-scan` | PARTLY (mocked). Needs `purchase.bill.create`. NOT built: correcting the fields (`PUT /ai/ocr/documents/:id/review`), choosing the supplier and receipt lines, and confirming into a draft purchase bill. The camera is not used; files only. |
| UC-G09 Product label scan: same read and checks; "Use as product draft" shows the prefilled form | `/ai-label-scan` | PARTLY (mocked). Needs `product.create`. NOT built: correcting fields, and opening the product form with the draft filled in; no product is created. |
| UC-G16 Shelf photo check: pick a warehouse and a photo (JPEG, PNG, WebP up to 4 MB), estimate next to system stock with a flag per product; "Open a stock count" for the differences (once) | `/ai-shelf-check` | DONE (mocked). Needs `inventory.view`; the count button needs `inventory.adjust.create`. The camera is not used; files only. Stock is never changed. |
| UC-G11 Village trends: trend, change, customers, bills, sales, overdue, season demand, villages hidden for too few customers | `/ai-villages` | DONE (mocked). NOT built: choosing the period length and number of periods. |
| UC-G12 Crop map (acres per village and crop as bars) and predicted shortage with an order lead-time choice; says so when no requirement factors are entered | `/ai-crop-map` | DONE (mocked). NOT built: entering requirement factors (admin, `ai.governance.manage`), horizon choice. |
| Crop doctor cases: list by escalation state; a person with `ai.governance.manage` writes the expert answer | `/ai-cases` | DONE (mocked). NOT built: opening one case, and the knowledge base review. |

## AI and intelligence, slice 6 and 7: risks, data quality, governance (branch `web-gaps-3`)

Same limits: mocked API client, NOT run against the real backend, NOT run on a phone. Shapes copied by hand from the controllers; tests in `__tests__/ai-g67.test.tsx`. Hindi and Marathi texts were written without a native reader and need review. Policy thresholds and budgets are plain numbers on the wire (not money strings) and are sent as numbers.

| Use case | Route | Status and evidence |
| --- | --- | --- |
| UC-385 Risk register: open counts by severity, filter by status, "Scan now" (needs `ai.recommendation.decide`) | `/ai-risks` | DONE (mocked client). |
| UC-389 Risk case: timeline notes, acknowledge, resolve or dismiss with a reason of 3 to 500 characters, due date, reopen by a person with `ai.governance.manage`; evidence is listed read-only | `/ai-risk?id=` | PARTLY. Notes, status, due date, reopen are DONE (mocked). NOT built: assigning to a person (needs a user picker), adding evidence, overdue list and risk trend. |
| UC-261 Transaction anomaly findings | `/ai-risks` | PARTLY. They appear as register entries and in the daily digest; there is no separate anomaly screen for discount, return and cashier patterns. |
| UC-381 Data-quality dashboard: overall score, score per source with issues, branches not scanned (needs `inventory.view`) | `/ai-quality` | DONE (mocked client). NOT built: history chart and per-branch stock detail. |
| UC-270 Governance: monthly quota used and left, who sets the limit, evaluation report counts for 30, 90, 180 days (needs `ai.governance.manage`) | `/ai-governance` | PARTLY. Quota and report summary DONE (mocked). NOT built: the CSV download, editing the franchise quota (`PUT /ai/settings`), the full evaluation tables. |
| UC-383 Approval policy per action (distinct approver, second approver, validity minutes, owner and second-approver limits) saved with `If-Match` version; action limits (reorder budget, transfer cost) | `/ai-policies` | PARTLY. Policies and action limits DONE (mocked). NOT built: designated approvers (`GET/PUT /ai/approvers`, needs a user picker). |
| UC-382 Feedback on a suggestion (helpful, not helpful, wrong, already knew, note) | `/ai-rec-followup?id=` | DONE (mocked client). NOT linked yet from the suggestion detail screen (another slice's file); open it with the suggestion id. |
| UC-388 Outcome of a suggestion: measured from the stock ledger, or the received quantity entered by the person, with the source shown | `/ai-rec-followup?id=` | DONE (mocked client). Needs `ai.recommendation.decide`. Same link limit as above. |
| UC-390 Decision log: summary by tool, model and outcome; latest 50 calls filtered by outcome (needs `ai.audit.view`) | `/ai-audit` | PARTLY. Summary and log DONE (mocked). NOT built: filters by tool, person and date, and the per-recommendation provenance view. |

# Tracker: home screen look and navigation (branch `ui-premium-home`)
| Item | Status | Evidence / limit |
| --- | --- | --- |
| Peacock (morpankh) colour palette and new module card look, hero banner with a feather-eye motif | DONE (look only) | Colours in `src/ui/theme.ts` and `src/features/home/modules.ts`. NOT looked at on a real phone or emulator by the app team; judge it on a device. The palette changes colours app wide. |
| On/off switch on every module card on the home screen | DONE (mocked store) | `__tests__/home-premium.test.tsx`: default on, off dims the card and stops it opening, on restores it, choice saved with `expo-secure-store` and restored, damaged saved value ignored, Hindi. It is only a home screen preference; it never changes what the server allows. |
| Bottom bar with Back, Home and Menu on every signed-in screen; Menu lists all modules | DONE (mocked router) | `__tests__/home-premium.test.tsx`. Not run on a phone. The bar is hidden on the login screen. Hindi and Marathi texts need a native speaker review. |
| Run on an Android emulator (x86_64, Android 35), signed in as a dev user with password login | DONE (one manual run) | Checked by hand on the emulator: login, home, switch off and on, switch kept after restarting the app, an Off card does not open, Back, Home and Menu, opening Operations and Customers. NOT a recorded test. The emulator build used the `agro360-web` client in a local `.env` because the `agro360-mobile` client does not exist on that server (Keycloak answers `invalid_client`); that is a backend task. |
| Sign-in says plainly when the server has no such client | DONE (mocked client) | `__tests__/password-login.test.ts`: `invalid_client` returns `client` (not "wrong password"). Texts in English, Hindi and Marathi, native review still needed. |
| Switch on the module card, and home top spacing | FIXED after the emulator run | On Android the card's elevation took the touches, so the switch now has a higher elevation; the home screen now leaves room for the status bar. Dimming an Off card uses dimmed contents, not opacity on the whole card (opacity drew a box round the shadow). |
| Master switch next to "All modules": off hides every module card, on shows them all (also ones switched off one by one) | DONE (mocked store) + checked by hand on the emulator | `__tests__/home-premium.test.tsx` (5 tests: default on, off hides all and shows a note, on restores all and clears single Off flags, remembered after restart, Hindi). On the emulator: off hid all six cards and showed the note, on brought them back. The choice is saved on the phone with `expo-secure-store`; it only changes what the home screen shows. Hindi and Marathi texts need a native speaker review. |

# Tracker: home screen look and navigation (branch `ui-premium-home`)
| Item | Status | Evidence / limit |
| --- | --- | --- |
| Peacock (morpankh) colour palette and new module card look, hero banner with a feather-eye motif | DONE (look only) | Colours in `src/ui/theme.ts` and `src/features/home/modules.ts`. NOT looked at on a real phone or emulator by the app team; judge it on a device. The palette changes colours app wide. |
| On/off switch on every module card on the home screen | DONE (mocked store) | `__tests__/home-premium.test.tsx`: default on, off dims the card and stops it opening, on restores it, choice saved with `expo-secure-store` and restored, damaged saved value ignored, Hindi. It is only a home screen preference; it never changes what the server allows. |
| Bottom bar with Back, Home and Menu on every signed-in screen; Menu lists all modules | DONE (mocked router) | `__tests__/home-premium.test.tsx`. Not run on a phone. The bar is hidden on the login screen. Hindi and Marathi texts need a native speaker review. |
| Run on an Android emulator (x86_64, Android 35), signed in as a dev user with password login | DONE (one manual run) | Checked by hand on the emulator: login, home, switch off and on, switch kept after restarting the app, an Off card does not open, Back, Home and Menu, opening Operations and Customers. NOT a recorded test. The emulator build used the `agro360-web` client in a local `.env` because the `agro360-mobile` client does not exist on that server (Keycloak answers `invalid_client`); that is a backend task. |
| Sign-in says plainly when the server has no such client | DONE (mocked client) | `__tests__/password-login.test.ts`: `invalid_client` returns `client` (not "wrong password"). Texts in English, Hindi and Marathi, native review still needed. |
| Switch on the module card, and home top spacing | FIXED after the emulator run | On Android the card's elevation took the touches, so the switch now has a higher elevation; the home screen now leaves room for the status bar. Dimming an Off card uses dimmed contents, not opacity on the whole card (opacity drew a box round the shadow). |

# Tracker: home screen look and navigation (branch `ui-premium-home`)
| Item | Status | Evidence / limit |
| --- | --- | --- |
| Peacock (morpankh) colour palette and new module card look, hero banner with a feather-eye motif | DONE (look only) | Colours in `src/ui/theme.ts` and `src/features/home/modules.ts`. NOT looked at on a real phone or emulator by the app team; judge it on a device. The palette changes colours app wide. |
| On/off switch on every module card on the home screen | DONE (mocked store) | `__tests__/home-premium.test.tsx`: default on, off dims the card and stops it opening, on restores it, choice saved with `expo-secure-store` and restored, damaged saved value ignored, Hindi. It is only a home screen preference; it never changes what the server allows. |
| Bottom bar with Back, Home and Menu on every signed-in screen; Menu lists all modules | DONE (mocked router) | `__tests__/home-premium.test.tsx`. Not run on a phone. The bar is hidden on the login screen. Hindi and Marathi texts need a native speaker review. |
| Run on an Android emulator (x86_64, Android 35), signed in as a dev user with password login | DONE (one manual run) | Checked by hand on the emulator: login, home, switch off and on, switch kept after restarting the app, an Off card does not open, Back, Home and Menu, opening Operations and Customers. NOT a recorded test. The emulator build used the `agro360-web` client in a local `.env` because the `agro360-mobile` client does not exist on that server (Keycloak answers `invalid_client`); that is a backend task. |
| Sign-in says plainly when the server has no such client | DONE (mocked client) | `__tests__/password-login.test.ts`: `invalid_client` returns `client` (not "wrong password"). Texts in English, Hindi and Marathi, native review still needed. |
| Switch on the module card, and home top spacing | FIXED after the emulator run | On Android the card's elevation took the touches, so the switch now has a higher elevation; the home screen now leaves room for the status bar. Dimming an Off card uses dimmed contents, not opacity on the whole card (opacity drew a box round the shadow). |
| Master switch next to "All modules": off hides every module card, on shows them all (also ones switched off one by one) | DONE (mocked store) + checked by hand on the emulator | `__tests__/home-premium.test.tsx` (5 tests: default on, off hides all and shows a note, on restores all and clears single Off flags, remembered after restart, Hindi). On the emulator: off hid all six cards and showed the note, on brought them back. The choice is saved on the phone with `expo-secure-store`; it only changes what the home screen shows. Hindi and Marathi texts need a native speaker review. |

# Tracker: home profile card (branch `profile-ui`)
| Item | Status | Evidence / limit |
| --- | --- | --- |
| Profile card: avatar with initials, user name, readable role chips, counts, system roles kept apart | DONE (mocked auth) + checked by hand on the emulator | `__tests__/profile.test.tsx`. The name is read from the access token already on the phone (`preferred_username`, else `name`); nothing is sent or logged. When it cannot be read the card says "Your account". `franchise_admin` shows as "Franchise admin"; `offline_access`, `uma_authorization` and `default-roles-*` are listed as system roles. |
| Permissions grouped by module (Agri, AI, Compliance ...) with counts, open one group, search across all | DONE (mocked auth) + checked by hand on the emulator | `__tests__/profile.test.tsx` and `__tests__/home.test.tsx`. On the emulator 236 permissions showed in groups; searching "audit" opened AI and showed only `ai.audit.view`. The button is hidden when the server sends no permission list. |
| Language picker and Sign out kept on the card; sign out still clears cached numbers | DONE (mocked auth) | `__tests__/profile.test.tsx`. English, Hindi and Marathi texts written by the app team, native review still needed. Not run on a real phone. |

## Web parity, phase 1: daily shop work

All rows: mocked API, not run against the real backend or a phone. Paths, bodies, checks and permissions were copied from the web pages `customers.js`, `collections.js`, `sales.js` and the backend `apps/api/src/{crm,crm-admin,collections,sales,inventory}.controller.ts` with `modules/customer`, `modules/credit` (parsers). The plan is `docs/WEB-PARITY-PLAN.md`. Texts are in `i18n-parts/wp1.json` (English, Hindi, Marathi).

| Feature | State | Test |
|---|---|---|
| 1.1 Open CRM tasks of a customer, mark done (`GET /crm/tasks?customerId&status=OPEN`, `POST /crm/tasks/:id/done`) | DONE | `__tests__/wp1-customer.test.tsx` |
| 1.2 Complaint assign to a person (`POST /complaints/:id/assign`) and supplier claim with a reference of 1 to 80 letters (`POST /complaints/:id/claim`), only while the ticket can still be worked | DONE | `__tests__/wp1-ops.test.tsx` |
| 1.3 Inputs applied: list, record (blank fields left out like the web), verify (`/customers/:id/applications`) | DONE | `__tests__/wp1-customer.test.tsx` |
| 1.4 Guarantors: list, add someone who is not a customer (name, mobile 6-9 start, relationship), remove. Picking an existing customer as guarantor was finished in phase 11 | DONE | `__tests__/wp1-customer.test.tsx`, `__tests__/wp11.test.tsx` |
| 1.5 KYC files: upload PDF/JPEG/PNG up to 2 MB as base64, download through the share sheet, remove after a confirm step | DONE | `__tests__/wp1-customer.test.tsx` |
| 1.6 Loyalty points history (`GET /customers/:id/loyalty/ledger`) | DONE | `__tests__/wp1-customer.test.tsx` |
| 1.7 Share the statement: language, link days 1 to 90, WhatsApp send; shows the link | DONE | `__tests__/wp1-customer.test.tsx` |
| 1.8 New household with the customer as SELF, decision maker and payer (`POST /crm/households`) | DONE | `__tests__/wp1-customer.test.tsx` |
| 1.9 Purchase history with season and year filter (`GET /customers/:id/purchases`). The web's "Reorder at the counter" button was finished in phase 11 (11.7) | DONE | `__tests__/wp1-customer.test.tsx`, `__tests__/wp11-pos.test.tsx` |
| 1.10 Credit / debit adjustments: list and post, account list per type, one key per form (collections desk, Adjustments tab) | DONE | `__tests__/wp1-ops.test.tsx` |
| 1.11 Sell reserved stock: active, unexpired reservations of the bill's branch; the reserved line goes on the bill; `reservationId` only on the finalized bill and only while that line is on it | DONE | `__tests__/wp1-ops.test.tsx` |

## Web parity, phase 2: purchase and catalogue

All rows: mocked API, not run against the real backend or a phone. Paths, bodies and checks copied from the web pages `purchase.js`, `products.js` and the backend `modules/procurement/src/application/adjustments.ts` (parseSupplierAdjustment), `modules/catalogue/src/domain/catalogue.ts` (parseAssignments, parseBulkTax), `modules/procurement/src/application/orders.ts` (updateOrder). Texts are in `i18n-parts/wp2.json`.

| Feature | State | Test |
|---|---|---|
| 2.1 Supplier credit / debit notes: list and post (credit names a posted bill; debit names none; account 5040 or 6030 by type; tax only with the supplier GST document; IGST or CGST + SGST). Shown next to Purchase bills | DONE | `__tests__/wp2.test.tsx` |
| 2.2 Edit a draft purchase order (`PATCH /procurement/purchase-orders/:id` with If-Match); "Edit draft" on the order; refused for a non-draft | DONE | `__tests__/wp2.test.tsx` |
| 2.3 Discard a draft purchase bill | Already built before this work (`stk/PurchaseScreens.tsx` BillCard) | existing tests |
| 2.4 Price list assignments (`PUT /price-lists/:id/assignments`, "SCOPE:id" per line like the web) | DONE | `__tests__/wp2.test.tsx` |
| 2.5 Bulk HSN / tax update with preview (`POST /products/bulk-tax-update`) on the Products with no HSN screen | DONE | `__tests__/wp2.test.tsx` |

## Web parity, phase 3: accounts, GST and settings

All rows: mocked API, not run against the real backend or a phone. Copied from the web pages `compliance.js`, `finance-ops.js`, `settings.js`, `main.js` and the backend controllers. Texts are in `i18n-parts/wp3.json` (compliance labels in `i18n-parts/cmp.json`).

| Feature | State | Test |
|---|---|---|
| 3.1 Import a CSV bank statement with the column mapping (`POST /finance/bank-statements/import`) on the bank reconciliation screen | DONE | `__tests__/wp3.test.tsx` (mapping, path) |
| 3.2 Record a bank charge or interest from an unmatched statement line (`POST /finance/bank-lines/:id/entry`) | DONE | `__tests__/wp3.test.tsx` |
| 3.3 Download GSTR-1 as JSON or CSV (`GET /gst/gstr1/export`), saved and opened in the share sheet | DONE | `__tests__/wp3.test.tsx` (path) |
| 3.4 GSTR-2B match tab (`GET /gst/itc-reconciliation`) in Tax records. Importing the GSTR-2B file (`POST /gst/gstr2b/import`) was finished in phase 6 (6.2) | DONE | `__tests__/wp3.test.tsx`, `__tests__/wp6.test.tsx` |
| 3.5 Compliance settings: view and change (`GET/PUT /compliance/settings`, If-Match) | DONE | `__tests__/wp3.test.tsx` |
| 3.6 Reverse charge rules tab with switch on / off (`PATCH /rcm/rules/:id`). Adding a rule (`POST /rcm/rules`) was finished in phase 6 (6.4) | DONE | `__tests__/wp3.test.tsx`, `__tests__/wp6.test.tsx` |
| 3.7 Print template preview (`POST /settings/print-templates:preview`), shown as a PDF in the share sheet (the phone has no web view) | DONE | `__tests__/wp3.test.tsx` (path) |
| 3.8 "Sign-in seen" sent after every successful `/me`, best effort, like the web | DONE | full suite |

Note: the gap scan read the web's `api('METHOD', path)` calls. Calls made through page-local helpers (for example `post(...)` in `compliance.js`) were not read, so a few web features (such as adding an RCM rule and the GSTR-2B import) were found only while building. A second scan of those helpers is still to do.

## Web parity, phase 4: reports

All rows: mocked API, not run against the real backend or a phone. Copied from the web page `reports.js` (seasonalTab, builder, customTab, branchDashTab) and `modules/reporting/src/application/{seasons,views}.ts`. Texts are in `i18n-parts/wp4.json`.

| Feature | State | Test |
|---|---|---|
| 4.1 Branch dashboard for today (`GET /reports/dashboard/branch?branchId`): tiles, sales by hour, top products, notes; on the Branches report | DONE | `__tests__/wp4.test.tsx` |
| 4.2 Season months: view and change (`GET/PUT /reports/seasons`, If-Match), "CODE, Name, first, last" per line; needs `reports.financial` | DONE | `__tests__/wp4.test.tsx` |
| 4.3 New custom report from the server's dataset list (`GET /reports/custom/datasets`, `POST /reports/views`): columns, add up by, one filter, most rows, shared roles | DONE | `__tests__/wp4.test.tsx` |
| 4.4 Change (`PATCH /reports/views/:id`, If-Match) and delete (`DELETE`, after a confirm) of your own report; a shared one is only run | DONE | `__tests__/wp4.test.tsx` |

## Web parity, phase 5: AI

All rows: mocked API, not run against the real backend or a phone. Copied from the web pages `ai.js` and `ai-analytics.js`. Owner parts need `ai.governance.manage`, like the web. Texts are in `i18n-parts/wp5.json`.

| Feature | State | Test |
|---|---|---|
| 5.1 AI inbox: list, mark one read, mark all read (`/ai/inbox`); on the AI digest screen | DONE | `__tests__/wp5.test.tsx` |
| 5.2 AI settings: on / off, monthly calls, margin, cash, shop hours (`GET/PUT /ai/settings`, If-Match); on AI governance | DONE | `__tests__/wp5.test.tsx` |
| 5.3 Search aliases: counts, add, switch on / off with the version (`/ai/search/aliases`); on AI governance. The web's product search box on that tab is not repeated here | DONE | `__tests__/wp5.test.tsx` |
| 5.4 Campaign drafts and a campaign message from the assistant (`GET /ai/campaigns/drafts`, `POST /ai/recommendations/campaign-message`) | NOT BUILT | - |
| 5.5 Weather: branch locations, rules, fetch now (`/ai/weather/locations`, `/rules`, `/refresh`); on the weather screen | DONE | `__tests__/wp5.test.tsx` |
| 5.6 Agro knowledge CSV import: checked first (nothing saved), then imported as drafts (`POST /ai/agro/knowledge/import`); on advisory | DONE | `__tests__/wp5.test.tsx` (logic only; the file picker is not exercised) |
| 5.7 Crop requirement factors: list, add, change (expectedVersion), remove (`/ai/crops/factors`); on the crop map | DONE | `__tests__/wp5.test.tsx` |
| 5.8 Ask the AI what to reorder: stock-out check first, a reorder recommendation only when it says RECOMMEND (`POST /ai/forecast/stockout`, `/ai/recommendations/reorder`); on forecast | DONE | `__tests__/wp5.test.tsx` |
| 5.9 OCR document review before confirm (`PUT /ai/ocr/documents/:id/review`) | NOT BUILT | - |

## Web parity, phase 6: GST and TDS

All rows: mocked API, not run against the real backend or a phone. Copied from the web page `compliance.js` (itcTab, blocksTab, rcmTab, tdsTab); field rules from `modules/compliance/src/application/itc.ts`, `rcm.ts`, `tds.ts`. All on the tax records hub. Texts are in `i18n-parts/wp6.json`.

| Feature | State | Test |
|---|---|---|
| 6.1 Input credit tab: the month's purchase bills (`GET /gst/itc-register`), claim or block one with a reason (`POST /gst/bills/:id/itc-decision`, `compliance.itc.manage`) | DONE | `__tests__/wp6.test.tsx` |
| 6.2 GSTR-2B import of the portal JSON or a CSV for the month, rows that could not be read are counted (`POST /gst/gstr2b/import`, up to 5 MB) | DONE | `__tests__/wp6.test.tsx` |
| 6.3 Block the input credit of a product or category (`POST /gst/itc-blocks`). The web lists categories from `/categories`, which the server does not have; the app uses `/product-categories` | DONE | `__tests__/wp6.test.tsx` |
| 6.4 Add a reverse charge rule: unregistered suppliers, one supplier, or a category (`POST /rcm/rules`). Suppliers from `/procurement/suppliers` (the web's `/suppliers` does not exist) | DONE | `__tests__/wp6.test.tsx` |
| 6.5 Add a TDS / TCS section (`PUT /tax/tds-config`) | DONE | `__tests__/wp6.test.tsx` |
| 6.6 Run TDS / TCS for the month, shown only while TDS is on (`POST /tax/tds/run`); TDS on / off in the compliance settings card (`PUT /compliance/settings`, `tdsEnabled`) | DONE | `__tests__/wp6.test.tsx`, `__tests__/wp3.test.tsx` |

## Web parity, phase 7: catalogue

All rows: mocked API, not run against the real backend or a phone. Copied from the web page `products.js` (io, composition and labels tabs); field rules from `modules/catalogue/src/application/import-export.ts` and `domain/catalogue.ts`. Texts are in `i18n-parts/wp7.json`.

| Feature | State | Test |
|---|---|---|
| 7.1 Download the products CSV (`GET /products/export`, `product.export`) and the import template (`GET /products/import/template`, `product.import`), handed to the share sheet; on the import history screen | DONE | `__tests__/wp7.test.tsx` |
| 7.2 Product import: pick a CSV or an .xlsx file, check it (`POST /products/import`, nothing saved), errors per row and column, then import all or nothing / valid rows only (`POST /products/import/:job/commit`), download the report | DONE | `__tests__/wp7.test.tsx` (the file picker is mocked) |
| 7.3 Edit a product's composition as "name, percentage, formulation" lines checked against the ingredient master (`GET /ingredients`, `PUT /products/:id/composition`); add an ingredient, banned with a reason only with `product.regulated` (`POST /ingredients`); on product more, composition tab | DONE | `__tests__/wp7.test.tsx` |
| 7.4 Label sheet: "code, copies" lines, codes found like the web, label data from `GET /labels`, made into a PDF and shared; on the products list. The barcode is printed as its digits, not as bars (the web draws bars) | DONE | `__tests__/wp7.test.tsx` |

## Web parity, phase 8: agri compliance

All rows: mocked API, not run against the real backend or a phone. Copied from the web page `compliance-agri.js`: every add / run dialog and every step dialog, field for field. The web form checks only required fields, real dates, months and numbers; the app checks the same and the server decides the rest. Forms are defined in `src/features/compliance/cmp-forms.ts` and drawn by `CmpForm.tsx` inside the existing hubs. Texts are in `i18n-parts/wp8.json`.

Found by the third scan (method-aware; it also reads the web's `post(C('...'))` calls), which the first two scans missed.

| Feature | State | Test |
|---|---|---|
| 8.1 Licences hub: add a product registration, a dealer authorisation (manufacturer / brand lists), a vault document, a restriction (global list only with `compliance.restricted.global`); "check expiries now" (`POST /compliance/alerts/run`) | DONE | `__tests__/wp8.test.tsx` |
| 8.2 Audit pack for a month (`POST /compliance/audit-pack`): the ZIP from the answer is saved and handed to the share sheet | DONE | `__tests__/wp8.test.tsx` |
| 8.3 Affected stock of restricted ingredients (`GET /compliance/restricted-ingredients/impact`, its `products` list; the web reads `items` / `rows` and shows nothing) | DONE | `__tests__/wp8.test.tsx` |
| 8.4 Report templates: list with the newest version, add, approve the draft (`compliance.reports.approve`), generate for dates | DONE | `__tests__/wp8.test.tsx` |
| 8.5 Registers: add a seed lot for a batch | DONE | `__tests__/wp8.test.tsx` |
| 8.6 Safety hub: open a recall (optional batch scope), quarantine its stock, close with a note; quarantine a batch, release (`compliance.quarantine.approve`) or dispose; log a case, triage, escalate, close; report an incident; take a sample, record a result or custody; record an authenticity check | DONE | `__tests__/wp8.test.tsx` |
| 8.7 Rules: add a rule (condition must be JSON), every version listed with test / submit / approve / activate / retire by status and permission | DONE | `__tests__/wp8.test.tsx` |
| 8.8 Batch trace: pick a batch, receipts, sales, returns, totals and whether it agrees with the stock ledger (`GET /compliance/trace`) | DONE | `__tests__/wp8.test.tsx` |
| The web's "Open" on a recall shows the raw recall as JSON; not repeated in the app | NOT BUILT | - |

## Web parity, phase 9: finance, HR and settings

All rows: mocked API, not run against the real backend or a phone. Copied from the web pages `finance.js` (voucherEditor, setupTab, the GRNI check), `finance-ops.js` (expense form, budgetsTab), `hr.js` (leave types), `settings.js` (licences) and `customers.js` (statement). Texts are in `i18n-parts/wp9.json`.

| Feature | State | Test |
|---|---|---|
| 9a.1 Cost centres: add (code 2-20 capital letters, digits or dashes) and switch on / off with the version (`POST /finance/cost-centres`, `PATCH /finance/cost-centres/:id`, `finance.account.manage`); chart of accounts, cost centres tab | DONE | `__tests__/wp9.test.tsx` |
| 9a.2 Edit a draft voucher (`PUT /finance/vouchers/:id`, If-Match) and a draft expense (`PUT /finance/expenses/:id`, If-Match), in the same form as a new one; "Edit draft" on the detail of a DRAFT | DONE | `__tests__/wp9.test.tsx` (voucher on screen; expense through the shared form logic) |
| 9a.2 New budget: name, financial year, up to three income / expense accounts with a monthly amount spread over April to March (`POST /finance/budgets`, `finance.budget.manage`); periods and budgets, budgets tab. Month-by-month changes stay on the web, like the web dialog says | DONE | `__tests__/wp9.test.tsx` |
| 9a.3 New leave type (`POST /hr/leave-types`, `hr.leave.approve`); leave screen | DONE | `__tests__/wp9.test.tsx` |
| 9a.4 Agro licences of the branches: list, add, change with the version and record status (`GET/POST /licences`, `PATCH /licences/:id`, change with `org.licence.manage`); settings screen | DONE | `__tests__/wp9.test.tsx` |
| 9a.5 Customer statement as a PDF (`GET /customers/:id/statement.html` in the chosen language, made into a PDF and shared; `customer.ledger.view`); customer 360, share panel | DONE | `__tests__/wp9.test.tsx` |
| 9a.6 Unbilled receipts (GRNI): value received, billed, unbilled per receipt and whether the books agree (`GET /procurement/reports/grni`, `reports.purchase`); purchase reports | DONE | `__tests__/wp9.test.tsx` |

## Web parity, phase 10: AI

All rows: mocked API, not run against the real backend or a phone. Copied from the web pages `ai.js` (knowledge review, inbox, messages, risks), `ai-ocr.js`, `ai-staff.js` (training, shelf check) and `ai-analytics.js` (expansion). Components are in `src/features/ai/Parity10.tsx`. Texts are in `i18n-parts/wp10.json`.

| Feature | State | Test |
|---|---|---|
| 10.1 Agro knowledge entries: list (all statuses for an owner), new entry (kind, crop, names, stage, season, symptoms, texts, ingredients, dose, source and reference), and the steps by status: submit, approve, reject or retire with a reason (`GET/POST /ai/agro/knowledge`, `POST /ai/agro/knowledge/:id/:step`, `ai.governance.manage`); AI advisory | DONE | `__tests__/wp10.test.tsx` |
| 10.2 Run the daily AI scan now, with what ran or why it was skipped (`POST /ai/jobs/run`, `ai.governance.manage`); AI inbox | DONE | `__tests__/wp10.test.tsx` |
| 10.3 A prepared marketing text saved as a campaign message proposal for an approved campaign (`GET /ai/campaigns/drafts?status=APPROVED`, `POST /ai/recommendations/campaign-message`, needs `customer.view` and `crm.greeting.manage`); nothing is sent | DONE | `__tests__/wp10.test.tsx` |
| 10.4 Scanned documents list per kind; open one; correct the fields and bill lines (only changes are sent, `PUT /ai/ocr/documents/:id/review` with expectedVersion); for a supplier bill choose the supplier and the receipt line of each line and create the DRAFT bill (`POST /ai/ocr/documents/:id/confirm`); bill scan and label scan | DONE | `__tests__/wp10.test.tsx` |
| 10.5 Shelf check history with the number of differences; tap one to show it again (`GET /ai/shelf-check`) | DONE | `__tests__/wp10.test.tsx` |
| 10.6 Training texts: add and change (`POST /ai/training/items`, `PUT /ai/training/items/:id` with expectedVersion, `ai.governance.manage`); training, texts tab | DONE | `__tests__/wp10.test.tsx` |
| 10.7 Attach evidence (kind and number) to an open risk case (`POST /ai/risks/:id/evidence`) | DONE | `__tests__/wp10.test.tsx` |
| 10.8 Open a saved expansion scenario: its assumptions go back into the form with the result (`GET /ai/expansion/scenarios/:id`) | DONE | `__tests__/wp10.test.tsx` |

## Web parity, phase 11: downloads, finance reports, details and the customer leftovers

All rows: mocked API, not run against the real backend or a phone. Copied from the web pages `finance.js` (reports tab), `collections.js`, `compliance.js`, `reports.js`, `compliance-agri.js` and `customers.js`. Shared parts are in `src/features/accounts/Parity11.tsx`. Texts are in `i18n-parts/wp11.json`. Files are handed to the share sheet; the app keeps no copy.

| Feature | State | Test |
|---|---|---|
| 11.1 CSV of profit and loss, balance sheet, cash book, bank book (statements), day book and trial balance (accounts), general ledger (chart, ledger) - `GET /reports/<report>.csv` with the same filters | DONE | `__tests__/wp11.test.tsx` |
| 11.1 Statements: branch filter for P&L, balance sheet and books; P&L compared with the period before (`branchId`, `compare=true`), like the web reports tab | DONE | `__tests__/wp11.test.tsx` |
| 11.1 Two finance reports the scans missed (their paths sit in a map in the web): branch-wise profit by branch or cost centre (`GET /reports/profit-loss/by-branch`, with its CSV) and the control-account reconciliation (`GET /finance/reconciliation`) | DONE | `__tests__/wp11.test.tsx` |
| 11.2 CSV of the receivables aging (`GET /reports/receivables/aging.csv`), of write-offs (`GET /credit/write-offs/export.csv`) and of GSTR-3B (`GET /gst/gstr3b?format=csv`, the file comes in the answer) | DONE | `__tests__/wp11.test.tsx` (GSTR-3B through its helper) |
| 11.3 More reports as Excel (`format=xlsx`); the API client reads raw bytes (`as: 'bytes'`) | DONE | `__tests__/wp11.test.tsx` |
| 11.4 A frozen GST return opened in full: its payload (`GET /gst/snapshots/:id`) | DONE | `__tests__/wp11.test.tsx` |
| 11.5 A recall opened in full (`GET /compliance/recalls/:id`); like the web it shows the answer as it is | DONE | `__tests__/wp11.test.tsx` (shared detail button) |
| 11.6 An existing customer as guarantor: search by name or mobile, the customer itself left out, sent as `guarantorCustomerId` | DONE | `__tests__/wp11.test.tsx` |
| 11.7 Reorder at the counter from the purchase history: lines net of returns per product, cancelled bills left out; the counter opens with the customer and the quantities, and names any code not found or not for sale (`sales.pos.use`). In the web the hand-off is saved but its sales page never reads it; the app finishes it | DONE | `__tests__/wp11.test.tsx`, `__tests__/wp11-pos.test.tsx` |

## Web parity, phase 12: platform console and usage observability

All rows: mocked API, not run against the real backend or a phone. Copied from the web pages `platform.js`, `observability.js` and `reports.js` (platform dashboard). Screens are in `src/features/platform/`. Texts are in `i18n-parts/wp12.json`. Owner decision (19 November 2026): same permissions as the web.

| Feature | State | Test |
|---|---|---|
| 12.1 Home menu: a "Platform console" module shown only to roles `platform_admin` / `platform_support` (home cards and the bottom menu); the API still refuses everyone else | DONE | `__tests__/wp12.test.tsx`, `__tests__/home-modules.test.tsx` |
| 12.2 Franchises: list with search and status (`GET /platform/franchises`), new franchise with the web's checks (2-digit state code, GSTIN of the same state, published plan, admin contact) (`POST /platform/franchises`) | DONE | `__tests__/wp12.test.tsx` |
| 12.2 One franchise: details, day-one setup steps, entitlements, recent activity; suspend, reactivate (`POST :suspend` / `:reactivate`), retry setup (`POST :reprovision`) and change plan (`PUT /subscription`), each with a recorded reason of 10-500 characters | DONE | `__tests__/wp12.test.tsx` (suspend) |
| 12.3 Plans: list with versions, new plan (`GET/POST /platform/plans`). Adding and publishing a version stays an API task, as on the web | DONE | `__tests__/wp12.test.tsx` |
| 12.4 Platform audit trail with action and franchise filters (`GET /platform/audit`) | DONE | `__tests__/wp12.test.tsx` |
| 12.5 Platform dashboard: franchise counts, growth, plans in use, usage this month, set-up problems, newest franchises (`GET /platform/dashboard`) | DONE | `__tests__/wp12.test.tsx` |
| 12.6 Usage observability for a franchise admin (`identity.security.manage`): overview, users with filters, issues (`GET /observability/overview`); one user with signals, talking points, visit path and an AI briefing (`GET /observability/users/:id`, `/coaching`) | DONE | `__tests__/wp12.test.tsx` |
| 12.7 Usage observability across franchises for a platform operator (`GET /platform/observability/overview`, `/franchises/:id`) | DONE | `__tests__/wp12.test.tsx` |
| Limit: charts are simple bars, not the web's line charts | Limit | - |

## Web parity, phase 13: usage telemetry with an off switch

Mocked API, not run against the real backend. Copied from the web's `apps/web/src/telemetry.js`. Code in `src/telemetry/`. Texts in `i18n-parts/wp13.json`. Owner decision (19 November 2026): send the same events as the web, no personal or KYC data, and let the user switch it off.

| Feature | State | Test |
|---|---|---|
| 13.1 Screen opened (`PAGE_VIEW`), slow to appear over 2.5 s (`SLOW`), named actions (`ACTION`) and script errors (`ERROR`, at most ten a minute) sent to `POST /observability/events` as `MOBILE`, in batches of up to 50 every 8 seconds and when the app goes to the background. Each batch has an Idempotency-Key | DONE | `__tests__/wp13.test.tsx` |
| 13.1 What is sent: the screen name only (no id, no query), a duration, a short error text and a random visit id. User and franchise come from the token. Nothing typed by the user is sent. Stops by itself after five failed sends in a row. Never sent for a platform operator | DONE | `__tests__/wp13.test.tsx` |
| 13.2 Off switch on the profile card (with the language): on by default like the web; off stops at once, drops what was waiting and is remembered on the phone | DONE | `__tests__/wp13.test.tsx` |
| Limit: the time to appear is measured until the screen's first frame has been drawn, not until its data has loaded as on the web | Limit | - |
| Limit: no screen calls `trackAction` yet; the web also uses it nowhere today | Limit | - |

## Web parity, phase 14: offline billing (journal and sync)

All rows: mocked API and mocked phone storage, not run against the real backend or a phone. Copied from the web's `apps/web/src/offline/` (`journal.js`, `sync.js`, `store.js`, `grant.js`) and the server's `apps/api/src/sync.controller.ts` and `sync-appliers.ts`. Code in `src/features/offline/`. Texts in `i18n-parts/wp14.json`. Owner decision (19 November 2026): like the web, an offline journal and sync.

Note: on the web this is a library that no page uses yet (only its unit tests call it). The app wires it to the counter.

| Feature | State | Test |
|---|---|---|
| 14.1 Journal: a bill is written first, with its own id (`<device>-<uuid>`) and a provisional number (`OFF-XXXX-00001`); states PENDING, SENDING, APPLIED, CONFLICT, REJECTED; booked bills older than 30 days are pruned | DONE | `__tests__/wp14.test.tsx` |
| 14.1 Kept in the phone's secure storage (Android Keystore / iOS Keychain), cut into parts, one journal per signed-in user, so one person's bills are never sent as another's | DONE | `__tests__/wp14.test.tsx` |
| 14.2 Sync (`POST /sync/push`, `/sync/status`): in order, in batches of 50, only the server's answer is believed; after a crash the server is asked about bills left SENDING; an app too old (`UPGRADE_REQUIRED`) keeps the bills waiting and says to update. Runs every 30 s while signed in (backoff 5 s doubling to 15 min), when the app comes back, and by "Send now" | DONE | `__tests__/wp14.test.tsx` |
| 14.3 Prepare for offline: the server's offline grant (`POST /sync/offline-grant`) and the product list (`GET /sync/pull?entity=products`, only the changes after the first time) | DONE | `__tests__/wp14.test.tsx` |
| 14.4 Counter without network: branches, warehouses and payment modes from the last online visit, product search from the kept list, an estimate (price x quantity less discounts, before tax) and "Save bill offline" with the online bill body. Not offered after an online attempt whose answer was lost (that bill is retried online with the same key, never saved twice) | DONE | `__tests__/wp14.test.tsx` |
| 14.5 Offline bills screen (Operations): ready or not and until when, products kept, waiting and for-review counts, each bill with its state, the invoice number and total the server gave, or the reason it was refused or sent for review | DONE | `__tests__/wp14.test.tsx` |
| Limit: the grant's Ed25519 signature is not checked on the phone (React Native has no Ed25519 here); the phone checks the device and the expiry. The server checks everything again when the bills arrive | Limit | - |
| Limit: the web's PIN-based encryption (`crypto.js`) is replaced by the phone's secure storage; no PIN is asked | Limit | - |
| Limit: the server prices an offline bill when it arrives; tax is not on the phone. A walk-in bill paid less than the server's total, or a credit bill over the limit, becomes a conflict that someone with `integration.sync.manage` settles on the offline sync desk (phase 21), not on the phone that sent it | Limit | - |
| Limit: only sales are saved offline; a new customer (`CUSTOMER_CREATE`, which the server also accepts), held bills, returns and reservations need the network | Limit | - |

## Web parity, phase 15: the 22 scheduled languages of India

Copied from the web's `apps/web/src/i18n-data.js` (language list, shell texts) and `apps/web/src/i18n/<lang>.js` (phrases). The web says its own phrase files are machine translation plus hand-written phrases, to be reviewed by a native speaker. Generator: `scripts/gen-langs.mjs`; hand-written core texts: `i18n-parts/langs-core.json`. Owner decision (19 November 2026): the developer translates now; a native speaker checks later.

| Feature | State | Test |
|---|---|---|
| 15.1 English and all 22 languages in the language picker (the web's order, each named in its own script). Hindi and Marathi are first and complete; the other 20 open with "+20". The phone's language is used at first start when it is one of them | DONE | `__tests__/wp15.test.tsx` |
| 15.2 Every app text whose English matches a web phrase (placeholders mapped both ways; a translation that would lose a figure is skipped) | DONE | `__tests__/wp15.test.tsx` |
| 15.3 Core texts written by hand (sign-in, home, menu module names, common buttons, the main errors, the usage switch) in 15 languages: bn, te, ta, ur, gu, kn, ml, or, pa, as, ne, kok, mai, doi, sa | DONE | `__tests__/wp15.test.tsx` |
| 15.4 Everything not translated shows in English, never blank; the picker says how much of the app is in the chosen language and that a native check is pending | DONE | `__tests__/wp15.test.tsx` |
| Coverage of the app's 6292 texts (after phase 23, from web commit 94a0617): bn 29%, te 29%, ta 29%, ur 29%, gu 29%, kn 29%, ml 29%, or 29%, pa 29%, as 29%, mai 29%, sat 28%, ks 28%, ne 29%, sd 28%, kok 29%, doi 29%, mni 29%, brx 28%, sa 29%. New English texts are not translated until `scripts/gen-langs.mjs` runs again; `__tests__/wp15.test.tsx` fails when the files are out of date | Limit | - |
| Limit: NOT CHECKED by a native speaker, neither the web's phrases nor the hand-written core texts. The web's own note: Maithili, Dogri, Sindhi, Kashmiri and Sanskrit were drafted without a native reviewer; Bodo, Manipuri and Santali are only partly translated. Kashmiri, Sindhi, Bodo, Manipuri and Santali have no hand-written core texts here | Limit | - |
| Limit: Urdu and Kashmiri text shows in its script, but the screen layout is not mirrored right to left (React Native needs an app restart for that) | Limit | - |
| Note: the web phrase lookup `tw()` has only Hindi and Marathi, but no screen uses it any more, so nothing shows untranslated because of it | Note | - |

## Web parity, phase 16: setup changes of the web (commit 94a0617)

All rows: mocked API, not run against the real backend or a phone. Copied from the web's `pages/settings.js` and the server's `modules/org/src/application/{financial-years,payment-modes,print}.ts`. Texts in `i18n-parts/wp16.json`.

| Feature | State | Test |
|---|---|---|
| 16.1 Financial years: edit the dates of an open year nothing is booked in (`PUT /financial-years/:id`; a start or end fixed by the neighbouring year cannot be changed); delete the last year before it starts, with a recorded reason (`POST /financial-years/:id:delete`); the last year says why it cannot be deleted. Nothing is offered when the server does not say the year is unused | DONE | `__tests__/wp16.test.tsx` |
| 16.2 Print templates: delete after a confirm (documents still print with the standard layout) and add a deleted one back (`POST /settings/print-templates:delete`, `:restore`) | DONE | `__tests__/wp16.test.tsx` |
| 16.3 Payment modes: the linked ledger shown by code and name; link a ledger (assets and liabilities, cash and bank first, like the web); delete after a confirm and add a deleted one back (`POST /settings/payment-modes:delete`, `:restore`) | DONE | `__tests__/wp16.test.tsx` |

## Web parity, phase 17: customer corrections of the web (commit 94a0617)

All rows: mocked API, not run against the real backend or a phone. Copied from the web's `pages/customers.js` and `customers-lib.js`, and the server's `apps/api/src/{crm,agri}.controller.ts`. Code in `src/features/customers/Parity17.tsx`, shown in the customer's sections and panels. Texts in `i18n-parts/wp17.json`.

| Feature | State | Test |
|---|---|---|
| 17.1 Calls and visits: correct an entry (notes, crop issue, advice, with the reason; the original stays on record) and mark one as made in error with a reason (`PATCH /customers/:id/interactions/:iid`, `POST .../void`); a struck-out entry shows its reason | DONE | `__tests__/wp17.test.tsx` |
| 17.2 Service cases: update advice, source, reference and outcome (only filled boxes, with the version) and delete (struck out with a reason, never erased) (`PATCH /customers/:id/service-cases/:cid`, `POST .../void`) | DONE | `__tests__/wp17.test.tsx` |
| 17.3 KYC document details: type, number (only when typed) and expiry (`PATCH /customers/:id/documents/:docId`); the file itself does not change | DONE | `__tests__/wp17.test.tsx` |
| 17.4 Purchase plans: edit a draft (season, year, items as "item | qty | needed by" lines), delete a draft, close a confirmed plan (`PATCH`, `DELETE /customers/:id/purchase-plans/:planId`, `POST .../status`) | DONE | `__tests__/wp17.test.tsx` |
| 17.5 Total land: "Add land details" records a "Main plot"; "Edit total land" changes the area and unit of the only plot (`POST /customers/:id/plots`, `PATCH .../plots/:plotId` with the version); several plots are changed one by one | DONE | `__tests__/wp17.test.tsx` |
| 17.6 Search, kind and date filters over calls and visits, and search and dates over the service cases (on the phone, the lists are already loaded) | DONE | `__tests__/wp17.test.tsx` |
| Land entered with a new registration, like the web: done in phase 22 | DONE | `__tests__/wp22.test.tsx` |

## Web parity, phase 18: retire a consent purpose (web commit 94a0617)

Mocked API, not run against the real backend or a phone. Copied from the web's `pages/crm-admin.js` (consent purposes) and `pages/customers.js`. Texts in `i18n-parts/wp18.json`.

| Feature | State | Test |
|---|---|---|
| 18.1 Consent purposes show Active or Retired; Retire (after a confirm) or Reactivate a purpose (`POST /crm/consent/purposes/:code/status`, `INACTIVE` / `ACTIVE`); the three built-in purposes (transactional, promotional, data advisory) have no button, like the web | DONE | `__tests__/wp18.test.tsx` |
| 18.2 A customer's consent list asks only for active purposes; consents already given stay in the history | DONE | `__tests__/wp18.test.tsx` |

## Web parity, phase 19: the assistant's guarded changes (web commit 94a0617)

Mocked API, not run against the real backend or a phone. Copied from the web's `assistant.js` and `assistant-confirm.js` (WP-I17, ACR-010) and the server's `GET /assistant/capabilities`. Texts in `i18n-parts/wp19.json`.

| Feature | State | Test |
|---|---|---|
| 19.1 Before the assistant even proposes a change (add a customer, record a payment) it asks the server whether changes through the assistant are allowed (`GET /assistant/capabilities`, `chatWrites`); an error or no clear yes means no, and nothing is proposed or sent | DONE | `__tests__/wp19.test.tsx` |
| 19.2 While a change waits for the Yes button, typed words never confirm it: only an exact "no" / "nahi" / "cancel" (and the Hindi and Marathi words of the web's list) cancels; any other reply leaves it waiting and says to use the buttons | DONE | `__tests__/wp19.test.tsx` |
| Note: the app already ran a change only from the Yes button of the change being shown, once; that part needed no change | DONE | `__tests__/ai-screens.test.tsx` |
| The streamed answer (`POST /assistant/chat/stream`): done in phase 23 | DONE | `__tests__/wp23.test.tsx` |

## Web parity, phase 1: daily shop work

All rows: mocked API, not run against the real backend or a phone. Paths, bodies, checks and permissions were copied from the web pages `customers.js`, `collections.js`, `sales.js` and the backend `apps/api/src/{crm,crm-admin,collections,sales,inventory}.controller.ts` with `modules/customer`, `modules/credit` (parsers). The plan is `docs/WEB-PARITY-PLAN.md`. Texts are in `i18n-parts/wp1.json` (English, Hindi, Marathi).

| Feature | State | Test |
|---|---|---|
| 1.1 Open CRM tasks of a customer, mark done (`GET /crm/tasks?customerId&status=OPEN`, `POST /crm/tasks/:id/done`) | DONE | `__tests__/wp1-customer.test.tsx` |
| 1.2 Complaint assign to a person (`POST /complaints/:id/assign`) and supplier claim with a reference of 1 to 80 letters (`POST /complaints/:id/claim`), only while the ticket can still be worked | DONE | `__tests__/wp1-ops.test.tsx` |
| 1.3 Inputs applied: list, record (blank fields left out like the web), verify (`/customers/:id/applications`) | DONE | `__tests__/wp1-customer.test.tsx` |
| 1.4 Guarantors: list, add someone who is not a customer (name, mobile 6-9 start, relationship), remove. Picking an existing customer as guarantor is not built yet | PARTIAL | `__tests__/wp1-customer.test.tsx` |
| 1.5 KYC files: upload PDF/JPEG/PNG up to 2 MB as base64, download through the share sheet, remove after a confirm step | DONE | `__tests__/wp1-customer.test.tsx` |
| 1.6 Loyalty points history (`GET /customers/:id/loyalty/ledger`) | DONE | `__tests__/wp1-customer.test.tsx` |
| 1.7 Share the statement: language, link days 1 to 90, WhatsApp send; shows the link | DONE | `__tests__/wp1-customer.test.tsx` |
| 1.8 New household with the customer as SELF, decision maker and payer (`POST /crm/households`) | DONE | `__tests__/wp1-customer.test.tsx` |
| 1.9 Purchase history with season and year filter (`GET /customers/:id/purchases`). The web's "Reorder at the counter" button is not built yet | PARTIAL | `__tests__/wp1-customer.test.tsx` |
| 1.10 Credit / debit adjustments: list and post, account list per type, one key per form (collections desk, Adjustments tab) | DONE | `__tests__/wp1-ops.test.tsx` |
| 1.11 Sell reserved stock: active, unexpired reservations of the bill's branch; the reserved line goes on the bill; `reservationId` only on the finalized bill and only while that line is on it | DONE | `__tests__/wp1-ops.test.tsx` |

## Web parity, phase 10: AI

All rows: mocked API, not run against the real backend or a phone. Copied from the web pages `ai.js` (knowledge review, inbox, messages, risks), `ai-ocr.js`, `ai-staff.js` (training, shelf check) and `ai-analytics.js` (expansion). Components are in `src/features/ai/Parity10.tsx`. Texts are in `i18n-parts/wp10.json`.

| Feature | State | Test |
|---|---|---|
| 10.1 Agro knowledge entries: list (all statuses for an owner), new entry (kind, crop, names, stage, season, symptoms, texts, ingredients, dose, source and reference), and the steps by status: submit, approve, reject or retire with a reason (`GET/POST /ai/agro/knowledge`, `POST /ai/agro/knowledge/:id/:step`, `ai.governance.manage`); AI advisory | DONE | `__tests__/wp10.test.tsx` |
| 10.2 Run the daily AI scan now, with what ran or why it was skipped (`POST /ai/jobs/run`, `ai.governance.manage`); AI inbox | DONE | `__tests__/wp10.test.tsx` |
| 10.3 A prepared marketing text saved as a campaign message proposal for an approved campaign (`GET /ai/campaigns/drafts?status=APPROVED`, `POST /ai/recommendations/campaign-message`, needs `customer.view` and `crm.greeting.manage`); nothing is sent | DONE | `__tests__/wp10.test.tsx` |
| 10.4 Scanned documents list per kind; open one; correct the fields and bill lines (only changes are sent, `PUT /ai/ocr/documents/:id/review` with expectedVersion); for a supplier bill choose the supplier and the receipt line of each line and create the DRAFT bill (`POST /ai/ocr/documents/:id/confirm`); bill scan and label scan | DONE | `__tests__/wp10.test.tsx` |
| 10.5 Shelf check history with the number of differences; tap one to show it again (`GET /ai/shelf-check`) | DONE | `__tests__/wp10.test.tsx` |
| 10.6 Training texts: add and change (`POST /ai/training/items`, `PUT /ai/training/items/:id` with expectedVersion, `ai.governance.manage`); training, texts tab | DONE | `__tests__/wp10.test.tsx` |
| 10.7 Attach evidence (kind and number) to an open risk case (`POST /ai/risks/:id/evidence`) | DONE | `__tests__/wp10.test.tsx` |
| 10.8 Open a saved expansion scenario: its assumptions go back into the form with the result (`GET /ai/expansion/scenarios/:id`) | DONE | `__tests__/wp10.test.tsx` |

## Web parity, phase 12: platform console and usage observability

All rows: mocked API, not run against the real backend or a phone. Copied from the web pages `platform.js`, `observability.js` and `reports.js` (platform dashboard). Screens are in `src/features/platform/`. Texts are in `i18n-parts/wp12.json`. Owner decision (19 November 2026): same permissions as the web.

| Feature | State | Test |
|---|---|---|
| 12.1 Home menu: a "Platform console" module shown only to roles `platform_admin` / `platform_support` (home cards and the bottom menu); the API still refuses everyone else | DONE | `__tests__/wp12.test.tsx`, `__tests__/home-modules.test.tsx` |
| 12.2 Franchises: list with search and status (`GET /platform/franchises`), new franchise with the web's checks (2-digit state code, GSTIN of the same state, published plan, admin contact) (`POST /platform/franchises`) | DONE | `__tests__/wp12.test.tsx` |
| 12.2 One franchise: details, day-one setup steps, entitlements, recent activity; suspend, reactivate (`POST :suspend` / `:reactivate`), retry setup (`POST :reprovision`) and change plan (`PUT /subscription`), each with a recorded reason of 10-500 characters | DONE | `__tests__/wp12.test.tsx` (suspend) |
| 12.3 Plans: list with versions, new plan (`GET/POST /platform/plans`). Adding and publishing a version stays an API task, as on the web | DONE | `__tests__/wp12.test.tsx` |
| 12.4 Platform audit trail with action and franchise filters (`GET /platform/audit`) | DONE | `__tests__/wp12.test.tsx` |
| 12.5 Platform dashboard: franchise counts, growth, plans in use, usage this month, set-up problems, newest franchises (`GET /platform/dashboard`) | DONE | `__tests__/wp12.test.tsx` |
| 12.6 Usage observability for a franchise admin (`identity.security.manage`): overview, users with filters, issues (`GET /observability/overview`); one user with signals, talking points, visit path and an AI briefing (`GET /observability/users/:id`, `/coaching`) | DONE | `__tests__/wp12.test.tsx` |
| 12.7 Usage observability across franchises for a platform operator (`GET /platform/observability/overview`, `/franchises/:id`) | DONE | `__tests__/wp12.test.tsx` |
| Limit: charts are simple bars, not the web's line charts | Limit | - |

## Web parity, phase 13: usage telemetry with an off switch

Mocked API, not run against the real backend. Copied from the web's `apps/web/src/telemetry.js`. Code in `src/telemetry/`. Texts in `i18n-parts/wp13.json`. Owner decision (19 November 2026): send the same events as the web, no personal or KYC data, and let the user switch it off.

| Feature | State | Test |
|---|---|---|
| 13.1 Screen opened (`PAGE_VIEW`), slow to appear over 2.5 s (`SLOW`), named actions (`ACTION`) and script errors (`ERROR`, at most ten a minute) sent to `POST /observability/events` as `MOBILE`, in batches of up to 50 every 8 seconds and when the app goes to the background. Each batch has an Idempotency-Key | DONE | `__tests__/wp13.test.tsx` |
| 13.1 What is sent: the screen name only (no id, no query), a duration, a short error text and a random visit id. User and franchise come from the token. Nothing typed by the user is sent. Stops by itself after five failed sends in a row. Never sent for a platform operator | DONE | `__tests__/wp13.test.tsx` |
| 13.2 Off switch on the profile card (with the language): on by default like the web; off stops at once, drops what was waiting and is remembered on the phone | DONE | `__tests__/wp13.test.tsx` |
| Limit: the time to appear is measured until the screen's first frame has been drawn, not until its data has loaded as on the web | Limit | - |
| Limit: no screen calls `trackAction` yet; the web also uses it nowhere today | Limit | - |

## Web parity, phase 14: offline billing (journal and sync)

All rows: mocked API and mocked phone storage, not run against the real backend or a phone. Copied from the web's `apps/web/src/offline/` (`journal.js`, `sync.js`, `store.js`, `grant.js`) and the server's `apps/api/src/sync.controller.ts` and `sync-appliers.ts`. Code in `src/features/offline/`. Texts in `i18n-parts/wp14.json`. Owner decision (19 November 2026): like the web, an offline journal and sync.

Note: on the web this is a library that no page uses yet (only its unit tests call it). The app wires it to the counter.

| Feature | State | Test |
|---|---|---|
| 14.1 Journal: a bill is written first, with its own id (`<device>-<uuid>`) and a provisional number (`OFF-XXXX-00001`); states PENDING, SENDING, APPLIED, CONFLICT, REJECTED; booked bills older than 30 days are pruned | DONE | `__tests__/wp14.test.tsx` |
| 14.1 Kept in the phone's secure storage (Android Keystore / iOS Keychain), cut into parts, one journal per signed-in user, so one person's bills are never sent as another's | DONE | `__tests__/wp14.test.tsx` |
| 14.2 Sync (`POST /sync/push`, `/sync/status`): in order, in batches of 50, only the server's answer is believed; after a crash the server is asked about bills left SENDING; an app too old (`UPGRADE_REQUIRED`) keeps the bills waiting and says to update. Runs every 30 s while signed in (backoff 5 s doubling to 15 min), when the app comes back, and by "Send now" | DONE | `__tests__/wp14.test.tsx` |
| 14.3 Prepare for offline: the server's offline grant (`POST /sync/offline-grant`) and the product list (`GET /sync/pull?entity=products`, only the changes after the first time) | DONE | `__tests__/wp14.test.tsx` |
| 14.4 Counter without network: branches, warehouses and payment modes from the last online visit, product search from the kept list, an estimate (price x quantity less discounts, before tax) and "Save bill offline" with the online bill body. Not offered after an online attempt whose answer was lost (that bill is retried online with the same key, never saved twice) | DONE | `__tests__/wp14.test.tsx` |
| 14.5 Offline bills screen (Operations): ready or not and until when, products kept, waiting and for-review counts, each bill with its state, the invoice number and total the server gave, or the reason it was refused or sent for review | DONE | `__tests__/wp14.test.tsx` |
| Limit: the grant's Ed25519 signature is not checked on the phone (React Native has no Ed25519 here); the phone checks the device and the expiry. The server checks everything again when the bills arrive | Limit | - |
| Limit: the web's PIN-based encryption (`crypto.js`) is replaced by the phone's secure storage; no PIN is asked | Limit | - |
| Limit: the server prices an offline bill when it arrives; tax is not on the phone. A walk-in bill paid less than the server's total, or a credit bill over the limit, becomes a conflict that someone with `integration.sync.manage` settles on the offline sync desk (phase 21), not on the phone that sent it | Limit | - |
| Limit: only sales are saved offline; a new customer (`CUSTOMER_CREATE`, which the server also accepts), held bills, returns and reservations need the network | Limit | - |

## Web parity, phase 15: the 22 scheduled languages of India

Copied from the web's `apps/web/src/i18n-data.js` (language list, shell texts) and `apps/web/src/i18n/<lang>.js` (phrases). The web says its own phrase files are machine translation plus hand-written phrases, to be reviewed by a native speaker. Generator: `scripts/gen-langs.mjs`; hand-written core texts: `i18n-parts/langs-core.json`. Owner decision (19 November 2026): the developer translates now; a native speaker checks later.

| Feature | State | Test |
|---|---|---|
| 15.1 English and all 22 languages in the language picker (the web's order, each named in its own script). Hindi and Marathi are first and complete; the other 20 open with "+20". The phone's language is used at first start when it is one of them | DONE | `__tests__/wp15.test.tsx` |
| 15.2 Every app text whose English matches a web phrase (placeholders mapped both ways; a translation that would lose a figure is skipped) | DONE | `__tests__/wp15.test.tsx` |
| 15.3 Core texts written by hand (sign-in, home, menu module names, common buttons, the main errors, the usage switch) in 15 languages: bn, te, ta, ur, gu, kn, ml, or, pa, as, ne, kok, mai, doi, sa | DONE | `__tests__/wp15.test.tsx` |
| 15.4 Everything not translated shows in English, never blank; the picker says how much of the app is in the chosen language and that a native check is pending | DONE | `__tests__/wp15.test.tsx` |
| Coverage of the app's 6292 texts (after phase 23, from web commit 94a0617): bn 29%, te 29%, ta 29%, ur 29%, gu 29%, kn 29%, ml 29%, or 29%, pa 29%, as 29%, mai 29%, sat 28%, ks 28%, ne 29%, sd 28%, kok 29%, doi 29%, mni 29%, brx 28%, sa 29%. New English texts are not translated until `scripts/gen-langs.mjs` runs again; `__tests__/wp15.test.tsx` fails when the files are out of date | Limit | - |
| Limit: NOT CHECKED by a native speaker, neither the web's phrases nor the hand-written core texts. The web's own note: Maithili, Dogri, Sindhi, Kashmiri and Sanskrit were drafted without a native reviewer; Bodo, Manipuri and Santali are only partly translated. Kashmiri, Sindhi, Bodo, Manipuri and Santali have no hand-written core texts here | Limit | - |
| Limit: Urdu and Kashmiri text shows in its script, but the screen layout is not mirrored right to left (React Native needs an app restart for that) | Limit | - |
| Note: the web phrase lookup `tw()` has only Hindi and Marathi, but no screen uses it any more, so nothing shows untranslated because of it | Note | - |

## Web parity, phase 16: setup changes of the web (commit 94a0617)

All rows: mocked API, not run against the real backend or a phone. Copied from the web's `pages/settings.js` and the server's `modules/org/src/application/{financial-years,payment-modes,print}.ts`. Texts in `i18n-parts/wp16.json`.

| Feature | State | Test |
|---|---|---|
| 16.1 Financial years: edit the dates of an open year nothing is booked in (`PUT /financial-years/:id`; a start or end fixed by the neighbouring year cannot be changed); delete the last year before it starts, with a recorded reason (`POST /financial-years/:id:delete`); the last year says why it cannot be deleted. Nothing is offered when the server does not say the year is unused | DONE | `__tests__/wp16.test.tsx` |
| 16.2 Print templates: delete after a confirm (documents still print with the standard layout) and add a deleted one back (`POST /settings/print-templates:delete`, `:restore`) | DONE | `__tests__/wp16.test.tsx` |
| 16.3 Payment modes: the linked ledger shown by code and name; link a ledger (assets and liabilities, cash and bank first, like the web); delete after a confirm and add a deleted one back (`POST /settings/payment-modes:delete`, `:restore`) | DONE | `__tests__/wp16.test.tsx` |

## Web parity, phase 17: customer corrections of the web (commit 94a0617)

All rows: mocked API, not run against the real backend or a phone. Copied from the web's `pages/customers.js` and `customers-lib.js`, and the server's `apps/api/src/{crm,agri}.controller.ts`. Code in `src/features/customers/Parity17.tsx`, shown in the customer's sections and panels. Texts in `i18n-parts/wp17.json`.

| Feature | State | Test |
|---|---|---|
| 17.1 Calls and visits: correct an entry (notes, crop issue, advice, with the reason; the original stays on record) and mark one as made in error with a reason (`PATCH /customers/:id/interactions/:iid`, `POST .../void`); a struck-out entry shows its reason | DONE | `__tests__/wp17.test.tsx` |
| 17.2 Service cases: update advice, source, reference and outcome (only filled boxes, with the version) and delete (struck out with a reason, never erased) (`PATCH /customers/:id/service-cases/:cid`, `POST .../void`) | DONE | `__tests__/wp17.test.tsx` |
| 17.3 KYC document details: type, number (only when typed) and expiry (`PATCH /customers/:id/documents/:docId`); the file itself does not change | DONE | `__tests__/wp17.test.tsx` |
| 17.4 Purchase plans: edit a draft (season, year, items as "item | qty | needed by" lines), delete a draft, close a confirmed plan (`PATCH`, `DELETE /customers/:id/purchase-plans/:planId`, `POST .../status`) | DONE | `__tests__/wp17.test.tsx` |
| 17.5 Total land: "Add land details" records a "Main plot"; "Edit total land" changes the area and unit of the only plot (`POST /customers/:id/plots`, `PATCH .../plots/:plotId` with the version); several plots are changed one by one | DONE | `__tests__/wp17.test.tsx` |
| 17.6 Search, kind and date filters over calls and visits, and search and dates over the service cases (on the phone, the lists are already loaded) | DONE | `__tests__/wp17.test.tsx` |
| Land entered with a new registration, like the web: done in phase 22 | DONE | `__tests__/wp22.test.tsx` |

## Web parity, phase 18: retire a consent purpose (web commit 94a0617)

Mocked API, not run against the real backend or a phone. Copied from the web's `pages/crm-admin.js` (consent purposes) and `pages/customers.js`. Texts in `i18n-parts/wp18.json`.

| Feature | State | Test |
|---|---|---|
| 18.1 Consent purposes show Active or Retired; Retire (after a confirm) or Reactivate a purpose (`POST /crm/consent/purposes/:code/status`, `INACTIVE` / `ACTIVE`); the three built-in purposes (transactional, promotional, data advisory) have no button, like the web | DONE | `__tests__/wp18.test.tsx` |
| 18.2 A customer's consent list asks only for active purposes; consents already given stay in the history | DONE | `__tests__/wp18.test.tsx` |

## Web parity, phase 19: the assistant's guarded changes (web commit 94a0617)

Mocked API, not run against the real backend or a phone. Copied from the web's `assistant.js` and `assistant-confirm.js` (WP-I17, ACR-010) and the server's `GET /assistant/capabilities`. Texts in `i18n-parts/wp19.json`.

| Feature | State | Test |
|---|---|---|
| 19.1 Before the assistant even proposes a change (add a customer, record a payment) it asks the server whether changes through the assistant are allowed (`GET /assistant/capabilities`, `chatWrites`); an error or no clear yes means no, and nothing is proposed or sent | DONE | `__tests__/wp19.test.tsx` |
| 19.2 While a change waits for the Yes button, typed words never confirm it: only an exact "no" / "nahi" / "cancel" (and the Hindi and Marathi words of the web's list) cancels; any other reply leaves it waiting and says to use the buttons | DONE | `__tests__/wp19.test.tsx` |
| Note: the app already ran a change only from the Yes button of the change being shown, once; that part needed no change | DONE | `__tests__/ai-screens.test.tsx` |
| The streamed answer (`POST /assistant/chat/stream`): done in phase 23 | DONE | `__tests__/wp23.test.tsx` |

## Web parity, phase 2: purchase and catalogue

All rows: mocked API, not run against the real backend or a phone. Paths, bodies and checks copied from the web pages `purchase.js`, `products.js` and the backend `modules/procurement/src/application/adjustments.ts` (parseSupplierAdjustment), `modules/catalogue/src/domain/catalogue.ts` (parseAssignments, parseBulkTax), `modules/procurement/src/application/orders.ts` (updateOrder). Texts are in `i18n-parts/wp2.json`.

| Feature | State | Test |
|---|---|---|
| 2.1 Supplier credit / debit notes: list and post (credit names a posted bill; debit names none; account 5040 or 6030 by type; tax only with the supplier GST document; IGST or CGST + SGST). Shown next to Purchase bills | DONE | `__tests__/wp2.test.tsx` |
| 2.2 Edit a draft purchase order (`PATCH /procurement/purchase-orders/:id` with If-Match); "Edit draft" on the order; refused for a non-draft | DONE | `__tests__/wp2.test.tsx` |
| 2.3 Discard a draft purchase bill | Already built before this work (`stk/PurchaseScreens.tsx` BillCard) | existing tests |
| 2.4 Price list assignments (`PUT /price-lists/:id/assignments`, "SCOPE:id" per line like the web) | DONE | `__tests__/wp2.test.tsx` |
| 2.5 Bulk HSN / tax update with preview (`POST /products/bulk-tax-update`) on the Products with no HSN screen | DONE | `__tests__/wp2.test.tsx` |

## Web parity, phase 3: accounts, GST and settings

All rows: mocked API, not run against the real backend or a phone. Copied from the web pages `compliance.js`, `finance-ops.js`, `settings.js`, `main.js` and the backend controllers. Texts are in `i18n-parts/wp3.json` (compliance labels in `i18n-parts/cmp.json`).

| Feature | State | Test |
|---|---|---|
| 3.1 Import a CSV bank statement with the column mapping (`POST /finance/bank-statements/import`) on the bank reconciliation screen | DONE | `__tests__/wp3.test.tsx` (mapping, path) |
| 3.2 Record a bank charge or interest from an unmatched statement line (`POST /finance/bank-lines/:id/entry`) | DONE | `__tests__/wp3.test.tsx` |
| 3.3 Download GSTR-1 as JSON or CSV (`GET /gst/gstr1/export`), saved and opened in the share sheet | DONE | `__tests__/wp3.test.tsx` (path) |
| 3.4 GSTR-2B match tab (`GET /gst/itc-reconciliation`) in Tax records. Importing the GSTR-2B file (`POST /gst/gstr2b/import`) is NOT built | PARTIAL | `__tests__/wp3.test.tsx` |
| 3.5 Compliance settings: view and change (`GET/PUT /compliance/settings`, If-Match) | DONE | `__tests__/wp3.test.tsx` |
| 3.6 Reverse charge rules tab with switch on / off (`PATCH /rcm/rules/:id`). Adding a rule (`POST /rcm/rules`) is NOT built | PARTIAL | `__tests__/wp3.test.tsx` |
| 3.7 Print template preview (`POST /settings/print-templates:preview`), shown as a PDF in the share sheet (the phone has no web view) | DONE | `__tests__/wp3.test.tsx` (path) |
| 3.8 "Sign-in seen" sent after every successful `/me`, best effort, like the web | DONE | full suite |

Note: the gap scan read the web's `api('METHOD', path)` calls. Calls made through page-local helpers (for example `post(...)` in `compliance.js`) were not read, so a few web features (such as adding an RCM rule and the GSTR-2B import) were found only while building. A second scan of those helpers is still to do.

## Web parity, phase 4: reports

All rows: mocked API, not run against the real backend or a phone. Copied from the web page `reports.js` (seasonalTab, builder, customTab, branchDashTab) and `modules/reporting/src/application/{seasons,views}.ts`. Texts are in `i18n-parts/wp4.json`.

| Feature | State | Test |
|---|---|---|
| 4.1 Branch dashboard for today (`GET /reports/dashboard/branch?branchId`): tiles, sales by hour, top products, notes; on the Branches report | DONE | `__tests__/wp4.test.tsx` |
| 4.2 Season months: view and change (`GET/PUT /reports/seasons`, If-Match), "CODE, Name, first, last" per line; needs `reports.financial` | DONE | `__tests__/wp4.test.tsx` |
| 4.3 New custom report from the server's dataset list (`GET /reports/custom/datasets`, `POST /reports/views`): columns, add up by, one filter, most rows, shared roles | DONE | `__tests__/wp4.test.tsx` |
| 4.4 Change (`PATCH /reports/views/:id`, If-Match) and delete (`DELETE`, after a confirm) of your own report; a shared one is only run | DONE | `__tests__/wp4.test.tsx` |

## Web parity, phase 5: AI

All rows: mocked API, not run against the real backend or a phone. Copied from the web pages `ai.js` and `ai-analytics.js`. Owner parts need `ai.governance.manage`, like the web. Texts are in `i18n-parts/wp5.json`.

| Feature | State | Test |
|---|---|---|
| 5.1 AI inbox: list, mark one read, mark all read (`/ai/inbox`); on the AI digest screen | DONE | `__tests__/wp5.test.tsx` |
| 5.2 AI settings: on / off, monthly calls, margin, cash, shop hours (`GET/PUT /ai/settings`, If-Match); on AI governance | DONE | `__tests__/wp5.test.tsx` |
| 5.3 Search aliases: counts, add, switch on / off with the version (`/ai/search/aliases`); on AI governance. The web's product search box on that tab is not repeated here | DONE | `__tests__/wp5.test.tsx` |
| 5.4 Campaign drafts and a campaign message from the assistant (`GET /ai/campaigns/drafts`, `POST /ai/recommendations/campaign-message`) | NOT BUILT | - |
| 5.5 Weather: branch locations, rules, fetch now (`/ai/weather/locations`, `/rules`, `/refresh`); on the weather screen | DONE | `__tests__/wp5.test.tsx` |
| 5.6 Agro knowledge CSV import: checked first (nothing saved), then imported as drafts (`POST /ai/agro/knowledge/import`); on advisory | DONE | `__tests__/wp5.test.tsx` (logic only; the file picker is not exercised) |
| 5.7 Crop requirement factors: list, add, change (expectedVersion), remove (`/ai/crops/factors`); on the crop map | DONE | `__tests__/wp5.test.tsx` |
| 5.8 Ask the AI what to reorder: stock-out check first, a reorder recommendation only when it says RECOMMEND (`POST /ai/forecast/stockout`, `/ai/recommendations/reorder`); on forecast | DONE | `__tests__/wp5.test.tsx` |
| 5.9 OCR document review before confirm (`PUT /ai/ocr/documents/:id/review`) | NOT BUILT | - |

## Web parity, phase 6: GST and TDS

All rows: mocked API, not run against the real backend or a phone. Copied from the web page `compliance.js` (itcTab, blocksTab, rcmTab, tdsTab); field rules from `modules/compliance/src/application/itc.ts`, `rcm.ts`, `tds.ts`. All on the tax records hub. Texts are in `i18n-parts/wp6.json`.

| Feature | State | Test |
|---|---|---|
| 6.1 Input credit tab: the month's purchase bills (`GET /gst/itc-register`), claim or block one with a reason (`POST /gst/bills/:id/itc-decision`, `compliance.itc.manage`) | DONE | `__tests__/wp6.test.tsx` |
| 6.2 GSTR-2B import of the portal JSON or a CSV for the month, rows that could not be read are counted (`POST /gst/gstr2b/import`, up to 5 MB) | DONE | `__tests__/wp6.test.tsx` |
| 6.3 Block the input credit of a product or category (`POST /gst/itc-blocks`). The web lists categories from `/categories`, which the server does not have; the app uses `/product-categories` | DONE | `__tests__/wp6.test.tsx` |
| 6.4 Add a reverse charge rule: unregistered suppliers, one supplier, or a category (`POST /rcm/rules`). Suppliers from `/procurement/suppliers` (the web's `/suppliers` does not exist) | DONE | `__tests__/wp6.test.tsx` |
| 6.5 Add a TDS / TCS section (`PUT /tax/tds-config`) | DONE | `__tests__/wp6.test.tsx` |
| 6.6 Run TDS / TCS for the month, shown only while TDS is on (`POST /tax/tds/run`); TDS on / off in the compliance settings card (`PUT /compliance/settings`, `tdsEnabled`) | DONE | `__tests__/wp6.test.tsx`, `__tests__/wp3.test.tsx` |

## Web parity, phase 7: catalogue

All rows: mocked API, not run against the real backend or a phone. Copied from the web page `products.js` (io, composition and labels tabs); field rules from `modules/catalogue/src/application/import-export.ts` and `domain/catalogue.ts`. Texts are in `i18n-parts/wp7.json`.

| Feature | State | Test |
|---|---|---|
| 7.1 Download the products CSV (`GET /products/export`, `product.export`) and the import template (`GET /products/import/template`, `product.import`), handed to the share sheet; on the import history screen | DONE | `__tests__/wp7.test.tsx` |
| 7.2 Product import: pick a CSV or an .xlsx file, check it (`POST /products/import`, nothing saved), errors per row and column, then import all or nothing / valid rows only (`POST /products/import/:job/commit`), download the report | DONE | `__tests__/wp7.test.tsx` (the file picker is mocked) |
| 7.3 Edit a product's composition as "name, percentage, formulation" lines checked against the ingredient master (`GET /ingredients`, `PUT /products/:id/composition`); add an ingredient, banned with a reason only with `product.regulated` (`POST /ingredients`); on product more, composition tab | DONE | `__tests__/wp7.test.tsx` |
| 7.4 Label sheet: "code, copies" lines, codes found like the web, label data from `GET /labels`, made into a PDF and shared; on the products list. The barcode is printed as its digits, not as bars (the web draws bars) | DONE | `__tests__/wp7.test.tsx` |

## Web parity, phase 8: agri compliance

All rows: mocked API, not run against the real backend or a phone. Copied from the web page `compliance-agri.js`: every add / run dialog and every step dialog, field for field. The web form checks only required fields, real dates, months and numbers; the app checks the same and the server decides the rest. Forms are defined in `src/features/compliance/cmp-forms.ts` and drawn by `CmpForm.tsx` inside the existing hubs. Texts are in `i18n-parts/wp8.json`.

Found by the third scan (method-aware; it also reads the web's `post(C('...'))` calls), which the first two scans missed.

| Feature | State | Test |
|---|---|---|
| 8.1 Licences hub: add a product registration, a dealer authorisation (manufacturer / brand lists), a vault document, a restriction (global list only with `compliance.restricted.global`); "check expiries now" (`POST /compliance/alerts/run`) | DONE | `__tests__/wp8.test.tsx` |
| 8.2 Audit pack for a month (`POST /compliance/audit-pack`): the ZIP from the answer is saved and handed to the share sheet | DONE | `__tests__/wp8.test.tsx` |
| 8.3 Affected stock of restricted ingredients (`GET /compliance/restricted-ingredients/impact`, its `products` list; the web reads `items` / `rows` and shows nothing) | DONE | `__tests__/wp8.test.tsx` |
| 8.4 Report templates: list with the newest version, add, approve the draft (`compliance.reports.approve`), generate for dates | DONE | `__tests__/wp8.test.tsx` |
| 8.5 Registers: add a seed lot for a batch | DONE | `__tests__/wp8.test.tsx` |
| 8.6 Safety hub: open a recall (optional batch scope), quarantine its stock, close with a note; quarantine a batch, release (`compliance.quarantine.approve`) or dispose; log a case, triage, escalate, close; report an incident; take a sample, record a result or custody; record an authenticity check | DONE | `__tests__/wp8.test.tsx` |
| 8.7 Rules: add a rule (condition must be JSON), every version listed with test / submit / approve / activate / retire by status and permission | DONE | `__tests__/wp8.test.tsx` |
| 8.8 Batch trace: pick a batch, receipts, sales, returns, totals and whether it agrees with the stock ledger (`GET /compliance/trace`) | DONE | `__tests__/wp8.test.tsx` |
| The web's "Open" on a recall shows the raw recall as JSON; not repeated in the app | NOT BUILT | - |

## Web parity, phase 9: finance, HR and settings

All rows: mocked API, not run against the real backend or a phone. Copied from the web pages `finance.js` (voucherEditor, setupTab, the GRNI check), `finance-ops.js` (expense form, budgetsTab), `hr.js` (leave types), `settings.js` (licences) and `customers.js` (statement). Texts are in `i18n-parts/wp9.json`.

| Feature | State | Test |
|---|---|---|
| 9a.1 Cost centres: add (code 2-20 capital letters, digits or dashes) and switch on / off with the version (`POST /finance/cost-centres`, `PATCH /finance/cost-centres/:id`, `finance.account.manage`); chart of accounts, cost centres tab | DONE | `__tests__/wp9.test.tsx` |
| 9a.2 Edit a draft voucher (`PUT /finance/vouchers/:id`, If-Match) and a draft expense (`PUT /finance/expenses/:id`, If-Match), in the same form as a new one; "Edit draft" on the detail of a DRAFT | DONE | `__tests__/wp9.test.tsx` (voucher on screen; expense through the shared form logic) |
| 9a.2 New budget: name, financial year, up to three income / expense accounts with a monthly amount spread over April to March (`POST /finance/budgets`, `finance.budget.manage`); periods and budgets, budgets tab. Month-by-month changes stay on the web, like the web dialog says | DONE | `__tests__/wp9.test.tsx` |
| 9a.3 New leave type (`POST /hr/leave-types`, `hr.leave.approve`); leave screen | DONE | `__tests__/wp9.test.tsx` |
| 9a.4 Agro licences of the branches: list, add, change with the version and record status (`GET/POST /licences`, `PATCH /licences/:id`, change with `org.licence.manage`); settings screen | DONE | `__tests__/wp9.test.tsx` |
| 9a.5 Customer statement as a PDF (`GET /customers/:id/statement.html` in the chosen language, made into a PDF and shared; `customer.ledger.view`); customer 360, share panel | DONE | `__tests__/wp9.test.tsx` |
| 9a.6 Unbilled receipts (GRNI): value received, billed, unbilled per receipt and whether the books agree (`GET /procurement/reports/grni`, `reports.purchase`); purchase reports | DONE | `__tests__/wp9.test.tsx` |

## Phase 21: offline sync desk (not on the web)

Mocked API, not run against the real backend or a phone. The server has these routes (`apps/api/src/sync.controller.ts`, "for the people who look after devices", `integration.sync.manage`) but no web page uses them. Built because an offline bill the server could not book (phase 14) otherwise has no place where anyone can settle it. Screen `src/features/offline/SyncDeskScreen.tsx`, route `/sync-desk`, in the Administration menu. Texts in `i18n-parts/wp21.json`.

| Feature | State | Test |
|---|---|---|
| 21.1 Totals and every phone with its state (up to date, behind, not heard from, bills to decide, app too old), bills waiting on it and the oldest wait (`GET /sync/health`) | DONE | `__tests__/wp21.test.tsx` |
| 21.2 Bills to decide (open or decided): the reason, the bill's items and payments (`GET /sync/conflicts`, `/sync/conflicts/:id`); Retry books it again now in the resolver's name, and says so when the server still refuses; Discard drops it with a reason of 5 characters or more (`POST .../retry`, `.../discard`) | DONE | `__tests__/wp21.test.tsx` |
| 21.3 Operations refused for good (`GET /sync/failed-ops`) | DONE | `__tests__/wp21.test.tsx` |
| 21.4 Sync settings: oldest app version allowed, hours a phone may sell offline, bills per send (`GET/PUT /sync/settings` with the version) | DONE | `__tests__/wp21.test.tsx` |

## Web parity, phase 22: land with a new customer's registration

Mocked API, not run against the real backend or a phone. Copied from the web's `pages/customers.js` ("New customer: land & farm"). Code `src/features/customers/RegisterLand.tsx`, on the new-customer form. Texts in `i18n-parts/wp22.json`.

| Feature | State | Test |
|---|---|---|
| 22.1 The new-customer form has an optional land section (with `customer.farm`): land holding, unit, plot name, irrigation, and with `customer.crop` the primary crop and season; a farmer category (farmer, grower, kisan) asks for it, like the web | DONE | `__tests__/wp22.test.tsx` |
| 22.2 Saved after the customer is created: the first plot (`POST /customers/:id/plots`), then the crop plan on that plot for this year (`POST /customers/:id/crop-plans`); a failure never undoes the registration and says to add the land from the Farms section | DONE | `__tests__/wp22.test.tsx` |

## Web parity, phase 23: the assistant's answer streamed

Mocked API and mocked stream, not run against the real backend or a phone. Copied from the web's `assistant.js` and `api.js` (`apiStream`, `readSse`) and the server's `POST /assistant/chat/stream` (events `text`, `done`, `error`). Code: `src/api/sse.ts`, `stream` in `src/api/client.ts`, `askAssistant` in `src/features/ai/api.ts`.

| Feature | State | Test |
|---|---|---|
| 23.1 The answer shows word by word as the model writes it; the final `done` event replaces the preview and is the only answer used | DONE | `__tests__/wp23.test.tsx` |
| 23.2 Server-sent events read piece by piece (expo/fetch), with the same sign-in, renewal and Idempotency-Key as every call; a letter cut between two pieces (Hindi, Marathi) is decoded whole; an `error` event is shown as an error | DONE | `__tests__/wp23.test.tsx` |
| 23.3 A server or phone that cannot stream: the question is asked the ordinary way (`POST /assistant/chat`), and streaming is not tried again in that session, like the web | DONE | `__tests__/wp23.test.tsx` |
| Limit: tested with a mocked stream only; reading a live stream with expo/fetch on a real phone has not been tried | Limit | - |

## Phase 24: standard error and exception handling (found testing the running app, 20 November 2026)

Found by opening every menu screen of the running app on the emulator against the local mock server. Several screens broke while drawing when an answer lacked a field (`d.totals.netSales`, `g.summary.taxable`, a missing date, a missing amount), and with nothing to catch it the whole app went down. Texts in `i18n-parts/wp24.json`.

| Feature | State | Test |
|---|---|---|
| 24.1 Every screen of the app has its own error boundary (Expo Router `unstable_screenErrorBoundary` on the Stack, `src/ui/ScreenErrorBoundary.tsx`): a screen that breaks shows "This screen could not be shown" with Try again and Go back; the menu and the rest of the app keep working | DONE | `__tests__/wp24.test.tsx` |
| 24.2 One global handler (`src/errors/global.ts`) for errors nothing else caught (a button handler, a timer, a promise nobody waited for): kept in a short list for support (message only, cut to 200 characters, no personal data), sent with the usage report when it is on; the platform's own handling is kept | DONE | `__tests__/wp24.test.tsx` |
| 24.3 Values shown on screen never break it: a missing or broken amount, quantity or date shows "–" (`formatINR`, `formatQty`, `shortDate`, `fmtDate`); arithmetic (`dec`, `add`, ...) stays strict so a wrong amount is never hidden in a calculation | DONE | `__tests__/wp24.test.tsx` |
| 24.4 Bug fixed in 11 screens: `open?.id === row.id` was true for a row without an id while nothing was selected, and the next line then read a field of nothing (it broke the batches screen); now `open && open.id === row.id` | DONE | `__tests__/wp24.test.tsx` |
| 24.5 AI digest and risk register counts read safely (a missing count is 0) | DONE | `__tests__/wp24.test.tsx` (helpers), existing AI tests |
| Already in place: server errors become a translated message with a reference code and Retry on every screen (`src/api/errors.ts`, `StateView`, `Notice`); no network is its own "offline" state | DONE | existing tests |
| Seen on the emulator: the Reports screen now shows the error panel instead of stopping the app. Limit: about 78 menu screens are not yet walked on the emulator (the laptop ran out of memory); report in `Documents\AGRO360-Runtime-Errors-2026-11-20.pdf` | Limit | - |

## Web parity, phase 25: automatic day-end

Mocked API, not run against the real backend or a phone. Copied from the web's `sales.js` and the server's `GET/PUT /pos/day-end-schedules`, `POST /pos/day-end-schedules/:branchId/postpone`. Code: `src/features/pos/DayEndSchedulePanel.tsx`, `src/features/pos/dayend-schedule.ts`, shown on the shifts screen only with `pos.dayend`.

| Feature | State | Test |
|---|---|---|
| 25.1 Schedule per branch: on / off, closing time (HH:MM, India time), reminder minutes (0 to 240), close by itself or only remind; one Idempotency-Key per save | DONE (mocked client) | `__tests__/wp25.test.tsx` |
| 25.2 Postpone by 30 minutes or by 5 to 240 minutes; the reminder countdown notice (minutes left, past closing, held) | DONE (mocked client) | `__tests__/wp25.test.tsx` |
| 25.3 Closed days in the history say "Closed automatically" when the server marks the source AUTO | DONE (mocked client) | `__tests__/wp25.test.tsx` |
| 25.4 No `pos.dayend`: the schedule routes are not called; a failing schedule route never hides the shifts | DONE (mocked client) | `__tests__/wp25.test.tsx` |
| Limit: tested with a mocked API only. The notice is shown on the shifts screen, not as a banner on every screen. Hindi and Marathi need a native check | Limit | - |

## Web parity, phase 26: platform franchises without plans, with the owner's login

Mocked API, not run against the real backend or a phone. Copied from the web's `platform.js` and `platform.controller.ts` (web commits `abaeefd`, `542ac8f`, `e90cee5`). Code: `src/features/platform/PlatformScreens.tsx`, `src/features/platform/franchise-login.ts`.

| Feature | State | Test |
|---|---|---|
| 26.1 A new franchise no longer picks a plan; Location (city or district) is sent when written; the state starts at 27 and is shown with its name | DONE (mocked client) | `__tests__/wp26.test.tsx`, `__tests__/wp12.test.tsx` |
| 26.2 The reply of a new franchise carries the first admin's login: login id and one-time password shown once, Share both; a login that could not be made says why and shows no password | DONE (mocked client) | `__tests__/wp26.test.tsx` |
| 26.3 Owner login in the franchise list and detail: login id, badge (deactivated by the owner / owner set their own password / issued password in use / active) and the sentence the web shows | DONE (mocked client) | `__tests__/wp26.test.tsx` |
| 26.4 Show password (`GET /platform/franchises/:id/admin-login`) only while the issued password is in use; why it cannot be shown otherwise | DONE (mocked client) | `__tests__/wp26.test.tsx` |
| 26.5 Issue a new login (`POST ...:issue-admin-login`, only for an active or suspended franchise, asks first, one Idempotency-Key) | DONE (mocked client) | `__tests__/wp26.test.tsx` |
| 26.6 Activate the admin account (`POST ...:activate-admin`) when the owner switched their own account off | DONE (mocked client) | `__tests__/wp26.test.tsx` |
| 26.7 Edit a franchise (`PATCH`, version sent as If-Match; empty location, address and GSTIN go as null) | DONE (mocked client) | `__tests__/wp26.test.tsx` |
| 26.8 The plan change and the plan chips are gone from the franchise (the web removed them); the detail points to Access control (phase 34) | DONE | `__tests__/wp26.test.tsx` |
| Limits: the web's Copy button is Share on the phone (no clipboard package is installed). The state is typed as a 2-digit code with its name shown, not picked from a list. The Plans screen stays as the web still has it. Hindi and Marathi need a native check | Limit | - |

## Web parity, phase 27: observability with a chosen period

Mocked API, not run against the real backend or a phone. Copied from the web's `observability.js`. Code: `src/features/platform/obs-period.ts`, `PeriodBar` in `src/features/platform/ObservabilityScreens.tsx`.

| Feature | State | Test |
|---|---|---|
| 27.1 "Choose dates" next to Last 7 / 14 / 30 / 60 / 90 days on the franchise overview, the platform overview and one franchise: From and To (`YYYY-MM-DD`) | DONE (mocked client) | `__tests__/wp27.test.tsx` |
| 27.2 The web's checks: both dates, real dates, From not after To, nothing in the future, nothing older than the 90 days kept; a wrong range blocks the button and says why | DONE (mocked client) | `__tests__/wp27.test.tsx` |
| 27.3 A chosen range asks `GET /observability/overview?from&to`, `GET /platform/observability/overview?from&to`, `GET /platform/observability/franchises/:id?from&to` (no `days`); the franchise page shows "from to to" when the server answers with a range | DONE (mocked client) | `__tests__/wp27.test.tsx` |
| 27.4 One person's page only knows days, like the web: it keeps using the last chosen number of days | DONE (mocked client) | `__tests__/wp27.test.tsx` |
| Limits: dates are typed (no calendar picker; the web has a calendar). The web's quick choices "Today", "This month" and "Last month" are not built. Hindi and Marathi need a native check | Limit | - |

## Web parity, phase 28: where a sign-in came from

Mocked API, not run against the real backend or a phone. Copied from the web's `ui.js` (`place`), `account.js`, `users.js`, `security.js`. Code: `src/features/account/place.ts`, the account, user-security and security screens, `fetchUsers`.

| Feature | State | Test |
|---|---|---|
| 28.1 My sessions and one user's sessions show "Location: place · address masked-ip"; with an address but no place the place reads "Not available", with nothing recorded "-" | DONE (mocked client) | `__tests__/wp28.test.tsx` |
| 28.2 Security events show the place (with the masked address after it) and the user id as the franchise-prefixed reference (`userRef`, like `001-...`); older answers without it still show the short id | DONE (mocked client) | `__tests__/wp28.test.tsx`, `__tests__/adm-security.test.tsx` |
| 28.3 The users list asks for the newest first (`GET /users?order=newest`) | DONE (mocked client) | `__tests__/wp28.test.tsx` |
| Limits: the place comes from the server (it is off there until the operator sets a lookup service), so it can read "Not available". The web keeps the masked address only as hover text; the phone shows it in the line. Hindi and Marathi need a native check | Limit | - |

## Web parity, phase 29: delete and edit (documents, manufacturers, units, draft expenses, draft budgets)

Mocked API, not run against the real backend or a phone. Copied from the web's `documents.js`, `products.js`, `finance-ops.js` and `catalogue.controller.ts`. Code: `src/ui/ConfirmBox.tsx` (the phone's "Are you sure?"), `CatalogueScreens.tsx`, `DocumentsScreen.tsx`, `ExpensesScreen.tsx`, `ControlScreen.tsx`.

| Feature | State | Test |
|---|---|---|
| 29.1 Delete a document with every version (`DELETE /documents/:id`, `org.document.manage`): asks first, says the file and all versions go for good and that Deactivate keeps it | DONE (mocked client) | `__tests__/wp29.test.tsx` |
| 29.2 Edit a manufacturer (`PATCH /manufacturers/:id`, version as If-Match; contact, email, address) and delete one (`DELETE`, asks first; the button is off while brands use it) | DONE (mocked client) | `__tests__/wp29.test.tsx` |
| 29.3 Edit a unit (`PATCH /uoms/:id`: name, decimal places, Active; the code never changes) and delete one (`DELETE /uoms/:id`, asks first; the server refuses a unit that products use and the answer is shown) | DONE (mocked client) | `__tests__/wp29.test.tsx` |
| 29.4 Delete a draft expense (`DELETE /finance/expenses/:id`) and a draft budget with its lines (`DELETE /finance/budgets/:id`); only drafts show Delete | DONE (mocked client) | `__tests__/wp29.test.tsx` |
| Every delete sends one Idempotency-Key and nothing before the confirming button; Cancel sends nothing | DONE (mocked client) | `__tests__/wp29.test.tsx` |
| Limits: the web's unit delete is not disabled by the screen either (the server refuses a unit in use). The unit's Active tick sits in the edit form like the web. Hindi and Marathi need a native check | Limit | - |

## Web parity, phases 34 and 35: Access control (a franchise, and one person)

Mocked API, not run against the real backend or a phone. Copied from the web's `access.js`, `franchise-access.js`, `settings.js` and the platform and identity controllers (web commits `abaeefd`, `542ac8f`). One editor serves both: `src/features/access/AccessEditor.tsx` with the rules in `src/features/access/access-logic.ts` (the web's menu and page table, search, All / On / Off, save bar).

| Feature | State | Test |
|---|---|---|
| 34.1 Platform: Access control screen (platform menu): the franchises with a search, choose one, see its menus, pages and features, tick or untick them (a whole menu, a whole page or one feature), save with `PUT /platform/franchises/:id/access` `{permissions}` and one Idempotency-Key | DONE (mocked client) | `__tests__/wp34.test.tsx` |
| 34.2 A franchise nobody restricted yet shows "Not restricted yet: everything is on" and the note that saving turns the list on; the franchise detail opens this screen | DONE (mocked client) | `__tests__/wp34.test.tsx` |
| 35.1 Franchise admin: Access control screen (admin menu) for one person: the people newest first (`GET /users?order=newest`), the features of the franchise (`GET /permissions`), the person's access (`GET /users/:id/access`), save with `PUT /users/:id/access` `{permissions}` | DONE (mocked client) | `__tests__/wp34.test.tsx` |
| 35.2 Each feature says where it comes from (from the role / extra for this person / taken away); a feature is locked with the web's reason (full access, deactivated, you do not hold it so you cannot give or take it) | DONE (mocked client) | `__tests__/wp34.test.tsx` |
| The save bar shows how many were turned on and off; Discard puts everything back; a refused save keeps the change and shows the reference | DONE (mocked client) | `__tests__/wp34.test.tsx` |
| Limits: the screens appear in the home menu like the other screens; a person's own permission list comes from the sign-in (when it is not known the server decides). The web's two-column layout is a list then the editor below. Hindi and Marathi have the menu and page names; the other 19 languages show English. Language coverage numbers were recounted (28 to 29 percent for the added languages, the new texts are English there until phase 33) | Limit | - |

## Web parity, phase 36: the owner switches their own account off

Mocked API, not run against the real backend or a phone. Copied from the web's `account.js` and `security.controller.ts`. Code: the account screen (`src/features/account/AccountScreen.tsx`), `deactivateOwnAccount` in `src/features/account/api.ts`, the phone's confirmation box `src/ui/ConfirmBox.tsx`.

| Feature | State | Test |
|---|---|---|
| 36.1 "Deactivate my account" on the account screen, offered only to someone who holds `identity.role.manage` (a Franchise Admin), like the web | DONE (mocked client) | `__tests__/wp36.test.tsx` |
| 36.2 Three confirmations with the web's three messages; stopping at any one sends nothing and the next try starts again at the first | DONE (mocked client) | `__tests__/wp36.test.tsx` |
| 36.3 After the third: `POST /me/deactivate-account` `{confirmations: 3}` with one Idempotency-Key (a retry after a refusal uses the same key), "Your account is deactivated", sign-out after 900 ms | DONE (mocked client) | `__tests__/wp36.test.tsx` |
| Limit: tested with a mocked API only. When the platform switches the account on again the owner signs in with the same login id and password (phase 26 "Activate admin account"). Hindi and Marathi need a native check | Limit | - |

## Web parity, phase 37: staff list like the web (delete, designation, branch, search)

Mocked API, not run against the real backend or a phone. Copied from the web's `hr.js` and `hr.controller.ts`. Code: `src/features/staff/EmployeesScreen.tsx`.

| Feature | State | Test |
|---|---|---|
| 37.1 Delete an employee (`DELETE /hr/employees/:id`, `hr.employee.manage`): asks first with the web sentence (only an employee with no attendance, leave, salary or payslips can be deleted, otherwise use Exit), one Idempotency-Key, Cancel sends nothing, the server's refusal is shown with its reference | DONE (mocked client) | `__tests__/wp37.test.tsx` |
| 37.2 Search by name, code or designation (in any case) over the loaded staff, like the web; the search is no longer sent to the server | DONE (mocked client) | `__tests__/wp37.test.tsx` |
| 37.3 Designation filter from the loaded staff; branch filter (shown with more than one branch) sent as `branchId` | DONE (mocked client) | `__tests__/wp37.test.tsx` |
| Already built before, found while comparing: the profile shows the emergency contact; Exit with last working day and reason | DONE | `__tests__/stf-hr.test.tsx` |
| Limits: Delete is on the employee's profile (the web has it in the row). The list does not show a Bank column (the profile does). Hindi and Marathi need a native check | Limit | - |

## Web parity, phase 38: payroll runs like the web (cards, filters, edit and delete a draft)

Mocked API, not run against the real backend or a phone. Copied from the web's `hr-payroll.js` and `hr.controller.ts`. Code: `src/features/staff/PayrollScreen.tsx`.

| Feature | State | Test |
|---|---|---|
| 38.1 Cards over the list: payroll runs, employees paid, gross, net (added as decimals; a reversed run is left out), draft runs, runs to review | DONE (mocked client) | `__tests__/wp38.test.tsx` |
| 38.2 Search by run number, month or status; filters for status, month (YYYY-MM, checked) and branch (with more than one branch) | DONE (mocked client) | `__tests__/wp38.test.tsx` |
| 38.3 Edit a draft run's month (`PATCH /hr/payroll-runs/:id` `{period}`, one Idempotency-Key; says that drawn payslips are cleared) | DONE (mocked client) | `__tests__/wp38.test.tsx` |
| 38.4 Delete a draft run with its draft payslips (`DELETE /hr/payroll-runs/:id`): asks first with the web sentence, Cancel sends nothing, a refusal shows its reference; only a draft run has the buttons on, with the reason why not shown for the others; only with `hr.payroll.prepare` | DONE (mocked client) | `__tests__/wp38.test.tsx` |
| Already built before, found while comparing: no leave type yet is handled on the leave screen (the web's "no leave types" empty state) | DONE | `__tests__/wp38-leave.test.tsx` |
| Not for the app: the web's incentives "internal error" fix and "toasts at the top" are server and web layout changes | Not applicable | - |
| Limits: edit and delete are on each run's card (the web has them in the row menu). The run's branch name is not shown on the card. Hindi and Marathi need a native check | Limit | - |

## Web parity, phase 30: date rules

Mocked API, not run against the real backend or a phone. Copied from the web's `products.js`, `compliance-agri.js`, `inventory.js`, `finance.js`, `finance-ops.js`. The app checks first and the server checks again.

| Feature | State | Test |
|---|---|---|
| 30.1 Bulk tax update: the new mapping applies from today; a past or future date is refused | DONE (mocked client) | `__tests__/wp30.test.tsx`, `__tests__/wp2.test.tsx` |
| 30.2 Seed lot: test date not in the future, "Valid to" not before it; product registration: issue date not in the future, "Valid to" not before it (a future end is allowed); safety incident date and sample date not in the future (checked before sending, with the web's reasons) | DONE (the checks of each form are tested; the form screen itself is not rendered in the test) | `__tests__/wp30.test.tsx` |
| 30.3 Stock valuation "As on date" not in the future (refused on the field, nothing asked of the server) | DONE (mocked client) | `__tests__/wp30.test.tsx` |
| 30.4 Accounting export: From and To not in the future and From not after To; a voucher cannot be dated in the future (the opening balances date was already checked) | DONE (mocked client) | `__tests__/wp30.test.tsx` |
| Not applicable, found while comparing: the HSN summary, the TDS run and the tax records hub work on "this month" or "last month" (never a future month), the registers hub the same, the statements on preset periods, so there is no free From / To or month to restrict. The app's product form has no pack size or pack unit field | Not applicable | - |
| Limits: days are typed as YYYY-MM-DD (no calendar). The stock screens use the UTC day for "today" as before; the compliance, finance and observability checks use the India day. Hindi and Marathi need a native check | Limit | - |

## Web parity, phases 31 and 32: lists with search and filters, and Home taps that open them filtered

Mocked API, not run against the real backend or a phone. Copied from the web's `sales.js` (`paidKinds`, the invoice filters), `home.js` (the hand-off from the dashboard), `purchase.js`, `inventory.js`, `import-history.js`, `products.js`. Shared code: `src/features/lists/list-filter.ts` (the rules) and `src/features/lists/ListFilters.tsx` (search, status, Paid by, date range).

| Feature | State | Test |
|---|---|---|
| 31.1 Invoices: search by number, customer or amount; status; "Paid by" (cash / UPI, card, bank / on credit, the web's split: any credit part is credit, a UPI / card / bank tender is digital, the rest is cash, added as decimals); date range with From not after To | DONE (mocked client) | `__tests__/wp31.test.tsx` |
| 31.2 Purchase orders (search and date range, status stays the chips), receipts and bills (search, status, date range), expiry (search by product or batch, date range), import history (search by file name, status, date range, an applied import says it cannot be changed) | DONE (mocked client) | `__tests__/wp31.test.tsx` |
| 31.3 Products come newest first (`GET /products?sort=newest`) with the one search | DONE (the request is built; not asserted in a test) | - |
| 32.1 Home: each way customers paid, the latest bills, an expiring batch and the needs-attention rows are tappable and open the matching list already filtered (invoices by `paidBy` or `q`, the expiry list by product, purchase orders, complaints, reorder alerts) | DONE (mocked client) | `__tests__/wp31.test.tsx` |
| 33 Hindi and Marathi for every new text of phases 25 to 38: written by hand in each phase and checked by a script that every English key has a Hindi and a Marathi text (none missing). The 19 other languages show English for the new texts; their reported coverage was recounted | DONE for Hindi and Marathi; the 19 others Limit | `__tests__/wp15.test.tsx` |
| NOT built yet (phase 31): the same search, status and date filters on supplier payments, stock, stock adjustments, stock transfers and reorder; suppliers already have a search; the web's row meanings View / Edit / Delete for customers, orders, receipts (customer Delete makes inactive, order Delete cancels, receipt Delete reverses, an audit record says why it cannot change) are the actions the app already has on those screens, not a new menu; "Edit" of a checked import does not go back to the import screen. Home: the web's "customers who owe" and "biggest stock lines" widgets do not exist on the app's home, so they have no tap | Not built | - |
| Limits: lists filter the rows already loaded (up to 100 or 200, as the web does); dates are typed as YYYY-MM-DD. Hindi and Marathi need a native check | Limit | - |

## Web parity, phase 40: new permission codes

Mocked API, not run against the real backend or a phone. Copied from the web's migrations 0106 to 0114 and the route guards at web commit `1a5ce53` (31 December 2026).

| Feature | State | Test |
|---|---|---|
| 40.1 Compliance: each tab asks for its own `compliance.<tab>.view` (hub tabs, GSTR-1, GSTR-3B, HSN, input credit, settings) | DONE (mocked client) | `__tests__/wp40.test.tsx`, `__tests__/cmp-screens.test.tsx` |
| 40.2 Collections: cheques, write-offs, settlements, adjustments, promises and efficiency ask for their new view codes | DONE (mocked client) | `__tests__/wp40.test.tsx`, `__tests__/sal-collections.test.tsx` |
| 40.3 Stock adjustments and transfers: `inventory.adjust.view`, `inventory.transfer.view` | DONE (mocked client) | `__tests__/wp40.test.tsx` |
| 40.4 Brands and manufacturers: separate add, edit and delete codes instead of `product.brand.manage` | DONE (mocked client) | `__tests__/wp29.test.tsx`, `__tests__/stk-catalogue.test.tsx` |
| 40.5 Customer menu pages: complaints, villages, customer tools, engagement ask for their page code | DONE (mocked client) | `__tests__/cus-tools.test.tsx`, `__tests__/cus-engagement.test.tsx`, `__tests__/cus-villages.test.tsx`, `__tests__/complaints-followup.test.tsx` |
| Not built: the land fields of a new customer keep `customer.farm` (the web split it per field); platform observability codes are not changed (the screen is shown by role) | Limit | - |
| 40.6 Found while testing (1 January 2027): the accounting export filled "From" with 1 April of the calendar year, a future date from January to March. It now uses the start of the running financial year | DONE (mocked client) | `__tests__/fx-finance.test.tsx` |

## Web parity, phase 41: a bill's GST files, pesticide memo and SMS balance

Mocked API, not run against the real backend or a phone. Copied from the web's `sales.js`, `customers.js`, `sales.controller.ts` and `gst-documents.ts`.

| Feature | State | Test |
|---|---|---|
| 41.1 Pesticide sale memo of a finalized bill, printed or saved as PDF | DONE (mocked client) | `__tests__/wp41.test.tsx` |
| 41.2 E-invoice JSON and e-way bill JSON (distance 1 to 4000 km checked), shared as files | DONE (mocked client) | `__tests__/wp41.test.tsx` |
| 41.3 Portal numbers (IRN, acknowledgement, e-way bill) read and saved, each pair checked together | DONE (mocked client) | `__tests__/wp41.test.tsx` |
| 41.4 "SMS balance" on the customer's credit panel, asks first, shows why a message was not sent | DONE (mocked client) | `__tests__/wp41-sms.test.tsx` |
| Not built: gate pass print of a delivery challan (the app has no delivery challan screen at all) | Not built | - |

## Web parity, phase 43: choose the unpaid bills when paying a supplier

Mocked API, not run against the real backend or a phone. Copied from the web's `supplier-dues.js`, `purchase.js` and `supplierDues`.

| Feature | State | Test |
|---|---|---|
| 43.1 Pay a supplier lists the unpaid bills (date, days overdue, amount due) and any advance; ticking bills fills the amount and allocates to them (`GET /procurement/suppliers/:id/dues`, `allocations`) | DONE for the arithmetic; the list on the screen is not rendered in a test | `__tests__/wp43.test.ts` |

## Web parity, phase 44: reminders by hand, promise dates and the promise report

Mocked API, not run against the real backend or a phone. Copied from the web's `collections.js`, `promise-flows.js` and `collections.ts`.

| Feature | State | Test |
|---|---|---|
| 44.1 Credit reminders: everyone who owes, tick up to 100, send by WhatsApp or SMS, result with held back and owing nothing | DONE (mocked client) | `__tests__/wp44.test.tsx` |
| 44.2 Move a pending promise's date, with a future date, a reason and the date seen | DONE for the checks; the box is not rendered in a test | `__tests__/wp44.test.tsx` |
| 44.3 Promise report by customer or by staff member | Built, no test of its own | - |
| Not built: the web's payment reminder popup, "promise from the counter", cancel with a reason and scope, instalment schedules, date range on the report | Not built | - |

## Web parity, phase 45: unit conversion, recipes and production

Mocked API, not run against the real backend or a phone. Copied from the web's `inventory.js`, `conversions.ts` and `production.ts`. Screen: `app/stock-make.tsx`.

| Feature | State | Test |
|---|---|---|
| 45.1 Convert one product into another, with the batch when the product has batches; the last 20 conversions | Built; the form is not rendered in a test | - |
| 45.2 Recipes: list, add (1 to 30 materials), switch off | DONE for the list and the rules; the form is not sent in a test | `__tests__/wp45.test.tsx` |
| 45.3 Production from a recipe and the last 20 runs | Built; not tested | - |
| Limits: batches are listed for the product across warehouses (the server refuses one that is not in the chosen warehouse) | Limit | - |

## Web parity, phase 46: GST calculator and interest calculator

Not run against the real backend or a phone. Copied from the web's `gst-calc.js` and `interest.ts`.

| Feature | State | Test |
|---|---|---|
| 46.1 GST calculator (add or take out GST), shown with `tax.gst_calculator.use`; a screen of its own, not a header button | DONE for the arithmetic; the screen is not rendered in a test | `__tests__/wp46.test.ts` |
| 46.2 Interest calculator on the credit interest screen: customer, dates, rate per year, month or day, days without interest | DONE for the checks; the panel is not rendered in a test | `__tests__/wp46.test.ts` |

## Web parity, phase 47: credential management and "Login As User"

Typecheck passed. Tests (`__tests__/wp47.test.tsx`, `__tests__/wp47-auth.test.tsx`) are written but had not finished a run when this line was written; lint and the full suite not run. Not run against the real backend or a phone. Screen: `app/user-credentials.tsx`.

Built: user sign-in list and search; issued password show/hide; change username and password; add user with a password; details, sign-in history, activity; deactivate/reactivate; Login As User with banner, pass in secure storage, offline billing blocked inside. Limits: no copy button, screenshots not blocked.

## Web parity, phase 48: sales counter (bill charges, bill books, salesman, rate type, reminder date, Edit Bill)

Mocked API, not run against the real backend or a phone. Copied from the web's `sales.js`, `sales.controller.ts`, `bill-books.ts`, `salesmen.ts`, `finalize-invoice.ts` and `edit-invoice.ts`.

| Feature | State | Test |
|---|---|---|
| 48.1 Transport and postage charges, bill book, salesman and rate type on the counter; charges in the totals; kept in held bills | Built; the request body is tested, the boxes are not rendered in a test | `__tests__/wp48.test.tsx` |
| 48.2 Payment reminder date, asked and sent only when something is left on credit | Built; the checks are tested, the box is not rendered in a test | `__tests__/wp48.test.tsx` |
| 48.3 Edit bill from the invoices list (reason, then the counter; `POST /sales/invoices/:id/edit`); needs `sales.pos.use` and `sales.invoice.cancel` | Built; the cart and the call are tested, the screens are not | `__tests__/wp48.test.tsx` |
| 48.4 Bill books screen: list, add, change with the version (`sales.settings.manage`) | Built; the checks are tested, the screen is not rendered in a test | `__tests__/wp48.test.tsx` |
| Offline: charges are sent with a saved bill and added to the estimate. No reminder date offline, no edit offline, and the estimate does not use a rate type's own price | Limit | - |
| Not built: "the customer promises to pay" tick at the counter; salesman, rate and reminder are not shown on the invoices list | Not built | - |

## Web parity, phase 49: bulk purchase entry, supplier item codes, supplier messages

Mocked, not run against the real backend or a phone. Copied from the web's `purchase.js`, `bulk-scan-e4.js`, `bulk-sheet.js` and the API controllers. Screens: `app/purchase-bulk.tsx`, `app/supplier-extras.tsx`.

| Feature | State | Test |
|---|---|---|
| 49.1 CSV rows: read, correct, check (dry run), save all or none | DONE for reading the CSV and for check-before-save on the rows; picking a file and the template are not tested | `__tests__/wp49.test.tsx` |
| 49.2 Scan of a PDF or photo: upload, wait, open the original, fill, confirm, check, post, reject, release, link | Built; only the confirm and fill bodies are tested, the screens are not rendered in a test | `__tests__/wp49.test.tsx` (bodies) |
| 49.3 Supplier item codes: list, propose, verify, disable | Built, not tested | - |
| 49.4 Message to chosen or all active suppliers, and the last messages | Built, not tested | - |
| Not built: reading Excel on the phone (save as CSV), adding a missing supplier, product, unit or tax from the bill, camera capture inside the app (the file picker is used) | Not built | - |

## Web parity, phase 50: WhatsApp, daily report, daily transactions, live weather, issue decisions

NOT VERIFIED: typecheck and jest timed out before the deadline; lint passed on the changed src files and test. Not run against the backend or a phone.

## Web parity phase 51: form (field) configuration

| Item | State |
| --- | --- |
| Configuration screen: module, part and form pickers; shown, required, switched on, can be changed; search, filter, select all, reset to default | Done, tested (`__tests__/wp51.test.tsx`, `adm-config-settings.test.tsx`) |
| Rules applied to forms: customers, products, suppliers (both forms), employees, expenses, complaints, stock adjustments, stock transfers, opening stock (single), supplier payments, salary advances | Done. Rule helper and complaint form tested; the other forms are covered only by their earlier tests with no configuration |
| Rules on users, documents, devices, villages, bank accounts, leave types, receipts, supplier notes, opening stock import and the smaller forms | Not built. The server still enforces them |
| Assistant business writes through server approval | Not built |
| HSN suggestion, ban / block sale from the product list, "Clear filters" button | Not built |
| Filters on supplier payments, stock, stock adjustments, transfers, reorder | Not built |

Not run on a device or against a live server.

## Phase 52 (partial)

Written, NOT verified (typecheck, lint and tests did not finish before the deadline): gate passes (/challans), payment reminder card on bills and receipts, village-wise and owed/we-owe print (/outstanding).
Limits: no "Move date" in the reminder; "Receive payment" opens the receipt form without the customer chosen; "Hide for today" lasts only while the app is open.
Not built: shop setup and settings preview, invoice board, module dashboards and Home widgets, owner login copy.

## Phase 53: cancelling promises, report dates and instalments (web parity)

Texts in `i18n-parts/wp53.json`.

| Feature | State | Test |
|---|---|---|
| 53.1 Cancelling a pending promise asks for a reason (3 to 200 characters); for an instalment, this one only or the whole schedule. Shown only to people who may record promises | DONE | `__tests__/wp53.test.tsx` |
| 53.2 Promise report limited by promise date (from, to; either may be blank) | DONE | `__tests__/wp53.test.tsx` |
| 53.3 A new promise can be split into 2 to 12 whole-rupee instalments, 1 to 12 months apart, with the schedule shown before saving | DONE | `__tests__/wp53.test.tsx` |
| Limit: tested against mocks only, not run on a device or a live server. The app does not yet ask before a new promise replaces pending ones (the server replaces them, as before) | Limit | - |

## Web parity phase 54

- DONE: the state of a franchise (new and edit) is picked from the GST state list, with a search.
- DONE: observability has the quick choices Today, This month and Last month (the web's last 7 / 30 / 90 days were already there). No calendar; dates are still typed.
- DONE: a checked product import has Edit, which returns to the import card at the top of import history. The file has to be picked again.
- Tests: `__tests__/wp54.test.tsx`. Not run on a device.

## Web parity, phase 47: credential management and "Login As User"

Typecheck passed. Tests (`__tests__/wp47.test.tsx`, `__tests__/wp47-auth.test.tsx`) are written but had not finished a run when this line was written; lint and the full suite not run. Not run against the real backend or a phone. Screen: `app/user-credentials.tsx`.

Built: user sign-in list and search; issued password show/hide; change username and password; add user with a password; details, sign-in history, activity; deactivate/reactivate; Login As User with banner, pass in secure storage, offline billing blocked inside. Limits: no copy button, screenshots not blocked.

## Web parity, phase 48: sales counter (bill charges, bill books, salesman, rate type, reminder date, Edit Bill)

Mocked API, not run against the real backend or a phone. Copied from the web's `sales.js`, `sales.controller.ts`, `bill-books.ts`, `salesmen.ts`, `finalize-invoice.ts` and `edit-invoice.ts`.

| Feature | State | Test |
|---|---|---|
| 48.1 Transport and postage charges, bill book, salesman and rate type on the counter; charges in the totals; kept in held bills | Built; the request body is tested, the boxes are not rendered in a test | `__tests__/wp48.test.tsx` |
| 48.2 Payment reminder date, asked and sent only when something is left on credit | Built; the checks are tested, the box is not rendered in a test | `__tests__/wp48.test.tsx` |
| 48.3 Edit bill from the invoices list (reason, then the counter; `POST /sales/invoices/:id/edit`); needs `sales.pos.use` and `sales.invoice.cancel` | Built; the cart and the call are tested, the screens are not | `__tests__/wp48.test.tsx` |
| 48.4 Bill books screen: list, add, change with the version (`sales.settings.manage`) | Built; the checks are tested, the screen is not rendered in a test | `__tests__/wp48.test.tsx` |
| Offline: charges are sent with a saved bill and added to the estimate. No reminder date offline, no edit offline, and the estimate does not use a rate type's own price | Limit | - |
| Not built: "the customer promises to pay" tick at the counter; salesman, rate and reminder are not shown on the invoices list | Not built | - |

## Web parity, phase 49: bulk purchase entry, supplier item codes, supplier messages

Mocked, not run against the real backend or a phone. Copied from the web's `purchase.js`, `bulk-scan-e4.js`, `bulk-sheet.js` and the API controllers. Screens: `app/purchase-bulk.tsx`, `app/supplier-extras.tsx`.

| Feature | State | Test |
|---|---|---|
| 49.1 CSV rows: read, correct, check (dry run), save all or none | DONE for reading the CSV and for check-before-save on the rows; picking a file and the template are not tested | `__tests__/wp49.test.tsx` |
| 49.2 Scan of a PDF or photo: upload, wait, open the original, fill, confirm, check, post, reject, release, link | Built; only the confirm and fill bodies are tested, the screens are not rendered in a test | `__tests__/wp49.test.tsx` (bodies) |
| 49.3 Supplier item codes: list, propose, verify, disable | Built, not tested | - |
| 49.4 Message to chosen or all active suppliers, and the last messages | Built, not tested | - |
| Not built: reading Excel on the phone (save as CSV), adding a missing supplier, product, unit or tax from the bill, camera capture inside the app (the file picker is used) | Not built | - |

## Web parity, phase 5: AI

All rows: mocked API, not run against the real backend or a phone. Copied from the web pages `ai.js` and `ai-analytics.js`. Owner parts need `ai.governance.manage`, like the web. Texts are in `i18n-parts/wp5.json`.

| Feature | State | Test |
|---|---|---|
| 5.1 AI inbox: list, mark one read, mark all read (`/ai/inbox`); on the AI digest screen | DONE | `__tests__/wp5.test.tsx` |
| 5.2 AI settings: on / off, monthly calls, margin, cash, shop hours (`GET/PUT /ai/settings`, If-Match); on AI governance | DONE | `__tests__/wp5.test.tsx` |
| 5.3 Search aliases: counts, add, switch on / off with the version (`/ai/search/aliases`); on AI governance. The web's product search box on that tab is not repeated here | DONE | `__tests__/wp5.test.tsx` |
| 5.4 Campaign drafts and a campaign message from the assistant (`GET /ai/campaigns/drafts`, `POST /ai/recommendations/campaign-message`) | NOT BUILT | - |
| 5.5 Weather: branch locations, rules, fetch now (`/ai/weather/locations`, `/rules`, `/refresh`); on the weather screen | DONE | `__tests__/wp5.test.tsx` |
| 5.6 Agro knowledge CSV import: checked first (nothing saved), then imported as drafts (`POST /ai/agro/knowledge/import`); on advisory | DONE | `__tests__/wp5.test.tsx` (logic only; the file picker is not exercised) |
| 5.7 Crop requirement factors: list, add, change (expectedVersion), remove (`/ai/crops/factors`); on the crop map | DONE | `__tests__/wp5.test.tsx` |
| 5.8 Ask the AI what to reorder: stock-out check first, a reorder recommendation only when it says RECOMMEND (`POST /ai/forecast/stockout`, `/ai/recommendations/reorder`); on forecast | DONE | `__tests__/wp5.test.tsx` |
| 5.9 OCR document review before confirm (`PUT /ai/ocr/documents/:id/review`) | NOT BUILT | - |

## Web parity, phase 50: WhatsApp, daily report, daily transactions, live weather, issue decisions

NOT VERIFIED: typecheck and jest timed out before the deadline; lint passed on the changed src files and test. Not run against the backend or a phone.

## Web parity phase 51: form (field) configuration

| Item | State |
| --- | --- |
| Configuration screen: module, part and form pickers; shown, required, switched on, can be changed; search, filter, select all, reset to default | Done, tested (`__tests__/wp51.test.tsx`, `adm-config-settings.test.tsx`) |
| Rules applied to forms: customers, products, suppliers (both forms), employees, expenses, complaints, stock adjustments, stock transfers, opening stock (single), supplier payments, salary advances | Done. Rule helper and complaint form tested; the other forms are covered only by their earlier tests with no configuration |
| Rules on users, documents, devices, villages, bank accounts, leave types, receipts, supplier notes, opening stock import and the smaller forms | Not built. The server still enforces them |
| Assistant business writes through server approval | Not built |
| HSN suggestion, ban / block sale from the product list, "Clear filters" button | Not built |
| Filters on supplier payments, stock, stock adjustments, transfers, reorder | Not built |

Not run on a device or against a live server.

## Phase 52 (partial)

Written, NOT verified (typecheck, lint and tests did not finish before the deadline): gate passes (/challans), payment reminder card on bills and receipts, village-wise and owed/we-owe print (/outstanding).
Limits: no "Move date" in the reminder; "Receive payment" opens the receipt form without the customer chosen; "Hide for today" lasts only while the app is open.
Not built: shop setup and settings preview, invoice board, module dashboards and Home widgets, owner login copy.

## Phase 53: cancelling promises, report dates and instalments (web parity)

Texts in `i18n-parts/wp53.json`.

| Feature | State | Test |
|---|---|---|
| 53.1 Cancelling a pending promise asks for a reason (3 to 200 characters); for an instalment, this one only or the whole schedule. Shown only to people who may record promises | DONE | `__tests__/wp53.test.tsx` |
| 53.2 Promise report limited by promise date (from, to; either may be blank) | DONE | `__tests__/wp53.test.tsx` |
| 53.3 A new promise can be split into 2 to 12 whole-rupee instalments, 1 to 12 months apart, with the schedule shown before saving | DONE | `__tests__/wp53.test.tsx` |
| Limit: tested against mocks only, not run on a device or a live server. The app does not yet ask before a new promise replaces pending ones (the server replaces them, as before) | Limit | - |

## Web parity phase 54

- DONE: the state of a franchise (new and edit) is picked from the GST state list, with a search.
- DONE: observability has the quick choices Today, This month and Last month (the web's last 7 / 30 / 90 days were already there). No calendar; dates are still typed.
- DONE: a checked product import has Edit, which returns to the import card at the top of import history. The file has to be picked again.
- Tests: `__tests__/wp54.test.tsx`. Not run on a device.

## Web parity, phases 47 to 54: merged and checked together (1 January 2027)

Phases 47 to 54 were built in parallel and several were committed before their tests had run. After merging: typecheck, lint (no errors) and the full test suite were run on the merged code (mocked API only; nothing on a phone or the real backend). Where a row above says DONE, read it as "DONE (mocked client)" only where it names a test.

The items that were listed here as not built were taken up in phases 55 to 59 below. What is still missing or limited is written in the section of each of those phases.

## Web parity phase 55: module dashboards, two Home widgets, invoice board

Copied from the web's `dashboard-models.js`, `area-models.js`, `admin-models.js`, `setup-models.js`, `collections-model.js`, `invoice-board-model.js` and the `*-dashboard.js` pages. Tested against mocked answers only; nothing was run on a phone or against the real backend, and the mocked response shapes are written by hand from the web code. Texts are in `i18n-parts/wp55.json`; Hindi and Marathi need a native speaker review.

| Feature | State | Test |
|---|---|---|
| 55.1 Dashboards screen (`/dashboards`, under Reports) with one tab each for: sales, purchases, inventory, products, customers, collections, accounting, staff, compliance, AI, complaints, territories, customer tools, engagement, users, roles, security, audit trail, imports, settings, configuration, my account. A tab shows only with the web's permission | DONE (mocked client) | `__tests__/wp55.test.tsx`: every tab draws with no error or missing text; figures and taps checked for a few only |
| 55.2 Home: customers who owe the most (to the customer) and biggest stock lines by value (to Stock, searched for the product) | DONE (mocked client); that Stock opens already searched is not covered by a test | `__tests__/wp55.test.tsx` |
| 55.3 Invoices board view: five cards against last month, search, status, payment, method and date filters, sort, pages, Share as CSV; a bill opens in the list view, where the actions are | DONE (mocked client) | `__tests__/wp55.test.tsx` (sorting and paging buttons are not pressed in a test) |

Limits and not built:

- Dashboards are one screen in the app, not a first tab on each module screen. A tile or row opens the app screen of that area, not a particular tab or an already filtered list (except "How customers paid", an expiring batch and a stock line).
- Bars only: no column or line charts, no tooltips. Product figures open the product list without the web's "only these" filter.
- The web's record dashboards (one product, supplier, employee, warehouse, cash drawer) and the platform dashboards are not part of this phase.
- Board: dates are typed, no calendar; export is CSV text through the share sheet (no Excel or PDF file).

## Web parity phase 56: guided shop setup, Copy buttons, field configuration on the smaller forms, HSN suggestion

| Item | State |
| --- | --- |
| Shop setup (`app/shop-setup.tsx`, Setup module): four-step guide, skip "I only deal in cash", "finish later", shop details, tax invoice settings, bill numbering, licences link | Done, tested (`__tests__/wp56.test.tsx`) |
| Bill preview with the typed shop details and unsaved print choices | Done, tested. It is a PDF opened in the share sheet, not a picture that changes while typing |
| A sign-in starts on the guide while no bill was made (needs `sales.view` and `org.company.manage`) | Done, tested. Asked once per person each time the app runs |
| Copy buttons: franchise owner's login (id, password, both), new user credentials, shown password in Credential management | Done, tested for the owner's login and new credentials. The button next to a shown password in the list has no test of its own |
| Field configuration on users, devices, villages, territories, greetings, documents, bank account, ledger account, leave type, receipt, bill book, gate pass, branch edit, bins, tax rate, financial year, farm, plot, customer phone, inputs applied, customer KYC file, crop plan, purchase plan, supplier note | Done, tested (`__tests__/wp56-fields.test.tsx`) |
| Field configuration on crops, loyalty tiers, consent purposes, calendar events (same small form as villages), warehouse edit, unit conversion "note" | Built. Only the shared form and the conversion note box are covered by a test, not each of these forms |
| HSN code and tax category suggested on the New product form, with the "not in library" confirmation | Done, tested |

Limits:

- The app's forms do not have every box the web has: branch manager, plot survey number and plot ownership. A franchise that makes one of these required gets the server's refusal.
- "Needed by" made required on a purchase plan: the server looks for it at the top of the request, but it is sent on the item line, so the server refuses (the web sends it the same way).
- The app has no edit form for price lists or customer KYC files, so those two configurations have nothing to shape.
- The land boxes on the new-customer form follow the plot rules for irrigation only.
- The web's `setup-models.js` holds the numbers of the Security, Territories, Engagement and AI dashboards, not shop setup. Nothing of it is built in this phase.

Not run on a device or against a live server.

## Phase 57: search and filters, Clear filters, ban / sale block, row actions (web parity)

| Item | State | Covered by |
|---|---|---|
| Supplier payments: search (number, supplier, reference), mode, allocation, date range | DONE | `__tests__/wp57.test.tsx` (search and allocation; mode and date share the same filter code) |
| Stock adjustments: search (number, reason, status), status, reason, date range | DONE | `wp57.test.tsx` |
| Transfers: search (number, warehouse, status), purpose, status, date range | DONE | `wp57.test.tsx` |
| Reorder: search and branch filter on alerts and levels, date range on alerts | DONE | `wp57.test.tsx` (levels); the alert filters have no test of their own |
| Stock: search by batch, warehouse or branch | DONE | `wp57.test.tsx` |
| "Clear filters" on the lists using the shared filter block, and on stock, customers, products | DONE | `wp57.test.tsx` |
| "Clear filters" on stock ledger, valuation and documents | Built, no test of its own | - |
| Block / unblock sale and ban / remove ban from the product list (`product.regulated`) | DONE | `wp57.test.tsx` |
| Customers: View / Edit / Delete (Delete makes the customer inactive) | DONE | `wp57.test.tsx` |
| Purchase orders: View / Edit (draft only) / Delete (cancel with a reason) | DONE | `wp57.test.tsx` |
| Goods receipts: View / Edit (never) / Delete (discard a draft, reverse a posted one) | DONE | `wp57.test.tsx`, `stk-purchase.test.tsx` |
| Customer receipts: View / Edit (allocate the advance) / Delete (never) | DONE | `wp57.test.tsx`, `sal-collections.test.tsx` |

Limits:
- Supplier payments are filtered within the 50 rows the app loads (the web loads 200). Adjustments and transfers are filtered within 100 (web 200 for transfers).
- The stock batch / warehouse search is a second box beside the product search. It loads further pages itself up to 2,000 rows and says so when it stops there.
- A disabled web button is shown as a button that says why when pressed (the phone has no hover).
- Supplier payments have no row actions (the web's "Allocate advance" on a payment is not built here).
- The product list does not get the web's category, regulation or "needs attention" filters in this phase.
- Not tried on a phone or emulator.

## Phase 58: assistant writes through server approval, counter promise, replace question (web parity)

Texts in `i18n-parts/wp58.json`. Copied from the web's `assistant-proposals.js`, `assistant-write-flow.js`, `assistant-tools.js`, `assistant.js`, `promise-flows.js` and `sales.js`. All tested against mocks only: not run against the real backend or on a phone.

| Feature | State | Test |
|---|---|---|
| 58.1 The assistant adds a customer or records a payment only through `POST /assistant/proposals`, `/approval` and `/execute`. The card shows the rows the server built; only its button confirms; Cancel, a typed exact "no" and leaving the screen cancel the proposal on the server; an expired card writes nothing. "Saved" is said only after a verified answer; a lost answer is settled by reading the proposal, and otherwise said to be unknown. The direct `POST /customers` and `/receipts` from the assistant are removed | DONE | `__tests__/wp58-assistant.test.tsx` |
| 58.2 The branch of a payment is never chosen for the person: with several active branches the model's choice counts only if the person's own words name that branch | DONE | `__tests__/wp58-assistant.test.tsx` |
| 58.3 "The customer promises to pay by this date" at the counter (needs `credit.promise` and a reminder date); the credit left is recorded as a promise after the bill is saved. Not on an edited bill | DONE | `__tests__/wp58-billing.test.tsx` |
| 58.4 A new promise (counter and Follow-up screen) asks before it replaces pending ones, sends the ids shown, and asks again if they changed | DONE | `__tests__/wp58-billing.test.tsx` |
| 58.5 Payment reminder date on a bill saved offline, asked only when nothing is paid now | DONE | `__tests__/wp58-billing.test.tsx` |
| Limit: offline, a part-paid bill gets no reminder date. The phone only has an estimate, and the server refuses a whole bill that has a reminder date but nothing on credit. The customer must have been chosen while the network was up (customers cannot be searched offline) | Limit | - |
| Not built: the offline estimate does not use the credit or wholesale rate (the screen now says so). The products the phone keeps (`GET /sync/pull`) carry no such prices, and the web has no offline counter to copy; it needs a server change | Not built | - |
| Not built: a promise cannot be ticked on an offline bill (there is no saved bill to record it against). A promise recorded as a follow-up task outcome is not asked about, as on the web | Not built | - |
| Limit: the server's card rows and refusal reasons are shown as the server words them (English). The app has no typed-command mode like the web's; a request cannot be cancelled while it is still being prepared (the send button is off) | Limit | - |

## Web parity, phase 59: Excel in bulk purchase, new supplier or product from a bill, screen tests

Mocked API and mocked file picker, not run against the real backend or a phone. Copied from the web's `bulk-sheet.js`, `bulk-new-products-model.js`, `pages/bulk-new-products.js`, `pages/purchase.js` and `pages/bulk-scan-review.js`. Texts in `i18n-parts/wp59.json`.

| Feature | State | Test |
|---|---|---|
| 59.1 Excel (.xlsx) rows in bulk purchase entry: first sheet, Excel dates turned into dates; file up to 5 MB, 10 MB per part and 16 MB in all once unzipped; .xls is refused with words | DONE | `__tests__/wp59.test.tsx` |
| 59.2 Items of a bill that are not products: "Add missing products" (same name taken without asking; category from HSN; price from a margin; a new unit; HSN and twin questions; "in your list as") with `POST /uoms`, `POST /products` | DONE | `__tests__/wp59.test.tsx` |
| 59.3 A seller who is not a supplier: added from a scanned bill (signed and unsigned scans), mobile kept as contact, twin asked about | DONE | `__tests__/wp59.test.tsx` |
| 59.4 Screen tests: owner daily report, daily transactions, live weather, issue edit/delete/restore, gate passes, payment reminder card, outstanding print, state picker, bill extras, Edit Bill, bill books, supplier item codes and messages | DONE | `__tests__/wp59-screens.test.tsx` |

Limits: only the first sheet is read; a formula gives its last calculated value. Reading a file with `expo-file-system` has not been tried on a phone. The new-supplier form has no opening balance and does not apply the shop's field configuration (the server still checks). The names of the look-alike records are not listed in the duplicate question. A CSV or Excel sheet offers no new supplier (as the web).
Not built: the web's "Start this product's tax from the bill date", "Map HSN" and "Set the GST" questions of a bill; adding a tax rate from a bill.

## Web parity phase 55: module dashboards, two Home widgets, invoice board

Copied from the web's `dashboard-models.js`, `area-models.js`, `admin-models.js`, `setup-models.js`, `collections-model.js`, `invoice-board-model.js` and the `*-dashboard.js` pages. Tested against mocked answers only; nothing was run on a phone or against the real backend, and the mocked response shapes are written by hand from the web code. Texts are in `i18n-parts/wp55.json`; Hindi and Marathi need a native speaker review.

| Feature | State | Test |
|---|---|---|
| 55.1 Dashboards screen (`/dashboards`, under Reports) with one tab each for: sales, purchases, inventory, products, customers, collections, accounting, staff, compliance, AI, complaints, territories, customer tools, engagement, users, roles, security, audit trail, imports, settings, configuration, my account. A tab shows only with the web's permission | DONE (mocked client) | `__tests__/wp55.test.tsx`: every tab draws with no error or missing text; figures and taps checked for a few only |
| 55.2 Home: customers who owe the most (to the customer) and biggest stock lines by value (to Stock, searched for the product) | DONE (mocked client); that Stock opens already searched is not covered by a test | `__tests__/wp55.test.tsx` |
| 55.3 Invoices board view: five cards against last month, search, status, payment, method and date filters, sort, pages, Share as CSV; a bill opens in the list view, where the actions are | DONE (mocked client) | `__tests__/wp55.test.tsx` (sorting and paging buttons are not pressed in a test) |

Limits and not built:

- Dashboards are one screen in the app, not a first tab on each module screen. A tile or row opens the app screen of that area, not a particular tab or an already filtered list (except "How customers paid", an expiring batch and a stock line).
- Bars only: no column or line charts, no tooltips. Product figures open the product list without the web's "only these" filter.
- The web's record dashboards (one product, supplier, employee, warehouse, cash drawer) and the platform dashboards are not part of this phase.
- Board: dates are typed, no calendar; export is CSV text through the share sheet (no Excel or PDF file).

## Web parity phase 56: guided shop setup, Copy buttons, field configuration on the smaller forms, HSN suggestion

| Item | State |
| --- | --- |
| Shop setup (`app/shop-setup.tsx`, Setup module): four-step guide, skip "I only deal in cash", "finish later", shop details, tax invoice settings, bill numbering, licences link | Done, tested (`__tests__/wp56.test.tsx`) |
| Bill preview with the typed shop details and unsaved print choices | Done, tested. It is a PDF opened in the share sheet, not a picture that changes while typing |
| A sign-in starts on the guide while no bill was made (needs `sales.view` and `org.company.manage`) | Done, tested. Asked once per person each time the app runs |
| Copy buttons: franchise owner's login (id, password, both), new user credentials, shown password in Credential management | Done, tested for the owner's login and new credentials. The button next to a shown password in the list has no test of its own |
| Field configuration on users, devices, villages, territories, greetings, documents, bank account, ledger account, leave type, receipt, bill book, gate pass, branch edit, bins, tax rate, financial year, farm, plot, customer phone, inputs applied, customer KYC file, crop plan, purchase plan, supplier note | Done, tested (`__tests__/wp56-fields.test.tsx`) |
| Field configuration on crops, loyalty tiers, consent purposes, calendar events (same small form as villages), warehouse edit, unit conversion "note" | Built. Only the shared form and the conversion note box are covered by a test, not each of these forms |
| HSN code and tax category suggested on the New product form, with the "not in library" confirmation | Done, tested |

Limits:

- The app's forms do not have every box the web has: branch manager, plot survey number and plot ownership. A franchise that makes one of these required gets the server's refusal.
- "Needed by" made required on a purchase plan: the server looks for it at the top of the request, but it is sent on the item line, so the server refuses (the web sends it the same way).
- The app has no edit form for price lists or customer KYC files, so those two configurations have nothing to shape.
- The land boxes on the new-customer form follow the plot rules for irrigation only.
- The web's `setup-models.js` holds the numbers of the Security, Territories, Engagement and AI dashboards, not shop setup. Nothing of it is built in this phase.

Not run on a device or against a live server.

## Phase 57: search and filters, Clear filters, ban / sale block, row actions (web parity)

| Item | State | Covered by |
|---|---|---|
| Supplier payments: search (number, supplier, reference), mode, allocation, date range | DONE | `__tests__/wp57.test.tsx` (search and allocation; mode and date share the same filter code) |
| Stock adjustments: search (number, reason, status), status, reason, date range | DONE | `wp57.test.tsx` |
| Transfers: search (number, warehouse, status), purpose, status, date range | DONE | `wp57.test.tsx` |
| Reorder: search and branch filter on alerts and levels, date range on alerts | DONE | `wp57.test.tsx` (levels); the alert filters have no test of their own |
| Stock: search by batch, warehouse or branch | DONE | `wp57.test.tsx` |
| "Clear filters" on the lists using the shared filter block, and on stock, customers, products | DONE | `wp57.test.tsx` |
| "Clear filters" on stock ledger, valuation and documents | Built, no test of its own | - |
| Block / unblock sale and ban / remove ban from the product list (`product.regulated`) | DONE | `wp57.test.tsx` |
| Customers: View / Edit / Delete (Delete makes the customer inactive) | DONE | `wp57.test.tsx` |
| Purchase orders: View / Edit (draft only) / Delete (cancel with a reason) | DONE | `wp57.test.tsx` |
| Goods receipts: View / Edit (never) / Delete (discard a draft, reverse a posted one) | DONE | `wp57.test.tsx`, `stk-purchase.test.tsx` |
| Customer receipts: View / Edit (allocate the advance) / Delete (never) | DONE | `wp57.test.tsx`, `sal-collections.test.tsx` |

Limits:
- Supplier payments are filtered within the 50 rows the app loads (the web loads 200). Adjustments and transfers are filtered within 100 (web 200 for transfers).
- The stock batch / warehouse search is a second box beside the product search. It loads further pages itself up to 2,000 rows and says so when it stops there.
- A disabled web button is shown as a button that says why when pressed (the phone has no hover).
- Supplier payments have no row actions (the web's "Allocate advance" on a payment is not built here).
- The product list does not get the web's category, regulation or "needs attention" filters in this phase.
- Not tried on a phone or emulator.

## Phase 58: assistant writes through server approval, counter promise, replace question (web parity)

Texts in `i18n-parts/wp58.json`. Copied from the web's `assistant-proposals.js`, `assistant-write-flow.js`, `assistant-tools.js`, `assistant.js`, `promise-flows.js` and `sales.js`. All tested against mocks only: not run against the real backend or on a phone.

| Feature | State | Test |
|---|---|---|
| 58.1 The assistant adds a customer or records a payment only through `POST /assistant/proposals`, `/approval` and `/execute`. The card shows the rows the server built; only its button confirms; Cancel, a typed exact "no" and leaving the screen cancel the proposal on the server; an expired card writes nothing. "Saved" is said only after a verified answer; a lost answer is settled by reading the proposal, and otherwise said to be unknown. The direct `POST /customers` and `/receipts` from the assistant are removed | DONE | `__tests__/wp58-assistant.test.tsx` |
| 58.2 The branch of a payment is never chosen for the person: with several active branches the model's choice counts only if the person's own words name that branch | DONE | `__tests__/wp58-assistant.test.tsx` |
| 58.3 "The customer promises to pay by this date" at the counter (needs `credit.promise` and a reminder date); the credit left is recorded as a promise after the bill is saved. Not on an edited bill | DONE | `__tests__/wp58-billing.test.tsx` |
| 58.4 A new promise (counter and Follow-up screen) asks before it replaces pending ones, sends the ids shown, and asks again if they changed | DONE | `__tests__/wp58-billing.test.tsx` |
| 58.5 Payment reminder date on a bill saved offline, asked only when nothing is paid now | DONE | `__tests__/wp58-billing.test.tsx` |
| Limit: offline, a part-paid bill gets no reminder date. The phone only has an estimate, and the server refuses a whole bill that has a reminder date but nothing on credit. The customer must have been chosen while the network was up (customers cannot be searched offline) | Limit | - |
| Not built: the offline estimate does not use the credit or wholesale rate (the screen now says so). The products the phone keeps (`GET /sync/pull`) carry no such prices, and the web has no offline counter to copy; it needs a server change | Not built | - |
| Not built: a promise cannot be ticked on an offline bill (there is no saved bill to record it against). A promise recorded as a follow-up task outcome is not asked about, as on the web | Not built | - |
| Limit: the server's card rows and refusal reasons are shown as the server words them (English). The app has no typed-command mode like the web's; a request cannot be cancelled while it is still being prepared (the send button is off) | Limit | - |

## Web parity, phase 59: Excel in bulk purchase, new supplier or product from a bill, screen tests

Mocked API and mocked file picker, not run against the real backend or a phone. Copied from the web's `bulk-sheet.js`, `bulk-new-products-model.js`, `pages/bulk-new-products.js`, `pages/purchase.js` and `pages/bulk-scan-review.js`. Texts in `i18n-parts/wp59.json`.

| Feature | State | Test |
|---|---|---|
| 59.1 Excel (.xlsx) rows in bulk purchase entry: first sheet, Excel dates turned into dates; file up to 5 MB, 10 MB per part and 16 MB in all once unzipped; .xls is refused with words | DONE | `__tests__/wp59.test.tsx` |
| 59.2 Items of a bill that are not products: "Add missing products" (same name taken without asking; category from HSN; price from a margin; a new unit; HSN and twin questions; "in your list as") with `POST /uoms`, `POST /products` | DONE | `__tests__/wp59.test.tsx` |
| 59.3 A seller who is not a supplier: added from a scanned bill (signed and unsigned scans), mobile kept as contact, twin asked about | DONE | `__tests__/wp59.test.tsx` |
| 59.4 Screen tests: owner daily report, daily transactions, live weather, issue edit/delete/restore, gate passes, payment reminder card, outstanding print, state picker, bill extras, Edit Bill, bill books, supplier item codes and messages | DONE | `__tests__/wp59-screens.test.tsx` |

Limits: only the first sheet is read; a formula gives its last calculated value. Reading a file with `expo-file-system` has not been tried on a phone. The new-supplier form has no opening balance and does not apply the shop's field configuration (the server still checks). The names of the look-alike records are not listed in the duplicate question. A CSV or Excel sheet offers no new supplier (as the web).
Not built: the web's "Start this product's tax from the bill date", "Map HSN" and "Set the GST" questions of a bill; adding a tax rate from a bill.

## Phases 55 to 59: merged and checked together (1 January 2027)

Typecheck, lint (no errors) and the full test suite (145 suites, 1805 tests) were run on the merged code, mocked API only. Nothing was run on a phone or against the real backend. Hindi and Marathi texts need a native speaker check; the other languages are only partly translated.

## Sign-in screen: keyboard covered the password field (1 January 2027)

| Item | State |
| --- | --- |
| On Android the keyboard hid the password field and the sign-in button (`app/login.tsx`) | Fixed. Checked by hand on the Pixel_9a emulator in Expo Go. No automated test, so not marked DONE. Not checked on a real phone or iOS |
| Other screens with inputs near the bottom | Not checked; they have no keyboard handling (only the assistant screen has it) |

## Sign-in screen: shorter (1 January 2027)

| Item | State |
| --- | --- |
| Feature list removed; button reads "Sign in"; Show / Hide sits inside the password field | Built. Checked by hand on the emulator. No automated test of the screen, so not marked DONE. Languages other than English, Hindi and Marathi show "Show" / "Hide" in English |

## New app shell and look (1 January 2027, branch ui-redesign)

- Light blue and white theme with a red main action. Bottom tabs Home, Dashboard, Items, Menu; shop name header on those tabs; a back bar on other screens; tabs hide while the keyboard is up.
- Home shows the latest bills or customers, quick links and "Add new sale". Menu groups every screen. The module cards and their on/off switches are no longer reachable on screen (their code is still there).
- Checked: typecheck and lint (no errors); automated tests pass (the screen-error test needs `--modulePathIgnorePatterns='<rootDir>/.claude/'` because of a leftover folder in `.claude`); 11 navigation checks by UI automation on the Android emulator against the test server.
- Not checked: a real phone, iOS, Hindi and Marathi on the new screens, print and share from the Home bill cards.

## Calmer look and hidden filters (1 January 2027, branch ui-redesign)

- Muted colours, a clear border on cards, chips and boxes. List filters (status, dates, branch, warehouse, report period) sit behind a "Filters" button; search stays visible. On Items the two top buttons share a line.
- Tests: the screen tests run with the filter panel open (set in `jest.setup.ts`); `__tests__/filter-box.test.tsx` covers the button.
- Checked: typecheck, lint, automated tests; Home and Items seen on the Android emulator. Not checked on the emulator: the other screens. The APK and demo video made earlier today show the older look.

## Layout fixes after the screen review (1 January 2027, branch ui-spacing-fixes)

- One Filters button on Stock and Purchases; status, period and user filters behind it; rate type, bill book and salesman behind "Bill options".
- View, Edit and Delete sit inside their row's card (customers, purchase orders). "Add new sale" sits under the list. Invoices show Share and Print, the rest behind "More".
- Smaller outline buttons, expired batches in red, sign-in in the app's blue.
- Checked: typecheck, lint, 1809 automated tests. Emulator: Menu groups 11 of 11; main checks 12 of 13 (the script looked for two customer names not on the first screen; the list was showing). Sign-in seen in the release APK, not signed in.

## Web gaps, phase 62 (1 January 2027, branch web-gaps)

Compared with the web repository at commit a8e7c4a by server route and form name. Mocked API only: NOT run against the real backend, NOT run on a phone or emulator. Hindi and Marathi texts in `i18n-parts/wp62.json` need a native speaker review.

| Item | State | Test |
|---|---|---|
| Books and stock reports: consolidation, tax match, cash forecast, six stock reports, profit by bill, audit trail | DONE, with CSV for stock, bill profit and audit (lists show the first 100) | `__tests__/wp62.test.tsx` (consolidation, stock) |
| HR settings, Backups (list and back up now) | DONE | `__tests__/wp62.test.tsx` |
| Set off a supplier advance, check promises, product stock history | DONE | `__tests__/wp62.test.tsx` |
| Deactivate, Archive, Activate in the product list; Block sale and Ban on the product page | DONE (list actions tested; product page buttons have no new test) | `__tests__/wp62.test.tsx` |
| Edit name and notes of a draft price list | DONE | `__tests__/wp62.test.tsx` |
| Forms & fields on price list and customer document edit | BUILT, no test of its own | - |
| Farmer portal (OTP sign-in, own bills, dues, loyalty, crops, pay link) | NOT BUILT: owner decides whether it belongs in this app | - |
| Write actions compared by method and path (427 the web calls): the 43 not matched by script were found by hand or by file in the app | CHECKED, not run | - |
| Screen-by-screen comparison of fields and validations | NOT DONE | - |

## Farmer portal, phase 63 (1 January 2027, branch web-gaps)

Same app, owner's choice. Own sign-in (shop code, mobile, one-time code) and own token in secure storage, apart from the staff sign-in. Mocked server only: NOT run against the real backend or a phone. Hindi and Marathi need a native speaker review.

| Item | State | Test |
|---|---|---|
| Sign in, dues, UPI pay link, loyalty, crops, recent purchases, sign out | DONE with mocks; opening a UPI app is untested | `__tests__/wp63-portal.test.tsx` (sign-in, data, expired session) |

## Form fields the web had, phase 64 (1 January 2027, branch web-gaps)

Found by listing the fields the server accepts that the web sends and the app never named. This does not prove every form has every field: a name used on one app screen hides its absence on another. Mocked only.

| Item | State | Test |
|---|---|---|
| Cost centre on voucher lines, expenses, petty cash spend, recurring expenses, budgets | DONE (request bodies tested; the picker itself is not) | `__tests__/wp64.test.tsx` |
| Promise reminder 3 days before; survey number on a plot | DONE (request bodies tested) | `__tests__/wp64.test.tsx` |
| Marketing company on a brand | BUILT, no test of its own | - |
| Location on a field visit, only when the person asks (owner approved, permission text updated) | DONE with mocks; not tried on a phone | `__tests__/wp64-visit.test.tsx` |
