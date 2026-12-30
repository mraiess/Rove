# Car rental SaaS · Brainstorm 003 · The customer experience

[Round 001 · Rental workflow](001-rental-agency-product.md) · [Round 002 · Owner controls and growth](002-owner-controls-and-growth.md)

A customer should be able to answer four questions from their phone. What am I getting? What do I owe? Where do I go? What happens if my plans change? The agency's private booking link can carry the answers from quote through final settlement.

## Before booking

- **Compare the whole rental.** Show the exact total for each option, what is due now and at pickup, the deposit, included mileage, cancellation terms, and material differences like transmission or luggage capacity. Label whether the quote promises a specific vehicle or a category. Show when it expires and whether a vehicle is held.
- **Recover from no availability.** Let customers request alternatives by changing pickup time, category, or location. If nothing fits, they can opt into an availability alert. The alert links to a fresh quote and shows whether any hold applies.
- **Share a trip without sharing private documents.** Let the renter forward a comparison link to a travel companion. Keep payment details, ID documents and booking changes behind the renter's private access. An additional driver receives their own invitation to complete their details.
- **Make changes visible.** If the agency updates a quote, show the previous and current price, dates, or car category before the customer accepts. Expired quotes can be refreshed without typing the trip details again.

## Before pickup

- **Pickup pass.** Give the customer a compact page with their booking reference, meeting point, arrival window, an actual photo of where to meet, and an agency contact. Let them save the directions and reference for viewing at the airport or in a car park with weak signal.
- **Ready-to-go checklist.** Show what the customer still needs to bring, provide, or pay. Give each required document a clear status such as received, needs attention, or checked. Design the collection and retention rules around the market and the agency's actual requirements.
- **Arrival updates customers can understand.** Offer “I’ve arrived” and “I’m running late.” Show whether the agency received or confirmed the update. If the requested pickup falls outside opening hours, show the actual options the agency can offer.
- **Review the car together.** Show the opening fuel level, odometer, and tagged condition photos. Let the customer flag a missed mark during handover and let staff record its resolution. Keep the original record and any later annotation with their timestamps.

## During the rental

- **Change the trip without guessing.** An extension request shows the proposed return time, extra rental cost, and any change in the deposit. Clearly display whether the request is awaiting approval, confirmed, or declined. Until confirmed, keep the current return deadline visible.
- **Help matched to the booking.** Give customers the agency's actual contact hours and any assistance contact supplied with their rental. They can report an issue, attach photos, and see when staff acknowledge it. Keep emergency directions appropriate to the agency's operating location.
- **One page for what matters today.** During an active trip, put the agreed return time, location, relevant fuel and mileage terms, and contact at the top. If the return location changes, pin it and make the customer acknowledge the new instructions.
- **Keep receipts accessible.** A customer who needs a receipt for work can retrieve the agency-issued document and submit a billing-detail correction request. Save the replacement alongside its history so both sides can identify the current document.

## Return and deposit

- **A clear return receipt.** Confirm when the agency received the vehicle, where it was left, and whether inspection is complete. For an authorized after-hours drop-off, show the exact parking and key instructions the agency configured. Distinguish customer-submitted return evidence from staff confirmation.
- **A deposit timeline.** Show the amount received, any amount under review, the amount approved for refund, and the status the agency can verify. If a refund was sent, show the method and reference when available. Display agency-provided timing only when the agency can support it.
- **A specific way to dispute a charge.** From a fuel, mileage, or damage line, let the customer see the explanation and supporting evidence that the agency has shared. They can add a comment or photo against that line and see who is reviewing it or when the agency last replied.
- **Rebook the same kind of trip.** After settlement, let customers reuse the pickup location and vehicle preferences. Show current availability and pricing. Let the customer explicitly opt in to reminders or offers.

## Three customer-facing designs to explore

| Design | Best moment | Agency dependency |
| --- | --- | --- |
| **Trip page** | The customer lands, opens one link, and finds exactly where to meet | Staff maintain pickup instructions and acknowledge arrival updates |
| **Quote comparison** | A customer weighing several cars can see what they will actually pay | The agency keeps its availability, pricing and terms accurate |
| **Deposit tracker** | The customer has handed back the keys and wants to know when the money is coming back | Staff consistently record deposit and refund events |

My proposal is to make the trip page the common destination and adapt its main action to the rental stage. Keep payment, identity, and condition records scoped to the people who should see them. Define access expiry and recovery for a lost phone or forwarded link.

## Fictional trip to demo

A customer compares an economy car and an automatic compact. They book the automatic, share the meeting point with their companion, and save their pickup pass. Their flight lands late. They ask the agency to move pickup by 40 minutes, then see the confirmed time on the same page. At pickup they flag a small rear-bumper mark and receive the updated inspection record. After return they see that the agency started the deposit refund and can retrieve its reference without calling.

Try the trip on a narrow phone, with a slow connection, and with a forwarded pickup link. Check whether the customer knows the current agreement, can tell which requests are still pending, and can reach the right person when they need help.
