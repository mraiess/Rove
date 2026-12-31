# Product requirements

## Audience and outcome

An owner and a few employees at a small rental agency share an accurate view of availability, upcoming handovers and outstanding deposits. The customer can find current terms, pickup instructions, evidence and refund status from a private trip page.

## Requirements and acceptance

| ID | Requirement | Acceptance |
| --- | --- | --- |
| R-01 | Find and reserve a viable car by local date and time | Overlapping concurrent confirmations for the same car succeed once. Staff see the conflict and available alternatives |
| R-02 | Quote identifiable terms and track revisions | Acceptance binds to one current option with an agreed schedule, rental total, advance and deposit |
| R-03 | Capture condition on an actual vehicle assignment | Phone pickup and return inspections pair matching angles. Saved uploads survive reconnect and retries |
| R-04 | Handle exceptions without corrupting the rental history | Staff can review a late return, assign a replacement and preserve both vehicles' records |
| R-05 | Separate physical return, readiness and money | A returned car stays unavailable while awaiting clearance. An unresolved deposit stays visible |
| R-06 | Reconcile deposits and rental charges | Record receipt, approval, refund and retention separately. Concurrent actions cannot oversettle the deposit |
| R-07 | Give customers a private trip page | Customer sees current terms, can submit requests and sees a pending request clearly. Access is scoped and revocable |
| R-08 | Let owners operate and recover the agency | Owner can invite staff, import reviewed data, export agency records and trace sensitive actions |
| R-09 | Isolate records and evidence across agencies | Other agencies cannot access bookings, images or exports even with a known identifier |
| R-10 | Present Rove to prospective agencies and give each agency an optional public site for renters | Visitors can explore the product without a session. An owner can preview, publish and withdraw selected offers and dedicated photos at a stable address. A visitor can prepare an enquiry without creating a reservation or accessing the private desk |
| R-11 | Provide French and English throughout the visitor, staff and customer journeys | Changing language preserves the current view, form input, customer text, time zone, terms, stored currency and amounts |
| R-12 | Provide a night mode and check usability across phone and desktop | Both preferences survive a page reload. Users can reach all navigation, form actions and status labels without overlaps. Chart data stays accessible by keyboard. Printed customer statements retain light styling |
| R-13 | Add a photo while creating a vehicle and manage it later | The owner can preview, save, change or remove a photo. A failed upload leaves no partial vehicle. Staff can recognise the vehicle across the desk. Public reuse requires an owner-selected catalogue copy and publication. |

## Shift and trip acceptance

These are local design choices for owner and employee walkthroughs. They do not establish agency policy.

| Requirement | Observable outcome |
| --- | --- |
| R-01, R-02 | A date search respects holds, maintenance, cleaning and clearance. The selected dates carry into the booking. Rebooking copies the contact and car only. A competing reservation is rechecked on save. |
| R-03, R-04 | Staff can jump to any exterior view. The saved count excludes pending uploads and earlier phases. A late return and an affected pickup have separate paths to action. |
| R-04, R-05, R-08 | Dispatch can open the records behind a forecast date, distinguish future commitments from current availability and open one team member’s next assignments. |
| R-05, R-06, R-09 | Held balances reconcile with open, pending and settleable funds by currency. Owners can export corrected daily totals, including entries on older bookings. Employees cannot retrieve this aggregate. |
| R-07, R-09 | A customer with a confirmed or active rental can save its schedule. The event excludes the link, code, customer identity, terms and payments. |

## Success measures

During agency walkthroughs measure time to answer an availability query, complete a mobile handover and explain a deposit balance. Record incomplete inspections, unresolved booking conflicts and recourse to paper or chat. Establish targets with the launch agency after measuring its current workflow.

## Local implementation choices to validate

R-05, R-06 and R-08 keep held deposits and open customer requests in the regular desk view. Earlier closed records remain searchable in pages of 20. R-07 and R-09 include an explicit customer trip lock and a per-link incorrect-code limit. R-08 and R-09 include optional individual recovery codes with session revocation. Confirm the approach to lost codes, support and retention during agency acceptance.

## Decisions

Proposed defaults are specific-car bookings, one operating location, staff-recorded money and shareable customer links. Confirm country, languages, currency, document requirements, deposit authority and methods, photo policy, delivery commitments and notification rules before enabling dependent production behavior. Category commitments require their own validated capacity rules. Payment processing and automated messaging require provider decisions.

## Navigation, feedback and public visibility · R-01, R-07 to R-13

- The calendar stays the default desk. Staff can bookmark a tab, refresh and use browser history. Team administration stays owner-only. The automatic date range adapts to the display while preserving the focus date. An explicit range selection takes precedence.
- Field hints follow the selected language. Staff can cancel leaving a modified website from the desk link. Replacing or revoking a customer link, removing a pending device photo or withdrawing a time request requires confirmation.
- Owners control publication. Only the home page and currently published agency addresses appear in the sitemap. The example catalogue remains a demonstration.
- Match the [documented visual direction](docs/polish/CHECKLIST.md) in both languages and themes. Keep motion optional and status text legible without relying solely on colour.
