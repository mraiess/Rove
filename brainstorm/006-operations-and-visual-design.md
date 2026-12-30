# A morning at the rental desk

## Questions to design around

| When | Decision | Feature to try | Requirement |
| --- | --- | --- | --- |
| Starting a shift | Which work is urgent? | Today and tomorrow handovers, unassigned work, overdue returns and approaching offer expiries with paths into the booking | R-04, R-08 |
| Scheduling a busy week | Which days need coverage? | Pickups and returns by local day, with an alternative view of the vehicles committed to bookings, holds and service. Open a date to see the records | R-01, R-04 |
| Quoting by phone | What is free for the entire period? | Enter exact times once, check cleaning and clearance, carry the selected car and dates into the booking | R-01, R-02 |
| Serving a repeat customer | What can I safely reuse? | Carry over contact and car only. Review dates, new terms, evidence and payments from scratch | R-02, R-09 |
| Preparing a vehicle | When is this car needed next? | Fleet status filters, category search, next commitment and a seven-day strip per car | R-01, R-05 |
| Handing over the keys | Which photos did the server receive? | Direct navigation to each exterior view and saved count per phase | R-03 |
| Closing a shift | Which balances need work? | Show the components of held deposits, sort the queue by value or date and give the owner a daily register by currency | R-05, R-06 |
| Coordinating the team | Where is work unassigned? | Compare next handover counts and open a list to allocate them | R-08 |
| Picking up or returning | How do I remember the time without exposing my trip? | Stage guidance and an offline calendar file with local schedule converted to UTC, excluding phone, financial details and access credentials | R-07, R-09 |

## Visual direction

Use DM Sans throughout with tabular numerals for counts, times and amounts. Keep ink #191C30, paper #FFFFFF, mist #F6F7FB, violet #6048E7, teal #008B79 and amber #C56A09. Align titles, customer names and controls to the left, amounts to the right. White space separates tasks. Use one icon vocabulary, Lucide.

Two possible desktop arrangements were considered.

```
A  totals | totals | totals | totals
   trend  | trend  | chart  | chart
   table  | table  | table  | table

B  Available   Pickups   Returns   Deposits
   Dispatch by date             Fleet now
   Handovers and vehicle        Needs attention
   Owner register               Agency tools
```

Choose B. A generic trend cannot tell a dispatcher which keys to prepare. Pair daily departures and arrivals with the cars involved, let a date open the manifest and keep the physical state of the fleet separate from future commitments. On phones prioritize today's handovers, then the charts. Keep Calendar as the launch screen for the existing desk. Support a direct link to Overview.

## Research and boundaries

The local [UI UX Pro Max skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) recommended a dense analytical workspace and a second, non-color way to read a chart. The Frontend Design review favored one distinctive focal point. Follow [Tableau's visual practices](https://help.tableau.com/current/blueprint/en-us/bp_visual_best_practices.htm) for discoverable filters and [W3C's chart guidance](https://www.w3.org/WAI/tutorials/images/complex/) for numeric alternatives.

Show only values supported by the current records. A scheduled return is a plan. Availability still requires exact dates. Recorded payments exclude opening balances from imports and follow corrections. Deposit receipts are separate from rental receipts. Avoid forecasting profit or promising delivery until an agency has supplied its policies and costs.
