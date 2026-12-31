# Rove · Car rental SaaS

Rove is a shared rental desk for the owner and staff of a small agency. The local app connects vehicle availability, quotes, inspections, deposits and a private customer trip page. It uses Next.js, React, TypeScript and PostgreSQL.

[Final local audit](docs/polish/REPORT.md) · [Screen and route checklist](docs/polish/CHECKLIST.md) · [Before and after gallery](docs/polish/index.html)

## Run locally

Use Node.js 24, npm and Docker Compose. From this folder run the following commands.

```sh
npm ci
npm run setup
npm run dev
```

Open the [Rove home page](http://127.0.0.1:3300/). Explore the interactive sample without an account. Select **Essayer la démo** to start a fictional agency, [create an agency](http://127.0.0.1:3300/inscription) or [sign in](http://127.0.0.1:3300/login). Return to [the rental desk](http://127.0.0.1:3300/app) with **Mon espace**. Each new demo has separate records. Local data persists in the Docker volume. Use synthetic data.

## Language and night mode

French is the initial language. Select **FR** to switch to English, or **EN** to return to French. The moon switches to night mode and the sun restores the light theme. These controls are available on the public pages, sign-in, registration, the desk, the agency editor and the private customer trip. Each browser remembers both choices for a year, including after sign-out. The English instructions below use the corresponding desk labels.

| Français | English |
| --- | --- |
| Vue d’ensemble | Overview |
| Planning | Calendar |
| Réservations | Bookings |
| Flotte | Fleet |
| Cautions | Deposits |
| Équipe | Team |
| Espace locataire | Customer trip |

Dates and amounts use the selected display language. Agency times, currency, booking terms, notes, names and customer messages keep their original meaning and content. Changing the display does not recalculate prices or convert currencies. Browser and device controls such as the camera and native date picker use the device language.

See the [interface review](UI-UX-REVIEW.md) and [test guide](TESTING.md) for the checks and remaining field work.

## Fleet photos

Use **Flotte → Ajouter un véhicule → Ajouter une photo** or **Fleet → Add vehicle → Add a photo** as owner. When starting with an empty agency, the first vehicle action in Calendar and Overview opens the same form. Choose a JPEG, PNG or WebP up to 8 MiB. A touch device can also request a picture from the rear camera. Review the image, enter the vehicle details and save. If the response is interrupted, retry with the original form and photo to recover the result.

Open a vehicle in **Fleet** to add, replace or remove its picture. Save to apply the change. The team sees the photo in the desk. No picture is required. To show the vehicle to customers, select it in **Agency website** and use **Use fleet photo** only if the photo is suitable for public display. Check the preview and publish the website. A separate copy remains on the website until the owner changes the published offer or withdraws the site. Inspect the image for plates, faces and documents first. Inspection evidence stays separate.

## Present a rental agency

Explore the [Atlas Rentals example](http://127.0.0.1:3300/agences/exemple) on a phone or computer. Visitors can filter models and prepare an enquiry with dates. The example has no live contact details. On an agency site, visitors can copy the message, open their email app or call, depending on the published contacts. The agency confirms availability and pricing separately. The form does not send a message or reserve a vehicle automatically.

1. As the owner, open **Overview → Agency website** or [the editor](http://127.0.0.1:3300/app/vitrine). In French, use **Vue d’ensemble → Vitrine de l’agence**.
2. Choose the public name, city and address carefully. Saving the first draft reserves the address. Add contact details, services and selected cars. Rates are indicative. Use only dedicated catalogue images cleared for public use.
3. Select **Aperçu** and check the contact details, text and photos. **Publier la vitrine** asks for confirmation. Visitors can then see the site under `/agences/<address>` on the running host. A local server is visible only on this computer.
4. Confirm **Retirer la vitrine** to take down the page and photos. The settings and address stay available to the owner.

## Start a shift

Open [Overview](http://127.0.0.1:3300/app#overview). Select a date on the pickup and return chart to see the bookings. Switch to **Show fleet load** for the distinct cars scheduled on each day. **View data** gives the same counts in a table.

- **Available now** opens the matching cars in Fleet. For a phone enquiry, use **Calendar → Find a car**, enter the times and choose a result. The booking form keeps the car and times.
- **Handovers** shows the next pickup or return per rental. Owners can open **Team** to see who has work and select **Unassigned** to allocate it.
- **Deposits held** opens that currency in Deposits. The owner’s daily register shows rental and deposit activity separately. Choose a period, then **CSV** for daily totals in the selected currency.
- On a completed rental, **Book again** starts a fresh booking for the same car and contact. Customers can download their current schedule from **Your trip**. A later change requires another download.

## Walk through a rental

1. Open **Overview → Agency settings** to set the default currency, pickup directions and turnaround time. New agencies require guided inspections. The sample agency and existing accounts keep their previous handover controls until the owner changes this setting.
2. In **Calendar**, select **New booking**. The week view opens on desktop and the day view on phones. Times use the agency time zone. The form lists eligible vehicles, including the time reserved for cleaning.
3. Choose **Quote** and price one to four cars. **Bookings → Customer trip** creates a seven-day link and separate code. Open it in another local browser profile to compare and accept an option. Customers can choose **Lock trip** before handing over a shared device. Opening a different link clears the previous trip. A quote reserves no inventory. A hold blocks one car. Each expires after 24 hours or at the scheduled return, whichever comes first.
4. Open the confirmed booking during its pickup period. Record receipts in **Payments and deposit** and use **Pickup inspection** for mileage, fuel, notes and photos. Open **Overview → Inspection drafts** on the same device to resume interrupted readings or retry a photo. The account menu also lists local drafts and lets you remove individual drafts without deleting submitted photos. An owner can document a missing angle.
5. Use **Extend rental** to agree a later return and an extra fee. To change cars mid-rental, choose a replacement during **Return inspection**, then inspect the new car at pickup. The original car’s report stays on the same trip. Customers can save pickup directions offline, request a later pickup or return, and withdraw an open request. Staff can approve at the current price or decline with a reason.
6. After return, compare the reports, then confirm inspection and cleaning under **Fleet**. Use **Deposits** to see amounts held, to collect, to settle and awaiting owner review for each currency. Each receipt and correction carries the same reference on staff and customer statements. Record refunds separately from owner-approved deductions. Customers can review reports, flag concerns and print their statement.
7. **Overview** lists handovers, overdue cars, at-risk pickups, clearance, requests and pending deductions. Use **Assigned to me** to narrow the list when there are several staff. Owners can assign pickups and returns in booking details, preview a CSV import, download a JSON export or review recent agency activity.

To start with an empty agency, sign out through the account menu and choose **Create an agency**. Invite employees through **Team**. Open an invitation in a separate browser profile on this machine with the invited email.

## Find an older rental

**Bookings** shows all open work, the 20 newest closed booking references, older deposits still held and unanswered requests. Search by customer, phone, car, plate or reference to include earlier records. Use **Earlier bookings** to browse them in groups of 20. **Deposits → All priced rentals** searches earlier payments in the selected currency. The owner export includes the full booking history.

## Keep access to your account

With a registered account, open **Account → Password and recovery**. Confirm your password to create a one-use code. Keep the code somewhere safe and separate from the device. To reset a forgotten password, choose **Use a recovery code** on the sign-in screen. Changing or recovering a password ends previous sessions and clears any saved code. Create a fresh code afterwards. The demo owner has no password. There is no email reset or staff override if both the password and recovery code are lost.

**Local boundaries** · Staff record payments that happened elsewhere. The app sends no messages and moves no funds. The loopback URLs work only on this computer. Uploaded photos are private database records. Keep real documents and customer information out of this environment. Use [the verification guide](TESTING.md) for checks and [setup](SETUP.md) for recovery.

See [setup and verification](SETUP.md) for the production build and browser checks. The product and technical documents also cover planned work. The [plan](PLAN.md) tracks current scope.

| Start here | Documents |
| --- | --- |
| Product | [Brief](PRODUCT-BRIEF.md) · [PRD](PRD.md) · [Features](FEATURES.md) · [Interaction design](DESIGN.md) |
| Engineering | [Architecture](ARCHITECTURE.md) · [Database](DATABASE.md) · [API](API.md) · [Authentication](AUTH.md) |
| Delivery | [Prior design and development plan](DESIGN-AND-DEVELOPMENT-PLAN.md) · [Development plan](PLAN.md) · [Setup](SETUP.md) · [Contributor guide](AGENTS.md) |
| Connections | [Integrations](INTEGRATION.md) · [MCP connection](MCP-CONNECTION.md) |
| Verification | [Testing](TESTING.md) · [Debugging](DEBUGGING.md) |

Use the PRD for product decisions, the technical documents for implementation contracts, and the plan for task status. The [brainstorm archive](PRODUCT-BRIEF.md#brainstorm-archive) records the ideas that led to this design.
