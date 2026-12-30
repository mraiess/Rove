# Interaction design

## Display preferences

Place the current language and theme actions together. The visible language abbreviation belongs in the accessible name. A moon offers night mode, a sun offers light mode and the button exposes its pressed state. Keep the controls out of print. Preserve form values and selected filters across changes.

Use the paired palette in [appearance.css](app/appearance.css). Keep text labels for all reservation states alongside colour and icon cues. On narrow screens wrap the staff navigation into two rows, and let the calendar and overview primary actions occupy their own row. The schedule itself may scroll. Use the [layout checks](scripts/review-layout.mjs) when adding longer labels.

## Public journeys

The bilingual home introduces Rove with an interactive sample planning, fleet and deposits. A visitor can explore it without creating an account. Signed-in staff can return to the desk. The agency example links to a separate rental catalogue with clear sample labelling.

The owner previews the same catalogue component as visitors. Its accent colour, services and selected vehicles come from the agency profile. Keep public vehicles distinct from internal inventory and keep enquiry wording explicit about agency confirmation. A mobile visitor can filter, sort, select dates and review the message before contacting the agency. Closing the enquiry returns to the catalogue.

## Navigation

Staff start in **Calendar**. **Overview** and the attention bell open today’s pickups, returns, overdue trips and unresolved work. Primary navigation leads to **Calendar**, **Fleet**, **Bookings** and **Deposits**. The owner has **Team** for staff and **Overview** for agency settings, activity, imports and exports. The customer enters from a link to one trip and lands on its current action.

| Surface | Layout and action |
| --- | --- |
| Fleet photos | Start from an empty agency, Overview or Fleet. The owner can preview a file before saving and use a phone camera. Show private thumbnails at all widths, with an uncropped larger view on the vehicle. Explicitly select a separate public copy in the website editor |
| Calendar | Date range and vehicle filters above rows by car. Select a free interval to draft an option. Conflicts show the overlapping interval and eligible replacements |
| Search and history | Keep current results above earlier records. Include the booking number and year for closed rentals. Search older records as the user types and hide paging controls on a single page |
| Account | Keep drafts, password and recovery tools and sign-out together. Confirm the current password before changing access and show a recovery code only on issuance |
| Booking | Current dates, vehicle and next action first. Sections hold terms, assignments, inspections, money and dated activity |
| Mobile inspection | Identify car, record fuel and odometer, capture named angles, review incomplete slots, and confirm. Show upload state and retry beside each photo |
| Return review | Pair the same angle within the same assignment. Flag a finding, record evidence and choose cleaning, maintenance or ready |
| Deposit inbox | Group balances by action due. Open the source receipt and show collected, held, pending and settled amounts before approving action |
| Trip page | Show one primary action per stage. Compare terms, find pickup, track requests, review shared evidence or find the refund reference. Keep pickup and return times aligned and Lock trip available in the header |

## Exception behavior

Keep the user's draft on validation errors. A stale quote shows changed terms and asks for fresh acceptance. A time conflict gives alternatives without clearing the form. An interrupted upload identifies exactly which files remain. Failed customer verification offers a way to request a replacement link. Returned, ready and financially settled have separate labels.

## Responsive and accessible behavior

On phones, use a date-filtered availability list alongside the calendar option. Pair before-and-after images vertically when space is limited. Support keyboard operation, logical focus, readable status labels independent of color, inline field errors, and an accessible name for every photo action. Closing a dialog returns focus to its opening control when still present. Changing the customer trip link discards private state from the last trip. Test camera capture and file upload on target devices. Use localized currency, date and time throughout.

## Overview and chart behavior

See the [shift scenarios and visual research](brainstorm/006-operations-and-visual-design.md). Four totals link to their records. A paired column chart compares pickups with returns. An alternative line chart counts vehicles with a scheduled block. Each date is a button with a spoken count and opens its manifest. **View data** exposes all daily values together. The fleet ring uses separate, named buttons with counts, including zeroes.

The forecast includes the planned return of a confirmed booking. The due queue and Team show only the next action for each rental, including unfinished work from earlier dates. A car can be free this morning and committed this afternoon. A day with multiple assignments counts that car once. A late car stays on rent until its return is recorded.

Phone layouts prioritize the next handovers. Detailed schedules stay available from the vehicle, the chart or Calendar. Touch controls, focus indicators, reduced motion and explicit labels support work at the counter. The customer access form becomes interactive only after the link is read, so entering a code during initial load cannot reset the field.
