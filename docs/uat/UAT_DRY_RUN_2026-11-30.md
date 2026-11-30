# UAT dry run — release candidate v0.9.0-rc

A verification pass over all sixteen cases in [UAT_SCRIPT.md](UAT_SCRIPT.md), run against the
staging deployment on 30 November 2026.

## What this is, and what it is not

This is a **pre-UAT pass by the team**. Its purpose is to find anything embarrassing before the
client sees it, and to confirm that the script's steps and expected results describe what the
system actually does.

It is **not** the client acceptance session. Issue #5 (T26 Client UAT on staging) stays open, the
client script is unfilled, and the sign-off block in it is for Sarah Mitchell to complete after
she has run the cases herself. A pass recorded here is evidence that the software behaves as
specified; it is not evidence that the client accepts it. Those are different questions, and only
the second one closes #5.

## Environment

| | |
|---|---|
| Staging URL | <https://smartstock-ict-305.onrender.com/> |
| Build served | `index-OyYvBOJ6.js` · `index-BO8lnTSw.css` — the `v0.9.0-rc` build (`e3846e5`) |
| `main` at time of run | `93ea431` — four documentation commits ahead of the tag, no application code |
| Database | Supabase, reset and re-seeded immediately before the run, hardening re-applied |
| Seed state at start | 40 products · 8 low stock · 7 users · 6 suppliers · 5 categories · 13 orders |
| Date | 30 November 2026 |
| Executed by | automated browser session driven from the team workstation |

## Method

Each case was performed through the deployed interface, in the order and wording the script uses.

Where the interface enforces a business rule by **disabling a control**, the matching API endpoint
was also called directly from the signed-in session. A disabled button proves only that the UI is
careful; it does not prove the rule is enforced. Those direct calls are listed in their own table
below, and every one of them was refused.

Two consequences of the method are worth stating plainly. Text was entered by setting the focused
field's value rather than by simulating each keystroke, so UAT-05 demonstrates keyboard
*reachability and activation* — Tab, Shift+Tab and Enter — rather than character-by-character
typing. And no human judgement about usefulness, wording or fitness for purpose is recorded here;
that is exactly what the client session is for.

## Results

Sixteen cases, **sixteen pass, zero fail**.

