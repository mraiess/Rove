# Integration design

PostgreSQL, CSV review and JSON export work locally. Evidence currently goes through the application to PostgreSQL. Links are shared by staff and money movements are recorded manually. The private object store, external messaging, payment providers and expiring export downloads below are target integrations.

| Connection | Planned behavior | Local or staging proof |
| --- | --- | --- |
| PostgreSQL | Transactional source for bookings, money and approvals | Conflicting booking and ledger writes preserve constraints |
| Object storage | Authorized upload slots and private evidence downloads | Interrupted upload resumes. Cross-agency download denied |
| Email or messaging | Approved invitations, receipts or reminders selected by the agency | Use a sandbox. Test repeated jobs, invalid recipients and opt-in rules |
| Payment provider | Optional after collection and deposit policy approval | Sandbox reconciliation of authorization, capture, refund and duplicate callbacks |
| Spreadsheet import | Validate and preview before one reviewed batch | Surface duplicate plates, bad times, overlaps and unexplained balances |
| Exports | Authorized statements and agency data packages | Verify tenant scope and recorded totals, then test expired download links |

Record the provider event ID, attempt status and context needed for support. Verify webhook signatures through the provider's established library before processing. Handle duplicates and out-of-order events, reconcile against the provider when status is uncertain, and expose failed jobs for review. Keep provider secrets in environment-specific secret storage. Manual money records and shareable links are the proposed defaults.
