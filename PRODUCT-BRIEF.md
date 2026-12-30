# Car rental SaaS · Product brief

## Product direction

A shared rental desk for a small agency staffed by an owner and a few employees. Staff manage availability and bookings, record deposits, and photograph the car at pickup and return. Customers get a private trip page for the agreement, practical instructions, requests, photos and settlement. The owner sees which bookings, vehicles and deposits need attention.

The founder established the audience and core workflows. The behavior below is the proposed product direction for review.

## The complete rental

| Stage | Agency workspace | Customer trip page |
| --- | --- | --- |
| Quote and reserve | Check vehicle availability, send terms, confirm a booking and record any advance | Compare options, see the complete cost and accept current terms |
| Prepare and hand over | Check readiness, assign the employee and vehicle, capture condition and deposit | See pickup instructions, flag a delay and review the opening inspection |
| Manage the trip | Review extensions, swaps, incidents and conflicts | Request changes and see what has been confirmed |
| Receive and inspect | Compare photos, record return and clear the vehicle when ready | See return confirmation and inspection findings shared by the agency |
| Settle | Separate rental charges from held deposits, review deductions and record refunds | See the deposit timeline, receipts and a way to query a specific charge |

## What the product must demonstrate

1. Two employees try to reserve the same car for overlapping times. Only one can confirm, and the other sees which cars are still available.
2. A car returns late with the next pickup approaching. Staff assign an eligible replacement and keep both customers' inspection records tied to the cars they received.
3. A handover upload is interrupted. On reconnect, staff can tell which photos are saved and resume the same handover.
4. A deposit is partly retained after review. The customer sees the amounts and reason, and the owner can reconcile both the returned and retained amounts from the history.
5. A vehicle is physically back but still needs cleaning or inspection. Staff see why it cannot be assigned yet, even if its deposit has already been settled.
6. Each agency can retrieve its own booking, deposit and inspection records. Permissions also apply to shared customer links and exports.

## Decisions to take into design

- **Launch market.** Confirm country, languages, currency, and the rules for customer documents and agreement retention before drafting final forms.
- **Reservation promise.** Start the design with specific-car assignments and model category commitments explicitly if agencies sell by category. Confirm this against how the target agencies actually quote and allocate cars.
- **Money movement.** Design an auditable ledger for advances, rental charges and deposits. Confirm how agencies collect cash, accept card holds and approve refunds before selecting payment integrations.
- **Pickup logistics.** Confirm whether to support office pickup only, or airport and hotel delivery with employee availability and travel time.
- **Customer communication.** Start with shareable booking links as the proposed default. Confirm which reminders and messages staff want the system to send after rules and timing are agreed.

## Readiness

The product direction and end-to-end scenarios are ready for design review. The agency policies above are open. A supervised walkthrough with an owner and an employee can validate the proposed workflows and reveal where local practices change the design.

## Brainstorm archive

1. [Rental agency workflow](brainstorm/001-rental-agency-product.md)
2. [Owner controls and growth](brainstorm/002-owner-controls-and-growth.md)
3. [Customer experience](brainstorm/003-customer-experience.md)
4. [Exceptions and trust](brainstorm/004-exceptions-and-trust.md)
5. [Onboarding and business model](brainstorm/005-onboarding-and-business-model.md)
6. [A morning at the rental desk](brainstorm/006-operations-and-visual-design.md)
7. [Rove and individual agency websites](brainstorm/007-vitrines.md)
