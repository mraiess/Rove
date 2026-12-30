# Test plan

| Level | Coverage |
| --- | --- |
| Unit | Half-open ranges, turnaround, local date conversion, quote totals, deposit invariants and allowed state transitions |
| Database integration | Concurrent reservation and refund, tenant-scoped foreign keys, stale writes, idempotency, migration and rollback rehearsal |
| API | Authentication, ownership, grant expiry, validation, safe errors and replay |
| Browser | Quote acceptance, pickup, extension, swap, return, owner approval and customer trip status |
| Field | Real phone camera and file selection, interruptions on weak networks, accessibility and one supervised agency rental |
| Operations | Backup and restore database and media together, job retries, derived statements and authorization after restore |

## Display and layout checks

Run `npm run verify` to include the [display scenarios](tests/appearance.spec.ts) and [formatting checks](tests/i18n.test.ts). After a production build, run `npm start` with local demo access enabled. In another terminal in this folder run `node scripts/review-layout.mjs`. The script launches Chromium on the loopback origin and creates two fictional demo agencies. It checks 17 views at 12 screen sizes in both languages and themes. It also checks selected accessibility rules on public and editor views. An unexpected exception, overflow or rule violation fails the run. Intentionally scrollable content such as a weekly calendar is excluded from the overflow check.

For field acceptance, repeat the French and English handover with an owner and an employee on real devices. Check camera prompts and permissions, browser-specific date entry, screen readers, bright sunlight, low light and paper output.

## Vehicle creation and photos

The [vehicle scenarios](tests/vehicle-photos.spec.ts) start from an empty agency. Check a touch camera control, invalid image, interrupted response after commit, retry, removal, duplicate plates, bilingual filters, a month-end date, new booking and recovery after reload. Invite an employee, verify read-only access to the photo, then revoke the account and check the original URL. A separate browser checks the quote before and after catalogue publication, independence of the copy and removal from the trip after withdrawal. [Database tests](tests/reservations.test.ts) cover invalid input, rotation, metadata removal, concurrent replacements, owner permissions and isolation. The restore drill compares full photo and thumbnail bytes.

## Public websites

Run `npm run verify`. [Public browser tests](tests/vitrines.spec.ts) cover anonymous browsing, French registration and login, phone filters and date validation, the owner editor, publication and subsequent 404 responses for both page and photo. They include automated accessibility checks. [Database tests](tests/reservations.test.ts) exercise role, revision, image and agency boundaries. Use synthetic contact details and keep outbound email and phone apps closed.

At 320, 375, 430, 768, 1024, 1140 and 1440 pixels wide and at 812 × 375 landscape, check the home, its Cautions panel, the sample agency, sign-in, registration and the owner editor with a car selected. Check horizontal overflow and ensure the primary actions remain reachable.

## Acceptance fixtures

- Two employees book the same interval. One succeeds and one receives an availability conflict.
- A late return endangers another pickup. The replacement keeps correct terms and assignment evidence.
- A phone disconnects mid-upload. The same inspection resumes with no duplicate confirmation.
- A deposit of 1,500 settles through a 1,200 refund and 300 retention. The balance is zero and retries leave totals intact.
- Returned vehicle stays unavailable until cleared. A booking grant never exposes a different rental.
- Restore a staging snapshot and reconcile active bookings, held deposits and accessible sample images.

## Reproducible local checks

Use [setup](SETUP.md) to start PostgreSQL. Run these from the project folder, or use `npm run verify` to run them in the order below.

| Command | Evidence |
| --- | --- |
| `npm run check` | ESLint, TypeScript, [time zone tests](tests/time.test.ts), [PostgreSQL scenarios](tests/reservations.test.ts) and the optimized Next.js build |
| `npm run browser` | [Playwright and axe checks](tests/desk.spec.ts) run the optimized build in Chromium on loopback port 3310. The test server creates and removes an isolated schema |
| `npm run rehearse` | [Local HTTPS](scripts/rehearse.ts) with demo disabled and a temporary certificate. Sign in as a new owner, upload and submit four exterior angles, verify customer preview permissions and revoke the link |
| `npm run restore-check` | The [recovery drill](scripts/recovery.ts) creates synthetic data, takes a dump and restores it into a separate database, then verifies the restored records and authorization |

For a separate local performance exercise run `npm run profile`. The [profile script](scripts/profile-workspace.ts) creates an isolated synthetic schema, times five unbounded reads, nine desk reads, nine history searches, nine batches of four simultaneous reads and 25 unchanged refreshes, and removes the schema. It reports JSON size before and after gzip. This measures server-side work on one machine. It does not time browser rendering or hosted network latency.

The database suite checks concurrent reservations and customer choices, idempotent writes, one-minute boundary conflicts, expiry, assignment races, rollback after a conflicting swap or extension, scoped customer reviews, disabled staff, ledger reconciliation and import deduplication. Time conversion tests include skipped and ambiguous local times.

The browser suite covers owner registration and staff invites, two independently authenticated employees racing for a vehicle, assignment and revocation, mobile navigation, acceptance of different quote options, approval of a later pickup, offline directions, interrupted photo upload and resumed readings, local draft isolation and removal across accounts on the same browser, report review, vehicle swaps, financial decisions, deposits after clearance, currency totals, exports and new agency settings. Automated axe rules cover selected WCAG 2.0 and 2.1 A/AA checks. The keyboard path uses Tab and Enter to find a booking, then Escape to close details and return focus to search. It also checks reopening a form with Space. Actual camera capture, assistive technology, slow mobile networks and agency rehearsal require separate evidence.

[History checks](tests/reservations.test.ts) include a multi-page dataset with unresolved questions, approvals, reversals, a foreign agency, a full export and a selected older record. A mobile browser test creates 41 cancellations and exercises paging, filters, trip revocation, account mismatch and currency-specific payment lookup. The trip test opens two links in the same phone tab and checks that locking clears the form. Parallel incorrect codes test the shared limit across customer reads and photo previews. Recovery tests exercise simultaneous use of the same secret, replacement, revocation, disabled accounts, other-device sign-out, password rotation and recovery in a 320-pixel browser.

See [agency walkthrough](AGENCY-WALKTHROUGH.md) for field checks. Record outcomes per device and role using fictional data.

## Dispatch and register checks

Run `npm run verify` after setup. [Dispatch tests](tests/dispatch.test.ts) cover both cleaning boundaries, repeated and skipped local times, a hold crossing midnight, distinct scheduled cars, due handovers and the calendar event. [Database tests](tests/reservations.test.ts) check role and tenant isolation, opening balances, reversals, approvals, currency separation and local midnight.

[Browser tests](tests/desk.spec.ts) exercise the direct Overview link, keyboard access to a chart and focus restoration, a 30-day CSV, date carryover and conflict filtering, repeat booking, unassigned work, phase-specific saved photos and private calendar download. For responsive checks open all six staff views with the 14-day chart, 30-day register and finder expanded. Check portrait widths 320, 375, 768, 1024, 1140 and 1440, plus 812 × 375 landscape. Only the chart or schedule region should scroll horizontally.
