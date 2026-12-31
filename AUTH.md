# Authentication and authorization

Staff authenticate individually with Argon2 password verification and a seven-day iron-session cookie backed by a database session. The cookie is HTTP-only, same-site lax and secure on HTTPS. The write handler verifies origin, body type and staff identity. Login attempts are limited per normalized email. A tenant membership gives an explicit owner or employee role. Agency access is checked on every API, media and export request.

| Flow | Policy |
| --- | --- |
| Invite staff | Owner issues a 48-hour, single-use invite for a specific agency and role |
| Start staff session | Use secure HTTP-only cookies over HTTPS, appropriate same-site protection and CSRF protection for browser writes |
| Revoke membership | Invalidate or recheck membership on each request so revocation removes access to new reads and writes |
| Approve deposit deduction | Require owner authorization, booking scope, valid action state and an audit record |
| Open customer trip | A URL fragment carries a random token. Deliver the separate code through another channel. Each customer POST rechecks both against the stored digests for one booking. Grants expire after seven days and are replaced or revoked by staff |
| Download evidence | The server checks each preview request. A customer can see only current photos from submitted inspections for their rental. Staff in another agency cannot read the photo even with its identifier |

## Individual account recovery

**Password and recovery** applies to the signed-in password account, including individual employees. A current password check is required to issue, replace or revoke a recovery code, change a password or end other sessions. A sign-out request keeps the calling session. Other devices lose access on their next authenticated request. Files already saved in those browsers remain there.

The [account service](lib/auth.ts) displays a randomly generated 20-byte recovery code once. The database holds a digest and issuance timestamp. There is one active code per account. Sign-in recovery requires the account email, saved code and new password. A row lock serializes simultaneous uses. Successful recovery or a password change revokes the code, ends earlier sessions and issues a new session. Staff removal invalidates the employee's code and sessions.

Login and recovery have separate ten-attempt limits per email in ten minutes. Current-password checks use a session-specific counter. Successful checks clear their counter. Account activity records the type of action only. Passwords and recovery secrets stay out of the command replay table, workspace and owner export. Replacement codes invalidate earlier copies. There is no customer access through these codes.

A user who loses both their password and code has no self-service fallback. Confirm identity verification, support procedures, additional throttling and deployment-specific session policies before launch. Restoring an old backup can restore previously revoked credentials. Invalidate sessions, invites, trip grants and recovery codes and reconcile password changes before reopening a restored service.

## Vehicle photos

Owners create vehicles and change their photos. Current staff can read their agency’s fleet images. A private trip grant gives no access to the fleet endpoint. Only the owner can make a catalogue copy for the same vehicle and choose to publish it. The copy remains independent when the source changes. Public catalogue URLs are checked again on each request, including after a withdrawal.

## Public sites

Anyone can read the Rove home page and published catalogues. Reading either page creates no desk session. The editor, previews of unpublished photos, uploads and publication commands require the agency owner. The server validates every selected vehicle and photo in the same agency. The public response excludes staff, vehicle IDs, plate fields, bookings, documents and inspection evidence.

Check every free-text field and image before publication. Only use images approved for public use, with no legible plates, people or documents. Catalogue files are re-encoded separately. Withdrawal blocks subsequent page and photo requests. It cannot recall copies already saved by visitors.

Registration and invitation acceptance each allow ten attempts per normalized email over ten minutes after the account fields pass validation. These counters use separate prefixes and an email digest. A blocked attempt returns 429. These limits are local to each email. Traffic limits across accounts still belong at the hosting boundary.

The browser policy denies framing, object embedding, off-site form submissions, microphone use and geolocation. Camera permission remains available to this origin for inspections. Review any future media or hosting integration against [the header configuration](next.config.ts). Uploaded files still require authorization and image processing on the server.

## Visibility and operational limits

Staff can see active teammate names and IDs. Only the owner sees the employee email list, invites and agency activity feed. An employee can take an unassigned handover and release their own. The owner can reassign any task. Allocation coordinates work. It does not restrict which active employee may complete a handover.

Staff can record manual receipts, propose deductions and record refunds. Owners alone approve or decline deductions, reverse entries, set defaults, manage staff and fleet, schedule maintenance, import and export. Guided inspection mode permits missing exterior angles only with an owner’s reason. A customer acknowledgment documents review of an inspection. It does not authorize payment.

Changing the customer name or phone revokes the trip link. Customer views hide staff identities and receipt notes, and show reasons for retention and corrections. Use a separate booking for a different renter. Never reuse an existing record to transfer a trip between customers. Replacing a grant invalidates subsequent reads. It cannot retract an already saved record.

Inspection drafts and failed uploads may remain on the originating device after sign-out. The app lists only keys belonging to the signed-in staff ID. Use **Account → Inspection drafts** to remove individual local drafts. Already uploaded photos remain on the agency server. Browser profiles are the device trust boundary. Use a dedicated profile on a trusted device. Establish a local-data retention policy, lost-code support policy, customer verification and abuse controls before public access.

## Customer privacy on shared phones

**Lock trip** clears the on-screen trip and the unsent form, then requires the code again. A change of trip link in the same tab resets the view. This action leaves the agency's grant active. Staff can revoke it separately. Saved directions, printouts and files already downloaded are outside this control.

Both the trip and its private preview endpoint count incorrect codes for a live grant. The tenth mistake within a ten-minute window pauses both endpoints until that window ends. Staff can see the retry time and replace the link immediately. Replacing the grant requires sharing the new link and code. The [tests](tests/reservations.test.ts) check concurrency, expiry and independent counters. This local control still needs provider-level traffic limits, monitoring and abuse review for hosting.

## Hosting requirements

Store grant tokens securely, avoid logging them, and prevent customer-link pages from leaking secrets through referrers. Make link replacement and expiry visible. Separate public direction-sharing from customer records. Offer owner MFA if supported by the selected identity setup. Verify recovery, replay, revocation and cross-agency denial with synthetic accounts.
