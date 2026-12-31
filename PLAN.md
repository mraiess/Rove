# Development plan

The local application covers packages B–G and I–K, plus the automated checks in H. The next acceptance work is an [agency walkthrough](AGENCY-WALKTHROUGH.md) and verification on real devices. A public deployment has not been performed. The packages describe a single product.

| ID | Depends on | Work and exit evidence |
| --- | --- | --- |
| A | Product brief | Walk through booking, handover, exceptions and settlement with an owner and employee. Record policy decisions and visible screen states |
| B | A for role rules | Establish repo, stack, CI, migrations, tenancy, sessions and audit. Prove role and tenant isolation |
| C | B | Deliver fleet, quotes, holds, bookings and reassignment. Prove conflicting writes commit once |
| D | C | Deliver mobile evidence, comparison, recovery and readiness. Prove interrupted upload and swap history |
| E | B, C | Deliver ledger, approvals, partial refunds and statements. Reconcile concurrent and replayed actions |
| F | C, D, E | Deliver private customer trip page and requests. Prove scoped access, revisions and expiry |
| G | C, D, E | Deliver owner dashboard, maintenance, reviewed imports and exports. Reconcile imported balances and affected bookings |
| H | B–G | Run integrated acceptance, accessibility, physical device testing, backup restore and deployment rehearsal |
| I | B, C, G, H | Present Rove publicly and give each agency a separate opt-in catalogue. Verify owner-only editing, pre-publication privacy, cross-agency isolation, publication, enquiries and withdrawal |
| J | B through I | Localise staff, public and trip screens, add persistent light and dark themes and check critical workflows, keyboard access and layout across languages |
| K | C, D, I, J | R-13, R-09 and R-10. Create a car with a private photo, manage it from Fleet and explicitly copy it to a public offer. Check a new agency as well as the demo. |
| L | B through K | R-01 through R-13. Audit the complete desk and public paths with isolated fixtures, measure first, polish and repeat the checks. |

## Final polish · 31 December 2026

Package L covers R-01 through R-13. See the [screen inventory and design direction](docs/polish/CHECKLIST.md), [comparison gallery](docs/polish/index.html) and [audit report](docs/polish/REPORT.md) for evidence, scope and outstanding field work. Kept the operating policies, permissions and data model. No live migration, deployment or new service.

The production build passed lint, type checking, 34 unit and integration tests, 38 Chromium scenarios, the HTTPS rehearsal and the two-agency restore drill. All data for the verification came from local fixtures.

## Fleet photos and first rental · 30 December 2026

Package K implements R-13 with R-09 and R-10. An owner can [create the first vehicle](components/vehicle-photo.tsx) in the calendar, fleet or overview, leave the photo empty, or supply one from a file or a touch device. Staff have read access to their own fleet. [Migration 019](db/019.sql) keeps one private image and thumbnail per vehicle. Existing demo artwork remains a fallback. No inspection files are reused. Changing the private photo leaves the published copy intact.

- Two successive local migration runs succeeded. [Database coverage](tests/reservations.test.ts) checks ownership, tenant boundaries, idempotency, image metadata, rollback, stale changes and simultaneous updates.
- [Browser coverage](tests/vehicle-photos.spec.ts) now starts from empty agencies. It covers selection, preview, retry after the response is lost, bilingual filters, month-end booking, mobile screens, staff access and explicit publication followed by withdrawal.
- The [layout check](scripts/review-layout.mjs) now exercises 17 views, including empty, preview, saved and editing states for fleet photos. The final build passed all 816 combinations across 12 viewport sizes, two languages and two themes. See [captures and open checks](UI-UX-REVIEW.md).
- The 30 December checks passed lint, type checking, 32 Vitest tests and the production build. Chromium closed a tab on initial navigation during the first run. Running `npm run browser` separately from layout checks passed all 30 scenarios in one run. Then `npm run rehearse` and `npm run restore-check` passed, including the private vehicle photo, thumbnail and isolation between two restored agencies.

## Language and night mode · 30 December 2026

Package J implements R-11 and R-12. The [appearance provider](components/appearance.tsx) and [shared colours](app/appearance.css) cover the public pages, the staff desk, owner editor and private trip. [Translation helpers](lib/i18n.ts) format interface copy separately from saved values. No schema change is required.

