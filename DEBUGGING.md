# Debugging guide

## Local checks

Use `docker compose ps` to check PostgreSQL and `npm run setup` to start it and verify migrations. Start the app from this directory using [the setup guide](SETUP.md). Running the local build and the development server together can leave stale browser assets. Stop one before starting the other.

An unauthenticated workspace request returns 401 before local demo creation or sign-in. For unexpected session loss, check that the same browser profile and local hostname are being used. For date discrepancies, compare the agency time zone shown in the booking window and the recorded UTC times. The calendar refreshes every 20 seconds and on browser focus. HTTP 204 on a workspace refresh means the agency data is unchanged. Compare the version header and the server clock before diagnosing a stale view. A rejected action leaves the form open. Reopen a stale booking or vehicle before applying a new decision.

## Public site checks

A guest at `/` sees the Rove home. Use `/app` for staff and `/app#overview` for Overview. If a site returns 404, confirm the exact address and published state in the owner editor. Drafts, withdrawn sites and photos outside the current selection are unavailable to guests. A 409 on save means the editor may have an old revision or the address may be taken. Read the message and preserve unsaved text before reloading. A copied request is only a message draft.

## Investigation guide

Start with environment, request ID, approximate time, actor role and affected synthetic or authorized record. Reproduce in staging when possible. Keep session tokens and customer photos out of tickets and logs.

| Symptom | Inspect | Recovery |
| --- | --- | --- |
| Closed booking missing | Search by reference in Bookings, check the status filter and look under Earlier bookings. For Deposits check the currency and All priced rentals | Retry the history search after reconnecting. Review any unresolved funds or messages that keep an old record in the current list |
| Trip access paused | Check the Customer trip panel for the local retry time | Wait for the window to finish or replace the grant. Share the new code separately from the link |
| Saved recovery code rejected | Confirm the email and whether a later code, password change, recovery or access revocation invalidated it | Use the current password if known and generate a replacement. A throttled request requires waiting for the attempt window. Never send a code to support |
| Car falsely shown free or blocked | Time zone, interval endpoints, active hold, assignment, captured turnaround minutes, maintenance and clearance | Resolve through the booking or fleet workflow, then verify the calendar |
| Quote acceptance fails | Expiry, selected option, expected revision and current availability | Refresh terms and obtain acceptance again if needed |
| Vehicle photo missing | Check the current role, migration 019, session, the active fleet filters and the most recent save. Use a static JPEG, PNG or WebP up to 8 MiB. | Reopen the vehicle after a conflicting change. A 404 for a replaced image is expected. For an interrupted creation, retry from the unchanged form and verify by plate before making another entry |
| Public offer has no picture | Confirm ownership and publication state. Fleet and catalogue images have separate identifiers. | Select the offer and use the fleet photo copy action or a dedicated upload. Review and publish. Never use an inspection image as an automatic fallback |
| Photo stuck uploading | Connection, current staff account, same browser profile, image size and assignment revision | Open Overview or Account → Inspection drafts in the original browser. Review the vehicle, pending angle and current version before retrying. An already replaced angle requires a fresh selection. Use JPEG, PNG or WebP up to 8 MiB. Recheck a changed car or angle before replacing any photo |
| Deposit balance incorrect | Collections, pending allocations, effective settlements and linked adjustments | Reconcile the event history and record an authorized correction |
| Refund status uncertain | Provider reference when applicable, webhook log and recorded attempt | Confirm status before retrying any money movement |
| Customer link fails | Grant scope, expiry, revocation and exchange origin | Verify account or booking ownership before issuing a replacement |
| Customer date change rejected | Original agreement, desired time, later bookings and turnaround | Check the current rental. Leave the request pending while resolving a conflict or decline with an explanation |
| Import conflict | Template header, normalized plate, agency defaults, ISO date offset and opening deposit | Preview again. A failed batch writes no vehicles, bookings or balances |
| HTTPS rehearsal failed | Check OpenSSL, the built app, local port 3320 and Compose | Use the local test database and rebuild. The temporary certificate is scoped to the test client |
| Recovery drill failed | Local Compose service, available disk and create-database permission | Keep the original database intact. Run the isolated drill again after addressing the cause |

During an incident record impact and time, preserve audit evidence, and assign an owner. Verify the recovery from the affected user's normal screen and add the relevant regression coverage. Production runbook commands will be recorded after deployment tooling exists.
