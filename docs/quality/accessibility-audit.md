# Accessibility audit

Task T25 (issue #4), Sprint 2. Audited by Gurkirat Singh, 30 November 2026.

This records an audit of the five core screens against WCAG 2.1 A and AA, the fixes made in
response, and the two problems left open with the reasoning for leaving them.

## How it was tested

| | |
|---|---|
| Tools | Lighthouse 12.2.1, axe-core 4.10.2, manual keyboard pass |
| Browser | Chrome headless, 1366 x 900 |
| Lighthouse preset | `desktop` — SmartStock is used at a desk and in a warehouse office, not on a phone |
| Build under test | the **production** client bundle, not the dev server |
| Ruleset | `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` |

Auditing the production bundle mattered. The development server ships unminified modules and a
hot-reload client, so its performance figures describe a build nobody runs. The production bundle
was therefore served from a static file server with the API proxied behind it on one origin.

That indirection was needed because `server/src/config/session.ts` sets `secure: true` on the
session cookie when `NODE_ENV=production`, so a production-mode server on plain `http://localhost`
can never accept a sign-in. The cookie is doing exactly what it should; it just cannot be
exercised locally without TLS. Serving the production *bundle* with a development-mode API gives
honest asset figures and a working session.

Two measurements from that harness are **not** findings about the application:

- *"Enable text compression — 604 KiB"*. The local file server does not compress. Staging returns
  `Content-Encoding: br` from Render's edge, confirmed with `curl`.
- *"Missing source maps"*. Source maps are deliberately not published.

### Screens audited

`/login` · `/dashboard` · `/products` · `/purchase-orders` · `/reports`

Between them these cover a form, a dashboard of cards and charts, two data tables and the charting
screen — the four shapes every other screen is built from. `/login` was audited signed **out**;
the first attempt at it silently redirected to `/dashboard` because the session cookie was still
present, which would have reported the dashboard's result twice.

## Lighthouse

Scores before the fixes in this task, and after.

| Screen | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Login | 94 -> **94** | 100 -> **100** | 96 -> **96** | 82 -> 63 |
| Dashboard | 92 -> **89** | 96 -> **100** | 100 -> **100** | 82 -> 63 |
| Products | 91 -> **91** | 95 -> **100** | 100 -> **100** | 82 -> 63 |
| Purchase orders | 93 -> **94** | 95 -> **100** | 100 -> **100** | 82 -> 63 |
| Reports | 76 -> **76** | 95 -> **100** | 100 -> **100** | 82 -> 63 |

**Accessibility is now 100 on all five screens.**

**The SEO drop is deliberate and is an improvement.** Before, the only SEO failures were a missing
meta description and an invalid `robots.txt` — `/robots.txt` returned the application's HTML shell,
because the SPA fallback answers every unknown path. Both are now fixed. The only remaining SEO
deduction is `is-crawlable`, which fires because the app now says `noindex, nofollow` and serves a
`robots.txt` that disallows everything. SmartStock is an internal system behind a sign-in; it
should not be in a search index. The SEO category does not apply to it, and 63 with `is-crawlable`
as the sole failure is the correct result.

Performance movement of plus or minus 3 is run-to-run noise. Reports is addressed below.

## axe

| Screen | Before | After |
|---|---|---|
| Login (signed out) | none | **none** |
| Dashboard | `color-contrast` x 13, `svg-img-alt` x 8 — both *serious* | **none** |
| Products | `color-contrast` x 1 — *serious* | **none** |
| Purchase orders | `color-contrast` x 1 — *serious* | **none** |
| Reports | `color-contrast` x 2 — *serious* | **none** |

**No violations of any severity remain on any of the five screens.**

## Keyboard

| Check | Result |
|---|---|
| Sign in using only the keyboard | **Passes.** Tab, type, Tab, type, Enter lands on `/dashboard`. No pointer used |
| Visible focus indicator | **Passes.** 16 consecutive tab stops sampled on each of four screens; every one had a visible outline or box-shadow |
| Reach a primary action by keyboard | **Passes.** *Approve* on a pending order is tab stop 11; Enter opens the confirmation |
| Dialog semantics | **Passes.** `role="dialog"`, `aria-modal="true"`, `aria-label="Approve PO-00043?"`; focus moves into the dialog on open |
| Dismiss a dialog | **Passes.** Escape cancels and returns to the order |
| Keep focus inside an open dialog | **Fails** — see known issue 1 |
| Bypass the navigation | **Failed, now fixed** — there was no skip link; the sidebar is 8 stops before the content on every screen |
| Open a record from a data table | **Fails** on `/purchase-orders` and `/products` — see known issue 3. Not caught here because this pass sampled focus indicators and a dialog, not list traversal |

## Fixes made in this task

1. **Text contrast (WCAG 1.4.3).** `--subtle` was `#98a2b3`, giving **2.46:1** on `--surface-3`
   where 4.5:1 is required — it failed on every surface in the palette. It is now `#667085`
   (**4.76:1** worst case). No lighter grey reaches 4.5:1 on these near-white surfaces, so the
   subtle tier now matches `--muted`; it is kept as its own token so each call site still reads
   as intended. This single token accounted for all 17 contrast violations.
2. **Chart alternatives (WCAG 1.1.1).** Recharts marks every pie sector `role="img"` with no text
   alternative, so the dashboard donut announced as eight unlabelled images. The drawing is
   decorative — each slice is named, counted and colour-keyed in the legend beside it — so it is
   now `aria-hidden`. The bar and line charts needed no equivalent: recharts does not mark their
   shapes as images.
3. **Focusable content inside hidden content.** Fixing (2) exposed `aria-hidden-focus`: recharts
   puts `tabindex="0"` on the pie root, leaving a focusable element inside a subtree hidden from
   assistive technology. `rootTabIndex={-1}` takes the drawing out of the tab order as well.
4. **Skip link (WCAG 2.4.1).** Added to the shell, off-screen until focused.
5. **Document metadata.** Added a meta description, `noindex, nofollow`, and a real `robots.txt`.

## Known issues, not fixed here

T25 is scoped to checks and small fixes. These two are neither.

### 1. Focus is not trapped inside an open dialog — recommend fixing next

`Modal.tsx` sets `aria-modal="true"`, moves focus in on open and closes on Escape, but does not
constrain Tab. With the Approve dialog open, the first two stops are *Cancel* and *Approve order*;
the third leaves the dialog for the skip link and then the sidebar behind it. `aria-modal` tells
assistive technology to treat the rest of the page as inert, so what a screen-reader user is told
and where their focus actually goes disagree.

No task is blocked — every dialog action is reachable and Escape always cancels — so this is a
quality defect rather than a barrier.

Not fixed here because `Modal` is shared by eight screens, including approve, reject, receive and
deactivate, and there is no component or browser test suite to catch a regression in any of them
(section 18.1 of the project documentation records that gap). A focus trap is roughly fifteen
lines: hold the dialog's focusable elements, and on Tab at the last one move to the first, on
Shift+Tab at the first move to the last. It should land with a test that opens a dialog and tabs
past the end.

### 2. Layout shift on Reports

Reports scores **0.299 to 0.372** for Cumulative Layout Shift across runs, against a 0.1
threshold. The other four screens are 0.03 to 0.08 and pass comfortably. The shifting elements are
the results table, its footer and the breadcrumb: the table renders at its empty height and then
jumps when rows arrive. It is the one thing holding the Reports performance score at 76.

The fix is to reserve the table's height while loading rather than grow into it, which changes
loading behaviour on the newest screen in the build. That belongs in its own change with a
before-and-after measurement, not in an audit.

### 3. Data table rows are not reachable by keyboard — recommend fixing next

Found by the UAT dry run on 30 November 2026, after this audit was written, and recorded here
because it belongs with the other keyboard findings.

On `/purchase-orders` and `/products` the table body holds **no focusable elements**. Rows are
`<tr class="is-clickable">` with no `tabindex`, no `role` and no nested link or button, so a
keyboard user cannot open a record from either list. That is **WCAG 2.1.1 Keyboard, Level A** — a
barrier, not a rough edge.

It is confined to those two lists. `/alerts`, `/stock/receive`, `/users` and `/suppliers` all carry
a focusable button on every row. A manager can still reach a pending order from the dashboard
approvals panel and staff a receivable one from the receive queue, but there is no keyboard route
to an order that is received, rejected or cancelled, and none to a product detail page.

The fix is to render the PO number and the SKU as links to the detail route, which also corrects
the semantics: something that behaves like a link should be one. Deferred for the same reason as
known issue 1 — it changes shared table rendering used by six screens with no component test suite
to catch a regression.

See [the dry run record](../uat/UAT_DRY_RUN_2026-11-30.md) for how it was found.

## Against the issue #4 checklist

- [x] Five core pages pass axe and Lighthouse with no serious or critical issues — **0 axe
      violations and accessibility 100 on all five**
- [ ] Every core task can be done with a keyboard alone — **not met.** Sign-in, navigation and a
      confirmed approval were all completed without a pointer, and the dialog focus-trap gap
      blocks nothing. But the UAT dry run of 30 November 2026 found that opening a record from
      the purchase order or product list needs a mouse (known issue 3). This item was ticked on
      the strength of a sample; the sample missed it