- The [interface review](UI-UX-REVIEW.md) records findings, fixes and limitations. Reproduce the workflows with `npm run verify` and the layout checks with `node scripts/review-layout.mjs` on the local demo build.
- [Unit checks](tests/i18n.test.ts) cover translated errors, amounts and the calendar event. [Browser checks](tests/appearance.spec.ts) switch language with an unfinished form, with an active filter and on a live quote. Guest and staff run in independent browser contexts. Six navigation destinations are checked with both languages at six widths.
- On 30 December 2026 `npm run verify` passed lint, type checking, 30 Vitest tests, the optimized build, all 26 Chromium scenarios, the isolated HTTPS rehearsal and the two-agency restore. The separate layout run passed 624 combinations. The review records an additional 45 dialog width checks and the limits of browser testing.

## Public websites · 30 December 2026

Package I covers R-10 with R-08 and R-09. The [two audiences](brainstorm/007-vitrines.md) have separate paths. An anonymous visit to the [Rove homepage](components/public/rove.tsx) shows interactive sample data. The staff desk lives at `/app`. Previous links to Overview and staff invitations still open the desk. The French [editor](app/app/vitrine/page.tsx) supports a private draft, preview, confirmed publication and withdrawal. The [agency page](components/public/agency.tsx) shows the selected offers and prepares an enquiry for the visitor to send. There is no automatic booking or outbound messaging.

- Run `npm run migrate` for [migration 018](db/018.sql). [Publication checks](lib/publication.ts) cover ownership, agency-scoped vehicle and image selection, stable addresses and revisions. Separate catalogue images are visible only when referenced on the published site.
- `npm run verify` passed lint, type checking, 28 Vitest checks, the optimized build, 23 Chromium scenarios, the local HTTPS rehearsal with demo disabled and a restore of two synthetic agencies. [Public browser scenarios](tests/vitrines.spec.ts) cover sign-up and login, date errors, anonymous browsing, photo visibility, publication and withdrawal. The [database suite](tests/reservations.test.ts) covers independent agencies, role restrictions, retries, stale writes and image replacement.
- Checked all 48 layout combinations in [the test guide](TESTING.md) against the optimized local build. Automated accessibility checks on the home, sample agency and registration found no violations of the selected WCAG A and AA rules at 390 and 1400 pixels. The checks supplement physical-device and agency acceptance, which remain open.
- No real agency was published. Hosting, public contact details, image permissions and handling of actual incoming enquiries require review before launch.

## Implementation record · 29 December 2026

| Scope | Running behavior | Evidence |
| --- | --- | --- |
| B · Identity and tenancy, R-08, R-09 | Owner registration, expiring employee invites, role checks, account revocation, per-agency records and recent activity. The owner can assign the next handover. Employees can take and release their own work. | [Identity](lib/auth.ts), [commands](lib/desk.ts), [assignment migration](db/012.sql). Race coverage for two staff members claiming the same task |
| C · Availability, R-01, R-02 | Staff quote up to four specific cars with separate prices and deposits. One acceptance binds the selected option and revision. Only explicit holds consume quote capacity. New rentals capture the configured turnaround. | [Offers](lib/offers.ts) and [occupancy](db/008.sql). Tests cover competing choices, stale prices, expiry, and a one-minute cleaning conflict |
| D · Handover, R-03, R-04, R-05 | Camera and file selection, an account-specific device draft list, resumable uploads, matched views, guided policy and documented exceptions. A swap preserves the original car’s evidence and requires a separate replacement pickup. Returns require clearance. | [Inspection UI](components/inspection.tsx), [evidence checks](lib/evidence.ts), [assignments](db/006.sql). Tests cover a dropped upload, reload, retry, mileage checks and swap rollback |
| E · Money, R-06 | Manual rental receipts, advances, refundable deposits, partial refunds, approval or rejection of a deduction, owner corrections and statements. Deposits are grouped by currency and by the next collection, settlement or owner decision. | [Ledger service](lib/accounts.ts) and [balance calculation](lib/money.ts). A 1,500 deposit settles through a refund of 1,200 and approved retention of 300. Tests check replays, concurrent writes and corrections |
| F · Customer trip, R-02, R-07, R-09 | Separate access code, revocable seven-day link, offer comparison, saved pickup directions, printable statement, inspection acknowledgment and questions. Customers can propose or withdraw a later pickup or return. Staff can approve without a price change or decline with a response. | [Trip access](lib/trips.ts), [schedule changes](lib/changes.ts). A conflicting extension preserves both the original agreement and pending request. A submitted review references the report and agreement shown |
| G · Operations, R-04, R-05, R-08 | Overview shows handovers, risk, overdue rentals, customer follow-up, clearance and deposit review. Owners configure defaults, preview imports, trace opening balances, export records and review recent activity. | [Daily desk](components/overview.tsx), [CSV transfer](lib/transfers.ts). Batch retries preserve the opening amount once. JSON exports omit credentials and binary photos |
| H · Integrated checks | Real PostgreSQL transactions, optimized build, isolated Chromium tests, automated accessibility rules and a local restore drill. | [Test guide](TESTING.md), [workflow tests](tests/desk.spec.ts), [database tests](tests/reservations.test.ts) and [recovery](scripts/recovery.ts) |

