# Car rental SaaS · Design and development plan

Source [Product brief](PRODUCT-BRIEF.md). This is a proposed design for an owner and a small team running a rental agency. The work packages build toward one complete product. The market, agency policies and technology choices below require review.

## 1. Product and operating model

The agency has one shared workspace for quotes, reservations, vehicle assignments, handovers, returns and deposits. The customer has a private trip page with the current agreement, directions, requests, inspection evidence and settlement. Each team member has their own account. The owner sees work that needs intervention and can trace changes to the person who made them.

Design for one operating location per agency as the initial configuration of the product. Store location, time zone, currency and language explicitly. Give each booking its own agreed currency. Use office pickup and a manually shareable trip link as proposed defaults. The design includes agency-configured pickup and return locations. Employee delivery scheduling, automated messaging and integrated payments depend on agency requirements and provider selection.

| Role | Main permissions |
| --- | --- |
| Owner | Configure rates, fleet and policy, invite or revoke staff, approve deductions and exceptions, review balances, export agency records |
| Employee | Quote, reserve, assign vehicles, run inspections, record authorized receipts and refunds, clear cars within assigned permissions |
| Customer | View and accept their current terms, send requests, flag inspection findings, view shared evidence and statements |
| Platform operator | Provision tenants and administer service health. Agency record access requires a separately authorized, auditable support procedure |

Apply role checks on the server for every read and write. An employee may record a refund against an authorized amount. A deduction stays pending until approved by an owner. The policy for who can issue a refund remains an agency decision.

## 2. Interface and rental workflow

| Surface | Primary action | Information needed at that moment |
| --- | --- | --- |
| Today | Handle the next pickup, return or exception | Due time, car and readiness, next affected booking, assigned employee and action |
| Fleet calendar | Find and reserve a viable car | Exact local times, holds, bookings, turnaround buffers, maintenance and late-return risk |
| Booking | Confirm or revise the agreement | Customer, quote version, price, advance, balance, deposit, assigned vehicle history and timeline |
| Mobile handover | Capture and confirm condition | Correct vehicle, fuel, mileage, guided photo angles, upload status, and customer acknowledgment |
| Return review | Record receipt, inspect and clear the car | Comparison by matching angle, missing evidence, observed discrepancies and outstanding work |
| Deposit inbox | Resolve or follow up on money held | Original receipt, remaining held amount, pending actions, approvals, refund references and history |
| Customer trip page | Act on the current stage | Compare quote options, find pickup, request a change, review inspection, track settlement |
| Setup and settings | Prepare the agency to operate | Fleet and booking import preview, rates, locations, staff, document settings and notification preferences |

Use a responsive staff workspace and a narrow-screen customer and camera flow. Support keyboard operation, visible focus, readable contrast, text labels for statuses, and recoverable form errors. Show upload progress per photo. Offer file selection alongside camera capture. Keep display language and local date formatting configurable. A pickup pass may be saved for weak connectivity and should contain only directions, contact details and the booking reference.

### Quote and reservation

Staff enter times, location and vehicle requirements. The quote lists the rental total, fees, advance, refundable deposit, mileage and agreed policy. A versioned quote can contain several alternatives. Accepting one option checks availability and the quote version in the same transaction that confirms the booking or records a request for staff confirmation, according to agency policy. A quote holds capacity only when staff explicitly create an expiring hold. Cancellation releases future capacity and opens financial review when money has been collected.

### Pickup and active trip

Staff confirm the actual vehicle, record opening mileage and fuel, capture the required angles, and reconcile amounts due with receipts. Customer acknowledgment records which terms and inspection revision they saw. Confirm pickup once required evidence and policy checks pass. Record authorized exceptions with a reason. The customer can request a late pickup or extension from the trip page. Until staff confirm the change, the current agreement stays visible.

An extension rechecks vehicle availability. For an active swap, close the outgoing assignment with its own inspection and open a new assignment for the replacement. For a pre-pickup substitution, record the planned assignment change and agreed terms. Preserve prior terms and vehicle history.

### Return and close

Record physical receipt first. Compare pickup and return photos within the same vehicle assignment. Record fuel, mileage and findings, with reasons when evidence is missing. Staff clear the car after inspection, cleaning and any required maintenance. Financial settlement proceeds separately. The customer sees the return confirmation, shared findings, itemized statement and deposit status. A later correction creates a linked adjustment and an updated statement.

## 3. State and data design

Keep the following state tracks independent and record transitions with actor, time and reason where relevant.

