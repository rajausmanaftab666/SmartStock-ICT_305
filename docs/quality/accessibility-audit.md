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
| Ruleset | `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` |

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

| Screen | Before | After the fixes | Re-run with WCAG 2.2 |
|---|---|---|---|
| Login (signed out) | none | **none** | **none** (14 rules passing) |
| Dashboard | `color-contrast` x 13, `svg-img-alt` x 8, both *serious* | **none** | **none** (25 passing) |
| Products | `color-contrast` x 1, *serious* | **none** | **none** (23 passing) |
| Purchase orders | `color-contrast` x 1, *serious* | **none** | **none** (23 passing) |
| Reports | `color-contrast` x 2, *serious* | **none** | **none** (22 passing) |

**No violations of any severity on any of the five screens, under WCAG 2.2 AA.**

The re-run was done on 1 December 2026 against the production bundle of commit `3ea047a`, the same
way as the original pass. It therefore includes the two fixes that came out of user acceptance
testing: focusable table rows and the corrected settings wording.

### What the extra tag actually adds

Adding `wcag22aa` to axe-core 4.10.2 brings in exactly **one** new testable rule: `target-size`,
for 2.5.8. The three other WCAG 2.2 criteria this project cares about have no automated rule in
axe at all, so a clean axe run is not by itself evidence for them. They were checked separately and
are reported in the next section.

It is worth being plain about that, because "axe passes with the 2.2 ruleset" sounds like more
than it is.

### Results axe could not decide

`color-contrast` came back **incomplete**, not passing, on three screens: 15 nodes on the
dashboard, 15 on reports, 1 on products, 3 on login. Incomplete means axe declined to judge, which
is not the same as a pass.

Every one of those nodes is text drawn inside a chart: the donut centre figure and caption, and
the axis labels, which are SVG `tspan` elements. The reason given in each case is the same:
*"Element's background color could not be determined because element contains an image node."*
axe cannot resolve what sits behind text painted over an SVG.

Checked by hand instead: those labels use `--muted` (`#667085`) on the card surface. That is the
same token measured in the contrast fix below, where its worst case against any surface in the
palette is **4.76:1**, above the 4.5:1 required. The chart text therefore passes, but on a
measurement rather than on axe's say-so.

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

## WCAG 2.2 criteria checked individually

The A1 plan named four criteria from WCAG 2.2. Only one of them can be tested by a tool, so each is
recorded here with what was actually done.

### 2.4.11 Focus Not Obscured (Minimum), AA. **Passes**

The concern is a focused control disappearing behind a sticky header or footer when you tab to it.

Each screen has two elements that stick: the sidebar and the top bar. A script walked the tab order
on all four signed-in screens, focused each stop in turn, took its position, and asked the browser
which element was actually painted at that point. Between 19 and 30 stops were checked per screen,
**84 in total, and none was covered by either sticky element.**

The layout is the reason. The sidebar is a column beside the content rather than over it, and the
top bar sits above a scrolling region rather than floating on top of it, so nothing can slide under
either one.

### 2.5.8 Target Size (Minimum), AA. **Passes**

The only one of the four with an automated rule. `target-size` ran on every screen and appears in
the **passing** results each time, not as inapplicable.

Measured independently as well, because a rule reporting no violations can also mean it found
nothing to look at: every link, button, input and select on the four signed-in screens was measured,
and **none is smaller than 24 by 24 CSS pixels.** The smallest controls in the build are the table
row action buttons, which clear the floor.

### 3.3.7 Redundant Entry, A. **Passes**

The concern is a multi-step process asking you to type something you have already given it.

The three processes that run over more than one step were walked through:

- **Raising a purchase order.** The supplier is chosen once, and every line then inherits it. The
  product picker is already narrowed to that supplier, so nothing is re-entered.
- **Receiving a delivery.** The receive screen arrives with the outstanding quantity already filled
  in on each line. That is auto-population, which is what this criterion asks for.
- **Approving or rejecting.** Nothing from the order is re-typed; a rejection reason is new
  information, not a repeat.

The one place where something is typed twice is a password confirmation field, on the add user form
and on the change password form. That falls under the criterion's exception for re-entry that is
essential: the second box exists to catch a typing mistake in a value nobody can read back, which
is the case the exception is written for.

### 3.3.8 Accessible Authentication (Minimum), AA. **Passes**

The concern is a sign-in that demands a cognitive function test, such as remembering,
transcribing or solving something, with no way round it.

Checked on the sign-in page:

| Check | Result |
|---|---|
| CAPTCHA, puzzle or arithmetic challenge | None present |
| Paste into the password field | Allowed, not intercepted |
| Paste into the email field | Allowed, not intercepted |
| `autocomplete` on the email field | `username` |
| `autocomplete` on the password field | `current-password` |
| Fields set read-only to force typing | No |
| Show and hide control on the password | Present |

A password manager can fill both fields, and someone transcribing a password from elsewhere can
paste it and then reveal it to check. Nothing about signing in requires a user to recall or solve
anything beyond the password itself, which the criterion permits.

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

## Against the issue #4 checklist

- [x] Five core pages pass axe and Lighthouse with no serious or critical issues — **0 axe
      violations and accessibility 100 on all five**
- [x] Every core task can be done with a keyboard alone — sign-in, navigation and a confirmed
      approval were all completed without a pointer; the dialog focus-trap gap is recorded above
      and blocks nothing
