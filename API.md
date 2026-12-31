# API contract

The [route handler](app/api/v1/%5Baction%5D/route.ts) exposes the following paths under `/api/v1/`. Use same-origin JSON POST with `Content-Type: application/json` unless the table specifies a different method or body. Timestamps are ISO 8601 with an explicit offset. Monetary values are integer minor units. For example, 12500 represents 125.00 in the selected currency.

### Request boundaries

JSON commands accept an object. The streamed body limit is 16,384 bytes, or 256,000 for `site`, `import` and `import-preview`. Photo requests require a declared length and may carry up to 8,388,608 bytes of image data. Multipart requests allow another 32,768 bytes of framing and metadata. Size checks run before parsing and during streaming. Oversize input returns 413 and malformed JSON returns 422. An unsupported request origin or content type returns 403.

### Discovery

`GET /robots.txt` points to `/sitemap.xml` and disallows the API. The sitemap reads only the slugs of published agencies. Both use the configured public origin. Session and booking authorization remains mandatory regardless of crawler directives.

## Accounts and agency

| Path | Contract |
| --- | --- |
| register, login, join, logout, demo | Registration creates an agency. An invite requires its matching email and token. Demo requires local configuration. Session identity is cookie-based |
| account | Staff send `X-Staff-Id`, `current` and an `operation` of new-code, revoke-code, change-password or sign-out-others. Change-password also takes `password`. Only new-code returns `code`. Responses are never replayed |
| recover | Supply email, code and a new password in `password`. Consumes the code and starts a new session |
| history | Authenticated read via POST with `X-Staff-Id`. Send the decimal string `before` from the workspace or previous page. Optional `query`, closed `status`, `priced` flag and `currency`. Returns up to 20 bookings and the next exclusive `before` or null |
| GET workspace | Actor, agency settings, active member names and IDs, vehicles, bookings, related history, requests, ledger and server time. Owners also receive staff, pending invites and the most recent 50 staff actions |
| GET site | Owner reads the private editor data, current revision, address, publication state and vehicle choices |
| site | Owner sends `action` and `revision` (zero for first save). For `draft` and `publish` include `slug` and `site` per [profile validation](lib/publication.ts). Publishing requires one or more vehicles and a phone number or email. Use `withdraw` to hide a published profile. An out-of-date revision returns 409 |
| GET catalogue-image?id=… | Owner reads a staged or saved photo from their agency |
| catalogue-image | Owner uploads a single JPEG, PNG or WebP up to 8 MiB with `application/octet-stream`, `X-Staff-Id` and `X-Vehicle-Id`. Returns an image ID. Uploads bypass command replay and do not publish the image |
| invite, revoke-invite, disable | Owner supplies the invited email or the employee ID to disable |
| settings | Owner sends the current version, currency, turnaround in minutes, instructions and guided inspection flag |
| vehicles | Owner supplies model, plate and category. With an optional photo, send multipart as described below. Creates both records atomically and returns the vehicle ID |
| GET vehicle-photo | Staff session required. Query by photo `id`, using `size=thumb` for a small image. Returns a private JPEG or 404 for an absent or foreign photo |
| vehicle-photo | Owner supplies `vehicleId`, `previous` (current photo UUID or null) and `action`. Send `replace` with multipart photo or `remove` as JSON. Returns 409 on a stale photo |
| catalogue-copy | Owner sends `vehicleId` and `photoId` as JSON. Returns the new private catalogue copy ID to select in the editor. Requires a separate publication command |
| import-preview, import | Owner sends CSV text in `csv` with `settingsVersion`. Review returns normalized rows and errors. Commit repeats validation and returns a batch ID |
| export | Owner posts an empty object for a fresh agency JSON snapshot without binary files, staff accounts or tokens |

Account and history calls bypass command replay. Staff workspace commands require `X-Staff-Id` matching the active session and a UUID `Idempotency-Key`. Reuse a key for retries of the same input. The [command handler](lib/desk.ts) locks by actor and key and rejects changed payloads. Invite and trip link secrets are issued once. Replace them after a lost response. Booking mutations include `id` and the current `revision`.

### Fleet image uploads

For `vehicles` and `vehicle-photo` with an image, send `multipart/form-data` with one JSON string field named `data` and one file named `photo`. Keep the staff and idempotency headers. Retry with the same command, file bytes and key. Reusing the key for different bytes returns 409. One static JPEG, PNG or WebP up to 8 MiB and 42 million pixels is accepted. The server re-encodes the image without metadata. The workspace contains a nullable `photoId`. Authorized trip reads only include a public `catalogueImage` URL when the agency published a photo for that vehicle.

## Public pages