| Track | Main states and transitions |
| --- | --- |
| Quote | Draft → shared → accepted, expired or withdrawn. Revisions retain the terms previously shared |
| Rental | Reserved → out → returned. Reserved can become cancelled or no-show. Closing the rental record depends on agency policy and outstanding work |
| Vehicle readiness | Ready → out → turnaround → ready. A maintenance block prevents handover until cleared |
| Inspection | Draft → submitted → confirmed. Corrections are linked revisions with a recorded author |
| Deposit | Expected → collected → partly or fully settled. Reviews and refunds in flight appear as separate actions |
| Customer request | Submitted → accepted, declined or withdrawn. Acceptance points to the resulting booking revision or settlement action |

### Records and relationships

- **Agency, location, membership and invite** define the tenant, operating settings and access.
- **Vehicle, category, calendar block and assignment** describe inventory, occupancy and the history of vehicles attached to a rental.
- **Customer, driver, quote revision, booking, agreement revision and request** capture the parties, terms and decisions. Store references to sensitive documents separately with tighter access.
- **Inspection, damage finding, photo asset and acknowledgment** link condition evidence to the actual vehicle assignment and pickup or return event.
- **Charge, receipt, advance allocation, deposit movement, approval and refund attempt** retain money events. Statements are reproducible from immutable postings and linked adjustments.
- **Audit event, import batch, customer access grant and delivery outbox** record history, bulk changes, scoped access and asynchronous work.

### Availability rules

Use time intervals with inclusive starts and exclusive ends. Store UTC timestamps and the relevant operating time zone. Resolve ambiguous local times before confirmation. Count reserved occupancy, explicit holds, turnaround and maintenance against the same vehicle timeline. Treat an out or unready car as unavailable for immediate pickup and flag upcoming reservations at risk. Preserve existing reservations when a delay creates a conflict, then have staff resolve the conflict explicitly.

For specific-car reservations, use a database-enforced non-overlap rule for blocking intervals, scoped to agency and vehicle. Apply it to booking, reassignment, extensions and maintenance scheduling. Lock or retry conflicting changes in a predictable order. Keep holds and their expiry checks consistent inside the availability transaction. If category reservations are confirmed at launch, check that all overlapping commitments can be assigned across eligible cars for their full intervals. Validate that rule when category capacity changes. Proposed launch default is specific-car booking, with category quotes available for comparison.

### Money rules

Represent money in integer minor units with explicit currency and rounding rules. Track a rental advance as payment applied to rental charges. Track refundable deposits separately. Remaining held deposit equals successfully collected funds minus completed refunds and finalized retentions, adjusted by linked corrections. Pending refund and retention requests reserve their share of the held amount until resolved. Verify balances and permissions in the same transaction as the posting. Retried submissions and provider callbacks must resolve to the same event. Record card authorizations separately from collected money if integrated card holds are approved.

## 4. Technical design

| Area | Proposed approach |
| --- | --- |
| Application | TypeScript web application with staff and customer routes, a server API, and one deployable service for core business transactions |
| Database | PostgreSQL with versioned migrations, tenant-scoped relations and database constraints |
| Media | Private S3-compatible object storage, scoped uploads and short-lived download authorization |
| Background work | Database outbox and worker for photo processing, exports and approved notifications. Retry with backoff, surface repeated failures for review |
| Authentication | Established session and identity libraries for staff. For customers, use revocable, expiring grants scoped to one booking, with verification for sensitive records or actions |
| Deployment | Separate development, staging and production environments. Validate migrations and restore procedures on staging before rollout |

Keep availability, payment and inspection transitions in domain services behind the API. Define command contracts for quote acceptance, reservation and reassignment, handover confirmation, return clearance and deposit settlement. Use entity revisions for stale edits and idempotency keys for submitted commands. Return actionable errors for availability conflicts, incomplete evidence, insufficient deposit balance and stale terms.

Issue photo upload slots for an authorized inspection. Validate file type, size and decoded content, generate safe previews and record object metadata against each slot. Confirm completion only when the server has verified the expected object. Show saved, uploading, pending and failed states per slot. Recover drafts and queued uploads where the device supports local persistence. Once connected, recheck booking and inspection revisions before applying queued work. Clean up abandoned uploads according to retention settings.

Scope every database query, customer grant, export and media URL to its authorized agency and resource. Record access changes, booking revisions, handover confirmations and monetary actions. Keep personal details and token values outside application logs. Design exports, revocation, retention and deletion together so traces required for an active dispute can be handled under confirmed agency policy. Backups cover database and photos, with a tested procedure for matching restored records to stored objects.

