# Security review

Task T25 (issue #4), Sprint 2. Reviewed by Gurkirat Singh, 30 November 2026.

An OWASP Top 10 (2021) walk-through of the application, plus `npm audit` on all three package
trees, with a recorded decision for every high and critical finding.

This review is written against the **2021** edition because that is the version the tooling and
checklists used when it was carried out, and keeping one numbering throughout avoids quietly
renumbering findings halfway down the page. The A1 plan referenced the **2025** edition, so every
item below maps across as follows.

| 2021, used here | 2025, used in A1 | Note |
|---|---|---|
| A01 Broken Access Control | A01 Broken Access Control | Same position. In 2025 it also absorbs server-side request forgery |
| A02 Cryptographic Failures | A04 Cryptographic Failures | Moved down two places |
| A03 Injection | A05 Injection | Moved down two places |
| A04 Insecure Design | A06 Insecure Design | Moved down two places |
| A05 Security Misconfiguration | A02 Security Misconfiguration | Moved up three places |
| A06 Vulnerable and Outdated Components | A03 Software Supply Chain Failures | Renamed, broadened and moved up. 2025 covers the whole dependency, build and distribution chain, not only the version of a package |
| A07 Identification and Authentication Failures | A07 Authentication Failures | Same position, shorter name |
| A08 Software and Data Integrity Failures | A08 Software or Data Integrity Failures | Same position |
| A09 Security Logging and Monitoring Failures | A09 Security Logging and Alerting Failures | Same position, "monitoring" became "alerting" |
| A10 Server-Side Request Forgery | folded into A01 | No longer a category of its own in 2025 |
| no 2021 equivalent | A10 Mishandling of Exceptional Conditions | New in 2025. Covered in part by A05 below, where the production error handler is checked for leaking exception detail |

## npm audit

Run on 30 November 2026 against the committed lockfiles.

| Package tree | Production dependencies | Including dev |
|---|---|---|
| Root | 1 high | 2 critical, 1 high |
| `server/` | 2 critical, 4 high, 1 moderate | 4 critical, 7 high, 4 moderate |
| `client/` | **0 critical, 0 high**, 2 moderate | 3 high, 2 moderate |

The dev-only column matters far less: Vite, Vitest, tinypool, nanoid, source-map-js, concurrently
and shell-quote never reach a deployed machine. They run on developer laptops and in CI.

### Decisions on the production findings

Nothing here is dismissed as noise; each is recorded with why it is accepted for the release
candidate and what closes it.

| Advisory | Severity | Decision |
|---|---|---|
| `proxy-addr` — IP spoofing via an IPv4-mapped IPv6 trust subnet | **critical** | **Accepted.** This is the one that looked most alarming, because `app.ts` sets `trust proxy` in production. It trusts exactly one hop (`app.set('trust proxy', 1)`), not an address range, which is the configuration the advisory concerns. More to the point, the client IP is never used for an authorisation decision: there is no IP allowlist and no IP-based rate limiting, so a spoofed address grants nothing. Reached only through Express 4's dependency tree; the fix is Express 5, a breaking upgrade that does not belong in a release candidate |
| `tar` and `@mapbox/node-pre-gyp` — arbitrary file write via hardlink traversal | **critical / high** | **Accepted.** Pulled in by `bcrypt`, which uses node-pre-gyp at *install* time to unpack a prebuilt binary. Not reachable from any request handler. The attack needs a malicious archive during `npm install`, which is the supply-chain risk covered under A08 below, not a runtime exposure |
| `body-parser` — denial of service via trailing bytes after a compressed body | **high** | **Accepted with mitigation.** `express.json({ limit: '256kb' })` caps every request body. Fixing it outright requires Express 5 |
| `brace-expansion` — quadratic expansion causing CPU exhaustion | **high** | **Accepted.** Transitive through tooling glob handling; no request path passes user input to it |
| `zod` — memory exhaustion when validating oversized constrained collections | **high** | **Accepted with mitigation.** Every API body is validated by zod, and some schemas take arrays without an upper bound — `receiveSchema.lines` is `.min(1)` with no `.max()`. The 256 KB body cap stops an attacker delivering a collection large enough to matter, and all such endpoints require an authenticated session first. Worth upgrading zod when a patched 3.x is available; adding explicit `.max()` bounds to the array schemas would remove the dependency on the body cap |

**The client bundle ships no high or critical advisories**, which is the tree that reaches a
browser.

## OWASP Top 10 (2021)

| | Area | Assessment |
|---|---|---|
| **A01** | Broken access control | **Good.** Every route sits behind `requireAuth`, and role rules are enforced on the server rather than hidden in the menu. Verified by request, not by reading: a manager gets 403 on the admin and staff dashboards, inventory staff get 403 on the report endpoints in **both** JSON and CSV form, and a supplier gets 403 on both. Supplier scoping (BR11) is a `supplier_id` condition in the SQL where clause driven by the session, not a parameter the client can widen. Inventory staff cannot approve an order, including one they raised (BR8) |
| **A02** | Cryptographic failures | **Good.** Passwords are bcrypt hashed. The session cookie is `httpOnly`, `sameSite: 'lax'` and `secure` in production; TLS terminates at Render, with `trust proxy` set so the secure cookie is actually sent. The cookie is named `smartstock.sid` rather than the `connect.sid` default, so it does not advertise the framework. No secret is in the repository — `.env.example` is the only committed template |
| **A03** | Injection | **Good, and checked rather than assumed.** 29 query call sites use 197 `$n` placeholders. Three places build SQL by interpolation and all three were read: the seed script truncates a hardcoded table list; the purchase-order status update assembles `SET` fragments that are string literals with every value bound to a placeholder; and product and supplier sorting indexes a fixed `Record` keyed by a zod enum, with direction narrowed by a ternary to the literals `ASC` and `DESC`. No user-supplied string is ever concatenated into SQL. On the output side, CSV export neutralises formula injection — tested live against a product named `=HYPERLINK("http://evil.test","click")`, which exports apostrophe-prefixed and quote-doubled so Excel renders it as text |
| **A04** | Insecure design | **Good.** The nineteen business rules are enforced in the database transaction, not the UI. Stock cannot move without a matching `stock_movements` row in the same transaction (BR1), cannot go below zero (BR3), and receiving locks the order and its lines with `SELECT ... FOR UPDATE` before validating, so two concurrent receipts cannot interleave (BR9). Records are deactivated, never deleted (BR10) |
| **A05** | Security misconfiguration | **Gap — see finding 1.** `x-powered-by` is disabled and the production error handler returns `"Something went wrong on our end."` instead of the exception, so no stack traces leak. But no security response headers are set at all |
| **A06** | Vulnerable and outdated components | **Recorded above.** Known, with a decision each, and no high or critical in the client tree |
| **A07** | Identification and authentication failures | **Mostly good, one gap — see finding 2.** The session id is regenerated on sign-in, so a pre-login cookie cannot be replayed afterwards. A deactivated user is refused, and the check runs *after* the password check so the response does not reveal which accounts exist (BR19). `requireAuth` revalidates against the database on every request, so deactivating someone takes effect immediately rather than when their session expires. Passwords must be 8 to 72 characters. What is missing is any limit on failed attempts |
| **A08** | Software and data integrity failures | **Acceptable.** All three trees have committed lockfiles and CI installs with `npm ci`, so builds are reproducible from pinned versions. No CI step verifies package provenance or signatures; for a unit project that is proportionate, and it is the same exposure as the `tar` advisory above |
| **A09** | Security logging and monitoring failures | **Weak, accepted for this release.** There is no audit log of authentication attempts and no alerting. Business-critical actions are, however, inherently traceable: every stock movement records the user and timestamp, and purchase orders stamp who approved, rejected, shipped and received, with the time. So *what happened to the data* is reconstructable even though *who tried to sign in* is not |
| **A10** | Server-side request forgery | **Not applicable.** The server makes no outbound HTTP requests on behalf of a user. There is no URL input anywhere in the API |

## Findings

### 1. No security response headers — recommend fixing next

The application sets no `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`,
`Referrer-Policy` or `Strict-Transport-Security`. In practice that means the site can be framed
by any origin, so a clickjacking overlay could sit over the approve or deactivate controls, and
there is no second line of defence if a cross-site scripting hole is ever introduced.

React escapes by default and no code uses `dangerouslySetInnerHTML`, so there is no known XSS
hole today. These headers are defence in depth, not a response to a live defect.

The fix is small and self-contained — add `helmet` to the Express middleware stack, with the CSP
loosened only as far as the Google Fonts stylesheet requires. It is not in this task because
adding a dependency and a CSP to a release candidate needs its own test of every screen: a CSP
that is slightly too strict breaks fonts or charts in production while passing every server test.

### 2. No rate limiting or lockout on sign-in

`POST /api/auth/login` can be called without limit. Passwords are bcrypt hashed, which makes each
guess expensive, and the demo accounts are the obvious target. There is no account lockout, no
per-IP throttle and no delay after repeated failures.

Not fixed here for the same reason: `express-rate-limit` is a new dependency, and a limiter
interacts with `trust proxy` — misconfigured behind Render's proxy it would either throttle every
user as one address or be trivially bypassed. That deserves its own change and its own test.

### 3. Password policy is length-only

Eight characters minimum, 72 maximum, no complexity requirement and no check against known-breached
passwords. The 72 ceiling is correct — bcrypt silently truncates beyond it. Proportionate for an
internal system with four known users; worth revisiting if the system is ever opened wider.

## What is already strong

Worth stating plainly, because an audit that only lists gaps misrepresents the system:

- Access control is enforced in SQL and middleware, and was verified by request across all four
  roles rather than inferred from the code.
- No secret has ever been committed. `.env` is ignored, `.env.example` is the only template, and
  this task also added the planning documents to `.gitignore` so a stray `git add -A` cannot
  commit one.
- 137 server tests cover all nineteen business rules, including the refusals — receiving more than
  is owed, approving your own order, opening another supplier's order.
- `supabase-hardening.sql` has been applied to the hosted database.
- CSV formula injection is neutralised, and that was confirmed against a live hostile value rather
  than only in a unit test.

## Against the issue #4 checklist

- [x] OWASP Top 10 checklist and npm audit have no open high or critical finding without a
      recorded decision — every one is listed above with its reasoning, and the two security gaps
      found by the walk-through (no security headers, no sign-in rate limiting) are recorded with
      the reason each is deferred and what closing it involves