| UAT ID | Story | Role | Result | What was observed |
|---|---|---|---|---|
| UAT-01 | US-01 (#8) | Admin | **Pass** | Wrong password returns one `role="alert"` reading "Invalid email or password." and does not say which field was wrong. Correct password opens the Admin dashboard with cards Users 7, Active suppliers 5, Products 40, Low stock 8 |
| UAT-02 | US-14 (#21) | Manager | **Pass** | Dashboard panel "2 waiting": PO-00042 $1,031.70, PO-00043 $829.20. Filtering the list to Pending approval returns exactly those two, same totals |
| UAT-03 | US-04, US-05 (#11, #12) | Staff | **Pass** | BEV-1009 created with 20 in stock and exactly one `opening_balance` movement (+20, balance 20). Reusing the SKU is refused — "A product with that SKU already exists". Search by name returns 1 row; category filter returns 9 Beverages; list paginates at 20 per page |
| UAT-04 | US-06 (#13) | Staff | **Pass** | Stock-out of 6 against a balance of 3 is refused: "Rejected: a movement may never drive stock below zero (BR3)", balance stays 3. Quantity 1 is accepted; stock 3 → 2 with a movement OUT / Damaged / −1 / balance 2 / ref UAT-04 |
| UAT-05 | US-07 (#14) | Staff | **Pass** | Keyboard-only. First Tab is the skip link (visible, top-left); Enter moves focus to `main#main-content`. Alerts is reachable and activates with Enter. The page lists 8 products worst-shortfall-first (10, 8, 7, 7, 6, 6, 4, 3) and the bell reads 8. See finding 2 — the script's step 3 needed correcting |
| UAT-06 | US-10 (#17) | Staff | **Pass** | Submitting with no lines is refused — "A purchase order needs at least one line and a total above zero (BR6)". The product picker offers only Harbourline's 9 active products. PO-00047 saved, submitted, and then Edit is no longer offered |
| UAT-07 | US-11 (#18) | Manager | **Pass** | Rejecting without a reason is refused — "A reason of at least 5 characters is required" — and the dialog stays open. Escape cancels and leaves the order pending. Approving stamps "Peter Oyelaran · 30 Nov 2026, 11:28 pm" |
| UAT-08 | US-11 (#18) | Staff | **Pass** | On PO-00042, pending approval, the only actions offered are Cancel order and Print. No Approve, no Reject |
| UAT-09 | US-12 (#19) | Supplier | **Pass** | Dana sees 3 orders, all Harbourline; the Harbourline draft PO-00045 is correctly hidden. Marking PO-00046 shipped records "Dana Whitfield · 30 Nov 2026, 11:30 pm", and the business side then shows it Shipped with a Receive stock action |
| UAT-10 | US-12 (#19) | Supplier | **Pass** | Another company's order by URL shows "You cannot open this order. That purchase order belongs to another supplier." No product, price, supplier name or total from the other company appears anywhere in the response |
| UAT-11 | US-13 (#20) | Staff | **Pass** | Receiving 20 against 15 outstanding is refused — "Cannot exceed the outstanding 15 (BR9)". A part delivery of 10 is accepted: order → Partially received (10 of 20 units), Industrial Degreaser 4 → 14, movement IN / po_receipt / +10 / balance 14 / ref PO-00041 / "Delivery DN-UAT11" |
| UAT-12 | US-15 (#22) | Manager | **Pass** | Low stock chart values (10, 8, 7, 7, 6, 6, 4, 3) equal the table's shortfalls. CSV returns `text/csv; charset=utf-8` as `smartstock-low-stock-2026-11-30.csv`, 8 data rows identical to the table, CRLF line endings, every field quoted, no cell beginning `=`, `+`, `-` or `@`. See findings 5 and 6 |
| UAT-13 | US-03 (#10) | Admin | **Pass** | Riverstone Produce Co created and found in the list; contact edit persisted. Deactivating Meridian Office Stationery keeps its 8 products and its order history, and PO-00037 still shows Meridian's company, contact, email and 12-day lead time |
| UAT-14 | US-08 (#15) | Admin | **Pass** | A supplier user with no company is refused — "A supplier user must be linked to a supplier company" (BR18). With a company chosen it saves. On the admin's own row the Deactivate button is `disabled`, `cursor: not-allowed`, opacity 0.6, tooltip "You cannot deactivate your own account" |
| UAT-15 | US-09 (#16) | Admin | **Pass** | Frozen Goods added and appears in the add-product category list. Deleting Beverages is refused — "'Beverages' is used by 8 products and cannot be deleted. Move those products to another category first." — and the category is kept |
| UAT-16 | US-02 (#9) | Staff | **Pass** | Password changed, the new one signs in, the old one is refused with 401 "Invalid email or password.", and it was changed back successfully |

Screenshots for three of the refusals are in [evidence/](evidence/).

## Server-side rule checks

Each of these was sent from a signed-in session, bypassing the interface entirely. All were
refused, so the rules live on the server and not only in the form.

| Rule | Request | Response |
|---|---|---|
| BR3 | `POST /api/stock-movements` — remove 6 from a balance of 3 | **400** "That would take stock to -3. A movement can never drive a balance below zero — there are only 3 bag on hand." Balance unchanged |
| BR5 | `PUT /api/purchase-orders/14` on an order already submitted | **409** "PO-00047 can no longer be edited — only a draft is editable (BR5). It is currently pending approval." |
| BR7 | `PUT /api/purchase-orders/14` adding STA-5001, a Meridian product, to a Harbourline order | **400** "STA-5001 is supplied by another company. Every line must belong to the order's supplier." |
| BR8 | `POST /api/purchase-orders/9/approve` as inventory staff | **403** "Your role does not have access to this." |
| BR9 | `POST /api/purchase-orders/8/receive` — 20 against 15 outstanding | **400** "Cannot receive 20 against a line with only 15 outstanding (BR9)." |
| BR11 | `GET /api/supplier/orders/8` as the Harbourline contact | **404** "Not found." — no data from the other company |
| BR12 | Delete a category used by 8 products | **409**, category retained |
| BR18 | Create a supplier user with no linked company | Refused with a field-level error |

BR8 is worth singling out. UAT-08 only asks whether the button is absent. It is — and the endpoint
refuses the request as well, so hiding the button is not what is protecting the rule.

## Findings

### 1. Order and product lists cannot be opened without a mouse — recommend fixing

On `/purchase-orders` and `/products` the table body contains **no focusable elements at all**.
Rows are `<tr class="is-clickable">` with no `tabindex`, no `role`, and no link or button inside
them, so a keyboard user cannot open a record from either list.

This is **WCAG 2.1.1 Keyboard, Level A**, and it is the one finding here that is a genuine barrier
rather than a rough edge.

It is not systemic. `/alerts` carries a focusable *Create order* button on all 8 rows,
`/stock/receive` a *Receive* button on all 5, and `/users` and `/suppliers` have Edit and
Deactivate buttons per row. Only the two largest read-only lists were built to be clicked.

A keyboard user is not completely cut off from orders — a manager can reach a pending order from
the dashboard approvals panel, and staff can reach a receivable one from the receive queue. But
there is no keyboard route to an order that is received, rejected or cancelled, and none at all to
a product's detail page.

The fix is small: render the PO number and the SKU as links to the detail route. That also fixes
the semantics, because a row that behaves like a link should be one. Giving the row
`tabindex="0"`, `role="button"` and an Enter handler would work too, but it is the worse of the two.

Not fixed in this change because it touches shared table rendering used by six screens and there is
no component test suite to catch a regression — the same reason recorded against the dialog focus
trap in the accessibility audit.

### 2. UAT-05 step 3 could not be performed as written — fixed in this change

The script said to use the skip link and then Tab to Alerts in the side menu. The sidebar sits
**before** `main` in the document, so once the skip link has moved focus into the content, tabbing
forward can never reach the navigation. The step is impossible as worded.

The product is fine; the script was wrong. Step 3 now says to use Shift+Tab, which does reach
Alerts — four stops back, past Log out, Profile and the alert bell. Verified by keyboard.

This is exactly the kind of thing a dry run is for: had Sarah hit it live, she would have recorded
a Fail against working software.

### 3. The company name in Settings is still "SmartStock Distribution"

The sidebar, breadcrumb and report titles all read **SmartStock Distribution**, which is the seed
default. The UAT script now names the client as **NorthGate Supplies Ltd**, so Sarah will see a
different company name from her own on every screen.

Nothing is broken — it is a settings value, editable at Settings → General → Company name — but it
should be set before the session rather than explained during it.

### 4. Deactivated suppliers are still offered when linking a supplier user

Deactivating a supplier correctly removes it from the add-product and new-order pickers; the
confirmation dialog promises exactly that. The **Linked supplier** dropdown on the user form still
lists it, so a supplier login can be attached to a company nobody can order from.

Minor, and arguably defensible — an existing contact may still need access to historical orders —
but the two pickers disagree, and one of them is wrong.

### 5. The CSV export carries no UTF-8 BOM

The file is declared `charset=utf-8` and begins `"Pr` with no byte-order mark. Excel on Windows
opening a UTF-8 CSV without a BOM will misread non-ASCII characters.

This could not be demonstrated, because no product in the seed has an accented name — which is
also why UAT-12's "including any accented characters" clause was not exercisable. The risk is real
but latent. Adding `﻿` to the start of the export is a one-line change; adding one accented
product to the seed would make the case testable.

### 6. Investigated and dismissed: an apparent stale view after approving

During UAT-07 the order detail page still showed "Pending approval" with the Approve button after
the approval had been confirmed, and only corrected on reload. That looked like a missed cache
invalidation.

It was not. Repeating the equivalent flow with an ordinary click — the supplier marking PO-00046
shipped — refreshed the view immediately, status, timeline and available actions together. The
stale read was an artefact of how the first confirmation was driven, not product behaviour. Recorded
because a reader comparing notes would otherwise wonder why it is missing.

### 7. The Settings help text overstates where the company name is used

The field's help text reads "Shown in the sidebar, the breadcrumb and report titles." The first
two are true — `AppShell.tsx` renders it in both. Reports do not use it: `reports.service.ts`
reads only `currency_symbol` from settings, and the CSV filename is a hardcoded `smartstock-`
prefix.

Trivial, but it is the kind of sentence an administrator trusts. Either the text should drop
"report titles", or the report header should start using it.

## Defect log

Raised by this pass. The client session keeps its own log in
[UAT_SCRIPT.md](UAT_SCRIPT.md); this one is the team's.

Severity follows the script's guide. **High** — a core task cannot be completed, or data is wrong.
**Medium** — the task completes but the result is confusing or needs a workaround. **Low** —
wording, layout or polish.

| Bug ID | Source | What went wrong | Severity | Issue | Fixed in | Retest |
|---|---|---|---|---|---|---|
| DR-01 | Finding 1 | Purchase order and product rows hold no focusable element, so neither list can be opened without a mouse (WCAG 2.1.1, Level A) | **High** | [#39](https://github.com/rajausmanaftab666/SmartStock-ICT_305/issues/39) | Open — not fixed | Pending |
| DR-02 | Finding 2 | UAT-05 step 3 was impossible as written; the sidebar precedes `main`, so forward Tab cannot reach Alerts after the skip link | Low (script, not product) | — | PR #40 — step now uses Shift+Tab | **Passed**, verified by keyboard |
| DR-03 | Finding 3 | Company name in Settings is still the seed default, so the client sees "SmartStock Distribution" in the breadcrumb on every page | Low (configuration) | — | No code change — set at Settings → General after the re-seed | Pending |
| DR-04 | Finding 4 | Deactivated suppliers are excluded from the product and order pickers but still offered when linking a supplier user | Low | — | Open — not fixed | Pending |
| DR-05 | Finding 5 | CSV export declares `charset=utf-8` with no byte-order mark; Excel on Windows mishandles non-ASCII text | Medium, latent | — | Open — not fixed | Not demonstrable with the current seed |
| DR-06 | Finding 7 | Settings help text claims the company name appears in report titles; reports never read it | Low | — | Open — not fixed | Pending |

**Only DR-01 is a defect in delivered behaviour that blocks a user.** DR-02 was a fault in our own
script, DR-03 is a value somebody has to type, and the rest are polish.

None of these came from the client. Anything Sarah raises in her session is logged separately, in
the script's own defect log, and feeds T29 (#6).

## Staging data after this run

The dry run wrote to the database. **Staging must be reset and re-seeded before the client
session**, or the script's expected results will no longer match what Sarah sees.

| Change | Detail |
|---|---|
| Supplier added | Riverstone Produce Co, contact Alex Tan-Whitmore |
| Supplier deactivated | Meridian Office Stationery |
| User added | Priya Raman, supplier role, linked to Meridian |
| Category added | Frozen Goods |
| Product added | BEV-1009 Iced Latte Cans 12pk, 20 in stock |
| Stock changed | Espresso Beans 1kg 3 → 2; Industrial Degreaser 5L 4 → 14 |
| Orders changed | PO-00043 approved; PO-00046 shipped; PO-00041 partly received; PO-00047 raised and submitted |
| Password | Staff password changed and changed back — net no change |

Re-seeding is `npm run seed` on its own. It truncates and reloads without dropping tables, so the
Supabase hardening survives and does not need re-running; only `db:reset` drops it.

## What this pass does not cover

- **Screen reader output.** Nothing here was listened to. Accessible names were read from the
  accessibility tree, which is not the same thing.
- **Zoom, reflow and small viewports.** Everything ran at one desktop size.
- **Excel itself.** The CSV was inspected byte by byte, not opened in Excel.
- **Accented characters in the export** — no such data exists in the seed.
- **Client judgement.** Whether the low stock report is the report Sarah needs, whether the wording
  makes sense to her staff, whether the workflow matches how NorthGate actually orders. None of
  that can be established by checking the software against its own specification, and all of it is
  what the client session is for.