## 5. Development sequence

Each work package produces testable behavior used by later work. Shared contracts and acceptance scenarios connect them to the same product.

| Work | Depends on | Deliverable and exit check |
| --- | --- | --- |
| A · Workflow and interaction design | Product brief | Review the staff calendar, mobile handover, trip page and deposit views with an owner and employee. Record policy choices and exercise the scenarios in section 6 |
| B · Tenant and application foundation | A for access model | Set up schema, environments, authentication, roles, audit and CI. Verify cross-tenant denial, revoked access and migration checks |
| C · Fleet, quote and reservation | B | Implement fleet and calendar, quote revisions, holds, booking and replacements. Simultaneous overlapping reservations produce one confirmed booking |
| D · Inspections and readiness | C | Deliver guided phone capture, interrupted-upload recovery, evidence comparison and return clearance. Reassignment preserves each vehicle's condition history |
| E · Charges and deposits | B, C | Implement advances, ledger, owner approvals, partial returns and statements. Concurrent and retried actions reconcile to the same balance |
| F · Customer trip page | C, D, E | Deliver scoped links, agreement review, pickup pass, requests and settlement. A pending change keeps the original terms and an expired link denies access |
| G · Agency operations | C, D, E | Add Today, risk flags, maintenance, deposit inbox and imports and exports. Dry-run an import and reconcile open bookings and deposits before approval |
| H · Integrated acceptance and operations | B through G | Exercise the complete rental in staging. Verify device workflows, restore, permissions, and deployment and incident runbooks |

Capture synthetic sample bookings and evidence early so tests and walkthroughs cover the same scenarios. Design the ledger and media interfaces while the calendar is being built. Integrate through normal booking and return screens as soon as their dependencies exist.

## 6. Verification and launch criteria

| Scenario | Required observation |
| --- | --- |
| Concurrent reservation and extension | Overlapping writes yield one valid placement. Staff see the conflict and eligible alternatives |
| Late return and next pickup | The next booking stays visible and at risk. A swap preserves vehicle assignments, terms and the separate photo records |
| Interrupted upload | Staff resume only pending photos after reconnecting. Duplicate submission creates one confirmed inspection. Required missing evidence stays visible |
| Partial refund and retention | Using a fictional 1,500 deposit, a 1,200 completed refund and 300 approved retention close the balance exactly. A retry or simultaneous refund cannot exceed funds held |
| Return before clearance | Returning the car updates its physical status. The car cannot go out again until it is cleared, even when the deposit is settled |
| Tenant and customer isolation | Another agency or a customer with a different booking cannot open records via direct routes, downloads, exports or forwarded access beyond the grant |
| Business continuity | Restore a staging copy, reconcile booking and ledger counts, open sample photos and verify access rules after restoration |
| Agency usability | Owner and employee complete the rental and exception workflow on target phones and desktop, and a customer can use the trip link without staff guidance |

Run unit tests for intervals, time zones, transitions and money. Run integration tests for database concurrency, authorization, migrations, storage and retries. Run browser tests for the staff and customer journeys, then verify actual camera capture and reconnect behavior on agency devices. Exercise slow upload and partial failure in staging. Review accessibility, monitor booking conflicts, failed jobs and refunds awaiting reconciliation, and document who responds. Agree recovery and performance targets with the launch agency before production acceptance.

## 7. Decisions to close

| Decision | Proposed planning default | Needed before |
| --- | --- | --- |
| Country, currency, languages, contract and retention requirements | Use configurable settings and fictional data during design | Final customer forms and production data |
| Specific vehicle or category commitment | Specific vehicle with explicit substitutions | Final reservation and quote acceptance design |
| Deposit methods, refund authority and provider | Staff-recorded movements, with owner approval for deductions | Real funds and any payment integration |
| Pickup locations, buffers and employee delivery | One office with a configurable buffer and additional configured meeting points | Commitments for staffed deliveries |
| Photo requirements, acknowledgments and missing evidence | Guided angles and reasoned owner-approved exceptions | Field acceptance of the handover workflow |
| Customer communication and access | Shareable trip link with verification for sensitive actions | Automated messages and production access policies |

The plan is ready for design review. The next decision is to identify the launch agency and walk through one real booking, one late return and one deposit settlement using anonymized examples. Confirm the market and agency rules that change the design, then translate A through H into tracked implementation tasks.

## Related documents

- [Exceptions and trust](brainstorm/004-exceptions-and-trust.md)
- [Onboarding and business model](brainstorm/005-onboarding-and-business-model.md)