Outside the API prefix, `GET /agences/{slug}` serves a published catalogue. The reserved address `exemple` uses fictitious data. `GET /agences/{slug}/photos/{id}` serves a JPEG referenced by the current public profile. Unavailable pages and images return 404. The [public projection](lib/showcase.ts) omits private records. The enquiry text is prepared in the browser without a server-side submission.

## Workspace refresh

The desk includes all nonterminal records, the 20 highest returned, cancelled or expired references and any older records with funds held or unresolved requests. A non-null `historyBefore` is the first cursor for earlier records. The owner export remains complete. Older booking details can be kept current during settlement or link changes by sending a UUID in `X-Booking-Id`. If outside the main list, the record is returned separately as `focused` when it belongs to this agency. The selected ID participates in version matching.

The first authenticated workspace read returns JSON with an optional `X-Workspace-Version` response header. The same signed-in actor may send that header on later reads. A 204 response carries `X-Workspace-Time` in Unix milliseconds. Keep the current snapshot and advance the desk clock. A 200 replaces the snapshot and version. A missing version triggers a full read next time. The server rechecks staff access every time and evaluates offer, invite and trip-link expirations independently of edits. A version is only a freshness marker.

### Owner register

An owner desk snapshot includes `register`, a sparse array for today and the previous 29 agency dates. Each row has `date` (YYYY-MM-DD), `currency`, and integer minor units in `paid`, `refunded`, `collected`, `released` and `retained`. The first two measure rental activity, the next two deposit receipts and refunds, and the last approved retention. Missing days have zero activity. Employees, customer responses and full-history export snapshots omit this aggregate. The workspace version changes at the agency date boundary.

The browser creates a 7 or 30 day CSV from this projection, with separate numeric columns in major units, one date per row and one currency per file. The customer calendar file is also created locally. Its private event uses the booking reference and revision, UTC start and end times and a download timestamp. Neither download makes an additional service request.

## Reservations and settlement

| Path | Contract |
| --- | --- |
| bookings, reschedule | Vehicle ID, title, phone, start, end, status, instructions, optional terms and quote alternatives. New forms include settings version. Maintenance requires the owner |
| assign | Supply the booking ID, revision, handoverVersion and assigneeId or null. The owner assigns any active teammate. Employees take open tasks and release their own |
| transition | Confirm, cancel, pickup or return in `action`. Confirm accepts zero-based `choice`. Inspected handovers include `inspection`. Return may include a replacement vehicle ID in `replacement` |
| extend | Later `end` and nonnegative additional rental amount in `extra` |
| clearance | Vehicle ID and its current return revision |
| terms | Attach terms once to an unpriced rental. Terms include currency, rental, advance, deposit and conditions |
| money | Receipt commands include kind, amount, method and note. Decisions and corrections include kind, target entry ID and reason in note. See [ledger rules](lib/accounts.ts) |
| decide | Respond to a pending date request with requestId, decision (approved or declined), and answer. An approval preserves the price and records the resulting agreement revision |
| share, unshare, reply | Issue or remove a private grant, or answer an open request with `requestId` and `answer` |

A quote’s primary vehicle is option zero. Up to three `alternatives` each supply a vehicle ID and their own terms. All choices share the period and directions. Acceptance binds one choice to one revision and rechecks availability. Quotes do not block capacity. A hold occupies one vehicle.

## Evidence and customers

- POST `photo` with raw image bytes, `application/octet-stream`, `X-Staff-Id` and a JSON `X-Upload` header containing bookingId, vehicleId, revision, phase, angle, previous slot ID or null, and a UUID key. Retry with identical bytes and key. GET `photo?id=…` retrieves an authorized preview.
- The inspection object carries odometer, fuel percentage, notes, exception and the exact array of saved photo IDs. Replacement pickup always requires an inspection. Guided mode requires four exterior angles or an owner’s documented exception.
- POST `trip` with token and code. Actions are view, accept with revision and choice, acknowledge with revision and inspectionId, or request with UUID key, message and optional inspectionId. POST `trip-photo` with the same credentials and photo ID. These calls never use staff identity. [Customer access](lib/trips.ts) limits results to one booking and submitted reports.
- Customer action `change` sends `change` (pickup or extension), desired UTC timestamp, booking revision, message and UUID key. A request leaves the current agreement intact. Use `withdraw` and requestId while pending. A staff decision to approve verifies the original agreement, current rental stage and availability again.
- Errors include a safe message. For trip and trip-photo, ten incorrect codes on a live link in one ten-minute window pause access until the window expires. Status 401 means no session, 403 denied access, 404 unavailable record, 409 conflict, 413 excessive size, 422 invalid input and 429 throttled access. Unexpected failures return a diagnostic reference. Refresh after conflicts, then review the latest state before trying again.