## Additional local work · 29 December 2026

- **B · R-08, R-09** · Staff can change passwords, end other sessions and issue, replace or revoke an offline recovery code. [Credential handling](lib/auth.ts) and [schema 015](db/015.sql) support a single successful use, even under concurrent recovery. Losing both password and code still needs a support policy.
- **E, F, G · R-05 to R-09** · [History reads](lib/records.ts) and [staff search](components/history.tsx) retain every open booking, outstanding deposit and unanswered request on the desk. The desk loads the latest 20 closed references and pages earlier settled records on demand. A selected older statement remains refreshable. The owner export still includes every booking. This changes retrieval only and does not delete or archive stored data.
- **F · R-07, R-09** · [Customer trip](app/trip/page.tsx) can be locked on a shared device. A different link resets the form and private view. [Grant checks](lib/trips.ts) pause access after ten incorrect codes in ten minutes. Staff see the pause and can replace the link. [Browser response headers](next.config.ts) disable framing and outbound referrers.

## Dispatch, charts and customer updates · 30 December 2026

The [shift scenarios](brainstorm/006-operations-and-visual-design.md) extend packages C–H. All figures use agency records. Calendar remains the default staff view. The [Overview link](http://127.0.0.1:3300/app#overview) opens the dashboard directly.

| Requirements | Implementation | Acceptance evidence |
| --- | --- | --- |
| R-01, R-02 | [Common availability rules](lib/dispatch.ts), exact-period vehicle search, new bookings from a result and repeat contact entry | A competing block removes the car from results. Saved contact and car carry into a new draft without the former price. |
| R-03, R-04, R-05 | [Photo guide](components/inspection.tsx), pickup and return counts, [interactive charts](components/charts.tsx), daily manifests and fleet filtering | Interrupted upload, resumed photo and a fresh return phase. Chart selection with Enter and focus restoration. |
| R-04, R-08 | [Team workload and booking queues](components/operations.tsx), assignment details, next commitment and owner activity search | Unassigned work opens the correct booking. Conflicting handover claims still allow one winner. |
| R-05, R-06, R-09 | Held balance breakdown and [daily register](lib/register.ts) with a bounded per-currency browser CSV | Database checks cover local midnight, two currencies, reversals, approvals, opening balances, dates outside the window and staff isolation. Browser checks cover the 30-day file. |
| R-07, R-09 | [Customer steps](app/trip/page.tsx) and [one-time calendar event](lib/trip-calendar.ts) | A confirmed trip downloads UTC times and keeps its event ID after revision. Offers cannot export an unconfirmed trip. No customer identity, instructions, access link or code in the file. |

### Verification on the optimized build

- `npm run verify` passed lint, type checks, all 27 Vitest checks, the production build and 20 Chromium scenarios. The loopback HTTPS rehearsal passed with demo access disabled. Restore verified image bytes, records and isolation between two synthetic agencies. Migrations through [017](db/017.sql) were reapplied successfully.
- A separate Chromium pass with reduced motion checked six staff screens across 320 × 690, 375 × 815, 768 × 980, 1024 × 820, 1140 × 800, 1440 × 1024 and 812 × 375. All 42 checks passed without page, navigation or panel overflow. Additional axe checks on the 14-day chart, manifest, finder, phone Overview, inspection and customer trip returned no violations under the WCAG 2.0/2.1 A and AA rules tested.
- `npm run profile` used 25 cars, 3,600 closed rentals and 10,800 ledger entries. The owner desk with the register returned 37,258 JSON bytes, compared with 5,869,775 for full history. The local median desk read was 37.6 ms, four concurrent reads took 63.7 ms until all completed, earlier search took 23.1 ms and unchanged refresh took 4.0 ms. Full history took 330.6 ms. These local measurements exclude network transit and client rendering.
- The [agency walkthrough](AGENCY-WALKTHROUGH.md) includes physical cameras, offline retries, calendar import behavior and actual staff practice. These remain open.

## Earlier verification · 29 December 2026

Node 24 and PostgreSQL 17 on loopback. All sixteen migrations applied to the existing development database, then ran again without changes. Fresh test schemas run migrations twice. `npm run check` passed lint, types, 23 Vitest tests and an optimized build. `npm run rehearse` exercised the optimized build over loopback HTTPS on port 3320 with demo access disabled, including registration, a four-photo pickup, preview access, revocation and sign-out. `npm run restore-check` restored synthetic records including private photo previews and verified cross-agency denial.

A synthetic [workspace profile](scripts/profile-workspace.ts) used 25 cars, 3,600 returned bookings and 10,800 postings. The desk returned 37,120 bytes of JSON, compared with 5,869,775 bytes for full agency history. A repeated lookup of customer grant status had slowed full-history reads. Combining it with the expiry lookup restored the full read to approximately 318 ms on this machine.

| Local database exercise | Samples | Median |
| --- | ---: | ---: |
| Unbounded agency history | 5 | 318.1 ms |
| Desk with recent closed records | 9 | 21.9 ms |
| Search earlier bookings | 9 | 22.4 ms |
| Four simultaneous desk reads, time until all complete | 9 | 36.7 ms |
| Unchanged authenticated refresh with no body | 25 | 4.9 ms |

This synthetic cohort has no outstanding work. Active rentals, maintenance blocks, unanswered questions and unsettled deposits can increase response size. These are local server measurements, excluding client rendering and network transit. Results vary with hardware and load.

The combined `npm run verify` command passed. All 17 Chromium scenarios passed, including employee allocation, clearance before deposit settlement, draft isolation across accounts, mobile history, password recovery, trip locking and keyboard focus restoration. A separate desktop check verified that a customer choice refreshes the staff view and an unchanged poll returns only the server clock.

Screen checks covered all six staff views at 320, 375, 768, 1,024 and 1,140 pixels. No page or navigation overflow remained. Browser emulation and automated accessibility checks cover only part of field acceptance.

## Decisions used locally

- One operating time zone per agency. Zero default cleaning minutes for compatibility, configurable to 1,440 minutes. An actual return requires manual clearance. The owner can change the guided inspection policy. New signups start with it enabled. Existing and demo agencies retain the optional workflow.
- MAD is the initial currency. EUR, USD and GBP are selectable. All entries represent off-platform transactions. Customer time requests preserve the original price. A separately agreed extension can add a staff-recorded fee.
- Photo originals and previews are private PostgreSQL records. Failed uploads and draft readings may persist on the same browser profile. Customer and staff links are shared manually. A loopback address cannot reach a different device.

## Remaining work

1. Complete A and the field portion of H with a real agency. Confirm market, languages, operating hours, proof rules, documents, employee roles, deposit authority, currencies and retention. Measure actual workflow times.
2. Rehearse hosted HTTPS staging, camera behavior on target phones, keyboard and screen-reader use, interrupted connections and recovery from realistic volumes. Validate local draft cleanup on actual shared phones and confirm long-term evidence retention.
3. Recheck concurrent desks and long histories under hosted load. Determine archival and retention rules. Set up hosted CI, identity verification for users who lose both credentials, monitoring, backups and an operational restore procedure under a chosen host. Review grant abuse protections and traffic limits before public access.
4. Choose production storage and any messaging, payment, category-capacity or delivery commitments only after the relevant agency and provider decisions. See [design and development plan](DESIGN-AND-DEVELOPMENT-PLAN.md).
