# Architecture

The running application uses Next.js App Router, React, TypeScript, PostgreSQL and the pg driver. The server uses iron-session cookies, database sessions and Argon2 password hashes. Luxon uses the same bundled time zone offsets on the server and in the browser. Private object storage, a worker and provider connections in the target design below remain planned. The local app listens on loopback. Use HTTPS before device testing or hosting.

## Display language and theme

The root layout reads the two allowlisted browser preferences for the first render. A shared React provider applies changes in place, sets the document language and colour scheme and persists them in the same browser. The server still authorizes every data access using the applicable desk session or trip grant. French and English copy, including validation messages, is bundled locally. No booking text or image is sent to a translation service.

## Running application

- [Fleet media](lib/vehicle-photos.ts) normalizes a still photo and generates a thumbnail. A command fingerprints the bytes alongside the JSON fields and writes both the vehicle and picture in one transaction. Replacements lock the vehicle and match the previous photo ID. The desk reads only the current identifier and fetches private bytes separately. The owner can explicitly copy the normalized JPEG to the catalogue. Customer reads resolve only currently published images.
- The [public home](app/page.tsx) uses synthetic examples. Staff enter through `/app`. The [owner editor](app/app/vitrine/page.tsx) loads its selection from an authenticated endpoint and saves through the same command handler as other owner changes. The [catalogue](lib/showcase.ts) projects only public fields for both preview and anonymous page rendering. [Publication](lib/publication.ts) checks the current address and referenced photos on each public request. These reads are separate from the private trip grant.
- The staff desk reads a scoped snapshot at sign-in, after commands, on focus, on reconnect and every 20 seconds. An [authorized refresh](lib/refresh.ts) uses a consistent PostgreSQL snapshot. Unchanged reads carry only server time. An agency write or expiry triggers a fresh read. The calendar and forms share [local-time and availability helpers](lib/types.ts). PostgreSQL arbitrates concurrent reservations, including turnaround. A booking row lock serializes agreement changes, customer choices, handovers and money movements.
- [Staff reads](lib/records.ts) keep open work and unsettled deposits visible while paging closed records by booking reference. The server resolves eligible IDs before it loads related evidence, agreements and postings. The [history browser](components/history.tsx) cancels obsolete searches. Owner exports explicitly request the full agency dataset. No retention or deletion policy is implied by paging.
- [Account controls](lib/auth.ts) lock the staff record for password replacement and recovery. A saved code is single-use and absent from the replay store. Access revocation covers sessions and recovery credentials.
- The [customer page](app/trip/page.tsx) has its own grant and code. It fetches only the authorized rental. Offer selection and [schedule decisions](lib/changes.ts) check the selected revision inside a transaction. A report acknowledgment references the immutable inspection and agreement seen.
- [Inspection capture](components/inspection.tsx) stores pending files and draft readings in the originating browser’s IndexedDB when available. [Evidence processing](lib/evidence.ts) decodes and normalizes private previews with Sharp. Original bytes and previews share the database backup. Each retrieval checks the current staff session or customer grant.
- [Transfers](lib/transfers.ts) validate imports in memory before an atomic batch. [Recovery](scripts/recovery.ts) restores a synthetic archive into a separate local database. No provider, automatic payment, external worker or message delivery is enabled.

## Hosting design under consideration

```mermaid
flowchart LR
  Staff[Staff browser] --> App[Application and API]
  Customer[Customer browser] --> App
  App --> DB[PostgreSQL]
  App --> Media[Private object storage]
  Staff -->|Authorized upload| Media
  Worker[Background worker] --> DB
  Worker --> Media
  Worker --> Provider[Enabled providers]
```

| Domain | Responsibility |
| --- | --- |
| Fleet and reservations | Holds, availability, assignments, maintenance and turnaround |
| Rental | Agreements, transitions, vehicle swaps and customer requests |
| Evidence | Inspections, photo slots, upload completion and shared revisions |
| Finance | Charges, receipts, deposit postings, approvals and statements |
| Identity and agency | Membership, policy, scoped grants, audit and exports |

The server resolves tenant and actor before domain calls. Synchronous commands update state and append audit or outbox events in one transaction. Workers claim persisted jobs, retry bounded transient failures and expose repeated failures for review. Apply provider-side idempotency where supported. Media processing uses private objects and verifies uploaded assets before making them visible.

Separate development, staging and production identities, databases and buckets. Track request latency, booking conflicts, media backlog and reconciliation exceptions. Exercise database and media restores together. Hosting, backup targets and operational limits remain open. See [database design](DATABASE.md) and [integration contracts](INTEGRATION.md).
