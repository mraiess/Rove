# Database design

## Implemented schema

[The migrator](lib/db.ts) applies checksummed SQL in order within a transaction under an advisory lock. Add migrations instead of changing applied files. The running schema uses PostgreSQL 17.

| Migration | Data and invariants |
| --- | --- |
| [001](db/001.sql), [002](db/002.sql) | Agencies, staff, sessions, invitations, vehicles, bookings, activity and command receipts. A return revision protects each clearance |
| [003](db/003.sql) | Agreement snapshots and ledger. Posting revisions serialize changes on a locked booking. A correction links a prior movement |
| [004](db/004.sql) | Hashed grants, accepted offer revisions and deduplicated customer requests |
| [005](db/005.sql), [006](db/006.sql) | Private originals, normalized previews, inspection slots and completed vehicle assignments |
| [007](db/007.sql) | Import batches deduplicated by agency and file fingerprint |
| [008](db/008.sql) | Agency defaults and pickup instructions. New reservations snapshot turnaround. A trigger sets blocked_until and a GiST exclusion enforces half-open occupancy for holds, confirmed rentals, active rentals and maintenance |
| [009](db/009.sql) | Guided inspection policy, report identifiers, customer review timestamps with agreement revision and inspection-linked requests |
| [010](db/010.sql) | Quote alternatives attached to one agreement revision. Trip acceptance records the selected choice |
| [011](db/011.sql) | One proposed schedule change per booking can be pending. Approvals reference the resulting agreement revision. A request can be withdrawn or declined |
| [012](db/012.sql) | Current handover assignee with a separate version. A change of vehicle or status resets the assignment. Revoked employees lose open tasks |
| [013](db/013.sql) | Deferred triggers mark the agency workspace as changed on committed writes. Indexed expiries and a per-actor version support lightweight refreshes |
| [014](db/014.sql) | Per-agency booking reference and closed status indexes support history pages. Partial index for unresolved customer requests |
| [015](db/015.sql) | Optional one-use recovery digest and creation time per password account. Session lookup by staff member |
| [016](db/016.sql) | A ten-minute incorrect-code window belongs to one trip grant. Revocation or replacement removes the counter |
| [017](db/017.sql) | Partial ledger index by agency and recording time for the owner register |
| [018](db/018.sql) | One optional agency site, unique address, visibility, revision and selected offers. Catalogue JPEGs have a composite foreign key to the agency and vehicle |
| [019](db/019.sql) | Private vehicle photos keyed by agency and vehicle. Each replacement gets a fresh UUID, normalized JPEG and thumbnail. A deferred trigger invalidates the workspace version. Removal leaves inspections and catalogue copies intact |

The first save reserves the address. The owner command locks the agency row, checks the revision and validates the vehicle and image references in the profile against that agency. The public query selects only published profiles and projects each chosen car to its public fields. A photo read requires the same public address and an image referenced in that published profile. Withdrawal retains the address and configuration.

[Daily register query](lib/register.ts) groups recent postings across the entire agency by local day and currency, including bookings outside the desk page. Thirty-one consecutive local midnights bound thirty days, including clock changes. A correction removes the reversed posting from its original day. Opening balances, requests and declined deductions are excluded. Held balances still include applicable imported funds. No register totals are stored separately.


A returned vehicle is physically blocked by its clearance flag. Actual clearance can release a vehicle early. Late-return risk is computed from outstanding rentals and scheduled pickups. No existing booking is silently moved. Currency and instructions are defaults for new work. Changing the guided inspection rule applies at the next handover.

## Broader design

The following table describes the longer-term domain model. Names below can differ from the current SQL.  Tenant-owned relations carry `agency_id`. Use tenant-scoped unique identifiers and composite foreign keys where needed to reject cross-agency references. Use UTC timestamps for events and each location's time zone for local input.

| Records | Important fields and relations |
| --- | --- |
| agencies, locations, memberships | Locale, currency, time zone, role and revocation |
| vehicles, categories, calendar_blocks | Agency vehicle identifier, operational state, resource, time range and source |
| customers, drivers | Contact details and authorized document references |
| quotes, quote_revisions, quote_options | Version, terms, validity and explicit hold reference |
| bookings, agreement_revisions, vehicle_assignments | Accepted terms, booking state, actual car and assignment interval history |
| inspections, findings, media_assets, acknowledgments | Assignment, phase, revision, angle, storage state and actor |
| charges, receipts, deposit_events, approvals | Currency, amount in minor units, status, reference and linked reversal |
| access_grants, requests, audit_events | Scope, expiry, revision, actor, correlation ID and reason |
| command_dedup, outbox, import_batches | Idempotency key, payload fingerprint, delivery state and import evidence |

## Integrity

- Enforce exclusion for overlapping active blocking intervals per vehicle using a range constraint. Use half-open intervals. Materialize turnaround into the occupancy interval. Expire holds transactionally before reusing capacity. Maintenance and unexpected delays that conflict with an existing booking create risk records for resolution.
- Check tenant ownership, state and revision inside each mutation. Index calendar by agency and vehicle, open deposits by agency and state, and audit by entity and time.
- Record immutable money postings and linked corrections. Lock the deposit balance when approving or settling. Pending actions reserve funds. Successful collections minus completed refunds and retentions yield held funds after corrections.
- Keep object keys private. A verified asset links to one inspection slot. Preserve superseded evidence according to confirmed retention policy.
- Apply migrations with representative synthetic data and verify constraints and restore. Establish retention and deletion rules before storing production identity documents.
