# Rebuild carrier health on Amazon's model

**Short answer: throw away the current score and the current "Ratings" page, but keep most of the tables and the appeal flow underneath, and build a new Account Health engine that works like Amazon Seller Central's.** That means one 0-1000 rating with three colour bands. Points come off for each policy violation, by a published severity table. Points come back when an item is fixed, overturned on appeal, or ages out. A short list of performance metrics with public targets sits next to the rating. A fixed ladder runs warning → cure period → restriction → suspension → deactivation, and every step has a notice and an appeal. Amazon built exactly this in 2022 to replace "a list of policy violations" with one score that is "the determining factor for account suspension" ([About Amazon](https://www.aboutamazon.com/news/small-business/amazon-helps-sellers-manage-their-account-health)). The trucking industry already measures carriers with the same four things (on-time, tracking, fall-offs after booking, app/document use) over roughly the last 20 loads ([Uber Freight](https://help.uber.com/freight/carrier/article/carrier-performance-program?nodeId=609e5cff-5b9b-455a-8050-1caed66c16b7); [J.B. Hunt](https://www.jbhunt.com/blog/j-b-hunt-360/carrier/boost-your-service-with-my-performance-in-carrier-360)), so carriers will recognise the logic. The timing is unusually good. Prod has **0 ratings, 0 violations, 3 delivered trips and 0 cancellations** (LoadBoot prod check, 15 Dec 2026), so there is no history to migrate and no carrier to hurt. The current engine also does not work as a deterrent today. The only score gate (`cc_prebook_check`) is never called by any server booking function, so a "critical" carrier can still book (LoadBoot prod check, 15 Dec 2026). Fear only works when the consequence is real, so the most important part of this plan is **server-side gates**, not the design. The design comes second. The legal side is manageable: the US gig-worker deactivation laws do not name freight, but their common pattern is the safe standard to copy. That pattern is written rules, specific reasons, notice, a human appeal with a deadline, no money fines, and no penalty for turning down loads.

A note on how to read this report. In the tables, **S** means the rule or number comes directly from a cited source, and **D** means it is my design choice for LoadBoot (an inference, not a sourced fact). Amazon's own help pages render with JavaScript and could not be fetched, so Amazon details come from Amazon's news posts, an Amazon help PDF, Amazon forum moderators, and dated third-party guides. **Amazon does not publish how many points each violation costs**, and Amazon Relay does not publish its grade cutoffs ([Seller Labs](https://www.sellerlabs.com/knowledge-base/how-amazon-account-health-rating-ahr-works-the-complete-seller-s-guide/); [Amazon Relay](https://relay.amazon.com/blog/amazon-relay-performance-score)). Every point value below is therefore LoadBoot's own design, published openly on purpose. This is not legal advice. Several legal pages returned errors to the fetch tool, so a short review by a transportation lawyer is recommended before enforcement goes live.

## Amazon's engine is a penalty ledger plus a volume buffer

Amazon's Account Health Rating (AHR) runs from 0 to 1000. **200-1000 is Healthy (green), 100-199 is At Risk (yellow), and 0-99 is Unhealthy or Critical (red)**, and red means "eligible for deactivation at any time" ([Seller Labs](https://www.sellerlabs.com/knowledge-base/how-amazon-account-health-rating-ahr-works-the-complete-seller-s-guide/)). Every new seller starts at 200 and is measured on "policy adherence and selling activities over the last 180 days". In Amazon's words, points are deducted "each time we find a new policy violation" and "added back when you successfully address that violation". Sellers also "gain 4 points for every 200 successful orders" ([Amazon help text quoted on Seller Forums](https://sellercentral.amazon.com/seller-forums/discussions/t/c9e6150e31d5d239270cfb32b9e4fd7a)). So the AHR is really two engines: a penalty ledger that only subtracts, and a reputation buffer that only adds with clean volume. Violations carry a severity of Critical, High, Medium or Low, and repeats cost more ([Seller Labs](https://www.sellerlabs.com/knowledge-base/how-amazon-account-health-rating-ahr-works-the-complete-seller-s-guide/)). **A Critical violation drops the score straight to 0 and gives about 3 days to act** before deactivation ([Amazon AHR FAQ, as reported](https://sellercentral.amazon.com/gp/help/external/GR786P4BPEVKTBAG)). That single rule is the strongest deterrent in the design.

The dashboard has three panels: Policy Compliance (one row per category, each with a count), Customer Service Performance (Order Defect Rate), and Shipping Performance (four metrics, each with its target and window). Fix and appeal links sit on each item ([Amazon moderator guide](https://sellercentral.amazon.com/seller-forums/discussions/t/8a41416f-e1ad-4221-9675-7145d5cc5e28)). Amazon splits its metrics into **enforced ones that can deactivate** and **advisory ones that only affect perks** ([ChannelX](https://channelx.world/2020/06/amazon-account-health-metrics-split-into-contractual-and-nice-to-have/)). The enforced targets are: ODR under 1% over 60 days, cancellation rate under 2.5% over 7 days, late shipment rate under 4%, and valid tracking above 95% ([Amazon help PDF](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf)). The reward side is Account Health Assurance (AHA). Sellers who keep the AHR at about 250 or higher for 6 months, with an emergency contact on file, are not deactivated as long as they work with Amazon within **72 hours** of being contacted. Suspected fraud is excluded ([Amazon blog](https://sell.amazon.com/blog/announcements/seller-account-health-assurance); [SPS Commerce](https://www.spscommerce.com/community/articles/how-does-amazons-account-health-assurance-work)). Appeals use a three-part Plan of Action: root cause, what you already fixed, and how you will prevent it ([EntreResource](https://entreresource.com/amazon-suspension-appeal/)).

Amazon's weaknesses matter as much as its strengths, because LoadBoot can fix them. Sellers complain that the point formula is hidden, that complaints from competitors create false positives, and that appeals come back as form letters ([CNBC](https://www.cnbc.com/2019/07/20/amazons-updated-suspension-policy-still-has-sellers-worried.html)). Healthy sellers also panic when they see "252 out of 1000" ([The FBA Guys](https://thefbaguys.com/blog/amazon-account-health-rating-explained)). The plan below keeps Amazon's structure and fixes these four complaints. It **publishes the point table**, counts a complaint only when it comes from at least two different reporters or a staff member has verified it (the eBay rule ([eBay](https://www.ebay.com/help/policies/selling-policies/seller-performance-policy?id=4347))), gives a specific written reason on every rejected appeal, and shows each item's "ages out on" date so a carrier can see recovery coming.

Freight already has the carrier version of this. Amazon Relay grades carriers on the last 6 weeks of hauls using four metrics (On-time, Acceptance, App usage, Disruption-free). **The overall score equals the lowest metric.** The score refreshes weekly with a daily prediction, and contract loads need a grade of B or better ([Amazon Relay](https://relay.amazon.com/blog/amazon-relay-performance-score)). Uber Freight publishes three tiers per metric:

| Uber Freight metric | Top Carrier | In good standing | At risk |
|---|---|---|---|
| On-time pickup and delivery | 95% or more | 85% or more | under 85% |
| Automated tracking | 85% or more | 50% or more | under 50% |
| Cancellations | 5% or less | 10% or less | over 10% |

Uber's window is the last 20 loads, and the weakest metric decides overall status ([Uber Freight](https://help.uber.com/freight/carrier/article/carrier-performance-program?nodeId=609e5cff-5b9b-455a-8050-1caed66c16b7)). Its ladder is the clearest one published in freight: at risk, then 20 loads to improve, then a **7-day suspension**, then one more 20-load chance, then permanent deactivation. Cancellations made at least 24 hours before pickup, or within 15 minutes of booking, carry no penalty ([Uber cancellation policy](https://help.uber.com/freight/carrier/article/carrier-performance---cancellation-policy?nodeId=280175c7-aa18-4091-8b90-ebd8b9e3e646)). Showing the scorecard in near real time changed behaviour: Uber reported +1.0% on-time drop-off and +1.0% auto-tracking (company figures, 2022) ([Uber Engineering](https://www.uber.com/en-MX/blog/uber-freight-carrier-metrics-with-near-real-time-analytics/)). That is direct evidence that a visible health page reduces bad behaviour, which is what the owner wants. On the safety side, C.H. Robinson moved carriers to "non-certified" in May 2026 when their FMCSA data exceeded its internal model. They lost booking at once, but loads already in transit still delivered and got paid ([FreightWaves via Yahoo Finance](https://finance.yahoo.com/economy/policy/articles/c-h-robinson-removing-carriers-122950741.html)).

## Today's engine never punished anyone and cannot block anyone

The current system was built carefully but is not a working deterrent. Its score is 100 minus capped deductions across five groups: Service reliability 35, Communication and tracking 20, Compliance and documents 20, Conduct 15, Financial 10. It uses a 180-day window and tiers of building / healthy (90+) / at_risk (70-89) / critical (under 70) (LoadBoot prod check, 15 Dec 2026; `migrations/ct-waveBK-health-v2/bk_health_0002_pending_docs_in_review.sql`). Four defects in the formula make it unfit as an Amazon-style engine. First, **the Conduct group caps strikes at 15 points**, so a −40 "critical" strike costs a clean carrier only 15 points. It leaves them at 85, which is at_risk and never critical (repo inventory, `bk_health_0002...sql` lines 142-157). The most serious offence cannot reach the worst tier. Second, **cancelled trips with `cancelled_by` NULL count as carrier cancellations**, so a cancel by a broker or by the system can hurt the carrier (LoadBoot prod check, 15 Dec 2026). Third, grace ("building") switches off only on-time, pickup, cancellations and tracking, yet the page copy says "nothing counts against you yet". Fourth, overdue platform dues are mixed into a safety-and-service score.

Enforcement is the bigger gap. The only score gate is the "account health not critical" line inside `public.cc_prebook_check`, and **no server function calls `cc_prebook_check`**. Only the Command Center booking-requests screen and the carrier app display it. Pausing is manual through `cc_pause_carrier` (LoadBoot prod check, 15 Dec 2026). Even so, Command Center help text tells staff that critical means "BOOKING PAUSED automatically by the prebook gate" (`app/command-center/views/carrier360.js:1687-1692`), which is not true. Every strike is issued by hand. No event, such as a late delivery or a GPS gap, ever creates one. The first violations table had 0 rows "after months live" in the September audit (`docs/CC-AUDIT-2026-09-02.md`), and it still has 0 today.

The carrier "Ratings" page (`app/carrier/app.js` `loadHealth` about L3380-3636, copied in `mobile/src/screens/ratings.tsx`) has the problems the coordinator listed. The star card shows an average from the first rating ("Needs work ★1.0") while the trust card hides stars until there are 3. "Rate your trips" counts LoadBoot-direct trips that the rate list can never show. Keyword routing sends "Platform dues" to Trips and violations to Documents. The text explainer mentions disputes and dispatch preferences that are not in the formula. On-time is computed three different ways. The star rating is the 8th card on a tab named Ratings. Light-theme colours are hard-coded in a dark portal, and a "Trips completed" bar is just trips × 4%. The worst problem is legal. A **Bronze/Silver/Gold/Platinum tier is computed only in the browser and claims "Higher tiers rank you higher in broker matching"**, but nothing on the server uses it. Under FTC Act Section 5, a benefit claim must be true and substantiated, so this line should be deleted now ([15 U.S.C. 45](https://www.law.cornell.edu/uscode/text/15/45)). There are also five overlapping "scores": server health, trust score, the A-D scorecard, the client-side `computeHealth` in Carrier 360, and the client tier. A carrier cannot tell which one matters.

### Keep, rebuild, delete

| Part | Decision | Why |
|---|---|---|
| `app_private.account_violations` (0 rows) | **Keep and extend** (new columns below) | Right shape for a ledger. Empty, so it is safe to alter |
| `reinstatement_requests` + `cc_pocket_submit_reinstatement`, `cc_review_reinstatement`, `cc_request_poa`, the `reinstate` screens (web + `mobile/src/screens/reinstate.tsx`) | **Keep**, add kinds and POA fields | Amazon-style appeal flow already exists and works |
| `party_ratings` + `rating.invite` cron | **Keep**, add LoadBoot as rater on direct loads | Ratings feed only the defect metric, never the score alone |
| `cc_pause_carrier`, `organizations.status` (active/suspended/paused/pending) | **Keep** as the executor of suspensions | Already wired to the carrier banner and emails |
| Compliance requirements engine (`compliance_requirements`, `carrier_compliance`) | **Keep** as the documents panel source | Mandatory packet logic is already the booking gate (`cc_request_book_load`) |
| Email keys `account.violation`, `account.pause`, `account.resume`, `health.poa_required`, `compliance.expiring`, `rating.invite` | **Keep and reuse** | Already in the catalog, so no new keys are needed for these |
| `cc_account_health` 100-point formula, the 5 groups, the 15-point conduct cap, "building" rule | **Replace** with the new ledger + metrics | Cannot express Critical = 0, and its tiers are not enforced |
| `cc_prebook_check` health line | **Keep for display only**. The real gate moves into booking functions | It is never called server-side |
| `health_adjustments` free ± points (0 rows) | **Retire** (block new writes, drop later) | Free-form points are the "opacity" Amazon is criticised for |
| Client Bronze-Platinum tier, "ranks you higher" copy | **Delete now** | Unsubstantiated benefit claim (FTC §5 risk) |
| `fixDest()` regex routing, stale explainer, trips×4% bar, duplicate score, 3 on-time formulas, hard-coded light colours | **Delete** | Replaced by server-sent action links and one definitions block |
| Carrier 360 `computeHealth()`, A-D `cc_carrier_scorecard` "good standing" score, separate trust "score" number | **Delete or merge** into the one engine | One account, one health answer |
| Overdue platform dues inside health | **Move out** to a separate billing hold | Health should measure safety and service only (see decisions) |
| Health score shown in `cc_partner_eligible_carriers`, `cc_partner_carrier_directory`, `cc_agent_carrier_directory`, `cc_partner_360` | **Replace** with verifiable facts | Defamation risk (see the broker section) |

## The new engine: a 0-1000 rating, a published point table, and five metrics

### The rating and its bands

LoadBoot should copy Amazon's scale and bands exactly (S), so the owner gets "Amazon standard" and carriers who sell on Amazon recognise it. It should change one number (D). **New carriers start at 300, not 200.** Under Amazon's 200 start, a new seller drops into At Risk after any violation at all, and most LoadBoot carriers are small owner-operators who will never build Amazon-scale volume buffers. Starting at 300 means one Low or one Medium violation keeps a new carrier green, while one High or two Mediums turn them yellow. That is strict enough to make them careful without turning a first mistake into a crisis. The clean-load bonus is **+5 for each delivered load in the last 180 days that had no violation and no defect**, capped at 1000 (D, scaled from Amazon's +4 per 200 orders because carriers haul tens of loads, not thousands). The bonus never punishes low volume; it only adds. That matters, because the legal research says never to penalise low hours or declined offers ([Minnesota HF4746 summary](https://www.house.mn.gov/hrd/bs/93/HF4746.pdf); [Prop 22 summary](https://vigarchive.sos.ca.gov/2020/general/propositions/22/title-summary.htm)).

| Band | Range | Colour | Plain words shown to the carrier | Basis |
|---|---|---|---|---|
| Healthy | 200-1000 | Green | "Your account is in good standing. No risk to your booking." | S (Amazon bands), D (wording) |
| At risk | 100-199 | Amber | "Act now. Submit a Plan of Action or fix the items below, or booking limits will start." | S bands, D wording |
| Critical | 0-99 | Red | "Booking is on hold or about to be. Respond within the deadline shown." | S bands, D wording |

### The policy table (published to every carrier)

Severity sets the points. A **repeat of the same policy within 180 days moves one severity level up** (Low → Medium → High). A third High within 180 days is treated as Critical (D; Amazon says repeats cost more but does not publish how ([Seller Labs](https://www.sellerlabs.com/knowledge-base/how-amazon-account-health-rating-ahr-works-the-complete-seller-s-guide/))). "Fixable" items give their points back as soon as the carrier fixes them, as Amazon does ([Seller Forums quote](https://sellercentral.amazon.com/seller-forums/discussions/t/c9e6150e31d5d239270cfb32b9e4fd7a)). Conduct items only age out.

| Severity | Points | Ages out after | Fixable early? | Basis |
|---|---|---|---|---|
| Low | −25 | 90 days | Yes, if it is a document/profile fix | D |
| Medium | −75 | 180 days | Some (performance items clear when the metric recovers) | D (180 days = Amazon window, S) |
| High | −150 | 180 days | No, only by overturned appeal | D |
| Critical (zero tolerance) | Rating set to **0** while open | Stays on record 365 days | No. Staff decision after the carrier's response | S (Amazon Critical = 0), D (365 days) |

| Category (dashboard row) | Examples | Severity | Basis |
|---|---|---|---|
| Fraud and identity | Double brokering or re-brokering without written consent; using another carrier's MC; forged COI, BOL or POD; payment/bank diversion; creating a second account to escape a restriction | **Critical** | S (industry fraud classes: [Highway](https://highway.com/posts/2024-freight-fraud-trends); [Keelway](https://www.keelway.com/learn/prevent-double-brokering)), D (severity) |
| Cargo security | Holding freight hostage for payment; confirmed cargo theft or misdirection | **Critical** | S (CargoNet: losses up about 60% to about $725M in 2025, with deception-based theft rising ([Supply Chain 24/7](https://www.supplychain247.com/article/cargonet-report-cargo-theft-losses-2025))), D |
| Safety and conduct | Violence, threats, harassment; a verified report of a driver under the influence | **Critical** | S (DoorDash zero tolerance ([DoorDash policy](https://help.doordash.com/legal/document?type=dx-deactivation-policy&region=US&locale=en-US))) |
| Load integrity | No-show with no notice (truck never arrives); unapproved driver or truck swap; false status or "delivered" updates; inflated detention/lumper claims | High | D |
| Cargo claims | Staff-verified carrier-liable damage or shortage (High above an owner-set dollar line, Medium below it) | Medium / High | D |
| Professional conduct | Verified abusive (not threatening) communication; soliciting a LoadBoot-direct customer around LoadBoot, only if the carrier agreement says so | Medium | D (owner decision) |
| Performance target missed | Any enforced metric in "breach" at the weekly lock (next section) | Medium, clears automatically when the metric recovers | S (Amazon "off-target" notices ([Amazon help PDF](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf))), D (points) |
| Documents and records | POD not uploaded 72h after delivery once reminded; profile facts that do not match FMCSA, fixed after a request | Low (fixable) | D |

Three problems never cost points, because they are not misconduct. They are **holds** that lift by themselves once the facts are fixed (D, following Minnesota's rule that losing access for failing licensing or insurance requirements is not a "deactivation" ([Minn. Stat. 181C](https://www.revisor.mn.gov/statutes/cite/181C/full))):

| Hold | Trigger | Effect | Lifts when | Basis |
|---|---|---|---|---|
| Compliance hold | Authority not active; insurance cancelled or expired; mandatory packet document expired | Cannot book. Live loads continue | Valid document verified (automatic) | S (vendor monitoring of authority/insurance ([MyCarrierPackets](https://mycarrierpackets.com/IntegrationGuide))), D |
| Verification hold | FMCSA contact email/phone/address changed; bank details changed; the same phone, email or bank appears on another MC | Cannot book or receive new payouts to the new bank until re-verified | Staff re-verify the identity (target 1 business day) | S (Highway detected **109,672** FMCSA contact changes in 2024 ([Highway](https://highway.com/posts/2024-freight-fraud-trends))), D |
| Safety-data advisory | Public FMCSA data: a Conditional or Unsatisfactory safety rating, or out-of-service rates far above the benchmark | Conditional: no high-value/hazmat loads. Unsatisfactory: compliance hold | Rating upgraded | S (C.H. Robinson gate ([FreightWaves](https://finance.yahoo.com/economy/policy/articles/c-h-robinson-removing-carriers-122950741.html))), D |

FMCSA scoring itself stays outside the rating. Property-carrier BASIC percentiles are hidden from the public, so LoadBoot cannot read them. Only inspections, out-of-service counts, crashes and safety ratings are public ([FMCSA CSA](https://csa.fmcsa.dot.gov/About/Measure)). The live system is still SMS v3.21: 7 BASICs, a 24-month window, 3/2/1 time weights, and 65/80/80% thresholds for general freight. The approved overhaul is not live, and FMCSA's target is by 30 Sep 2027 ([SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf); [LucidELD](https://lucideld.com/news/fmcsa-csa-changes-2026)). Show these numbers on the page as information and build the mapping so it can switch to the new "compliance categories" in 2027.

### Five enforced metrics and three advisory ones

Volume is the hard constraint. LoadBoot has 3 delivered trips in total, and small carriers haul few loads through any one platform. So every metric uses a **fixed count of the carrier's last 20 loads within 180 days** (S: Uber and J.B. Hunt use 20 loads) with a **minimum of 5 loads before it is graded** (D, modelled on FMCSA's rule that a carrier with fewer than 3 relevant inspections gets no percentile ([SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf))). Below the minimum the page says "Not graded yet: 3 of 5 loads". This replaces the old "building" grace, and it drops the "account under 30 days" condition. Policy violations count from day one for everyone, and the page says so honestly. Metrics lock weekly, and the page shows a daily forecast, as Amazon Relay does ([Amazon Relay](https://relay.amazon.com/blog/amazon-relay-performance-score)). A defect counts only after its 7-day dispute window closes (D, like Amazon's metric reporting delays ([Amazon moderator guide](https://sellercentral.amazon.com/seller-forums/discussions/t/8a41416f-e1ad-4221-9675-7145d5cc5e28))).

| Metric | Definition | Green (target) | Amber (at risk) | Red (breach: can restrict) | Basis |
|---|---|---|---|---|---|
| Load fall-off rate | Carrier cancellations after booking + no-shows ÷ loads booked. Free if cancelled within 15 min of booking or 24h or more before pickup | ≤5% | 5-10% | >10% | S (Uber tiers and free-cancel rules; J.B. Hunt "Load Fall Off") |
| On-time pickup | Arrived by the end of the appointment window + **15 min grace**. Scheduled appointments only | ≥95% | 85-94% | <85% | S (Uber tiers; 15-min grace is the common default ([TrackFlo](https://help.trackflo.tech/success-recipes/score-carriers-and-customers-on-on-time-performance-ns5fd))) |
| On-time delivery | Same rule at delivery | ≥95% | 85-94% | <85% | S (Uber) |
| Tracking compliance | Live tracking (app or ELD) started at least 2h before the pickup window closes and kept to delivery | ≥90% | 50-89% | <50% | S (C.H. Robinson 2-hour rule ([CHR FAQ](https://www.chrobinson.com/en-us/carriers/faq/)); Uber 50% floor), D (90% target kept from today) |
| Load defect rate | Delivered loads with a staff-verified claim, a verified complaint, or a 1-2★ rating with a stated reason ÷ delivered loads. Counts only if from ≥2 different raters or staff-verified | ≤5% (at most 1 in 20) | 5-10% | >10% | S (Amazon ODR idea; eBay distinct-reporter guard), D (thresholds) |
| POD within 24h of delivery | Advisory: perks only | ≥90% | n/a | n/a | D (no industry standard found) |
| Message response time | Advisory: replies to dispatch/broker check-calls within 30 min during the load | ≥90% | n/a | n/a | D |
| Star rating | Advisory: shown only after 3 ratings, never deducts by itself | n/a | n/a | n/a | S (today's 3-rating rule), D |

**Acceptance rate is never measured.** Turning down a load is a carrier's right. Penalising it is the clearest "control" evidence in contractor-classification law, and DoorDash ties acceptance only to perks ([DoorDash](https://help.doordash.com/dashers/s/article/Dasher-Ratings-Explained?language=en_US); [Prop 22 summary](https://vigarchive.sos.ca.gov/2020/general/propositions/22/title-summary.htm)). The overall metric status follows **the weakest metric** (S: Relay and Uber), and the page names that metric first.

### Events outside the carrier's control do not count

Every metric event can be excluded with evidence, and the page publishes the reason codes, because "definitions differ across the industry and carriers will dispute anything undefined" ([SupplyChainBrain](https://www.supplychainbrain.com/blogs/1-think-tank/post/44057-building-a-carrier-scorecard-that-actually-changes-behavior)). Excluded automatically: cancellations by the broker, shipper or LoadBoot; appointments changed by the shipper or broker; delays caused by an earlier LoadBoot load (S, Uber's waiver); LoadBoot platform or tracking-app outages; crashes found not preventable (S, FMCSA's Crash Preventability program ([SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf))). Excluded on request with proof: shipper or receiver detention shown by timestamps, severe weather, road closures, and police or inspection holds that ended without an out-of-service order. This fix also needs one data rule. **Every new cancellation must record `cancelled_by` and a reason code**, and a NULL is never counted against the carrier (D, fixing today's bug).

## The ladder makes violations frightening because every step is visible and real

The deterrent comes from three things together: every carrier can see exactly where they stand, every next step is named with a date, and the server really enforces it. Partial restrictions are the strongest tool. They hurt without ending the business, as Amazon's per-category removals do ([Amazon help PDF](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf)). The notice periods follow the strictest US pattern found. Seattle requires 14 days' notice before deactivation, and immediate action only for "egregious misconduct" ([Seattle OLS](https://www.seattle.gov/laborstandards/ordinances/app-based-worker-deactivation-rights-ordinance)). The EU P2B rule requires reasons at the time of a restriction and 30 days' notice before termination ([P2B Art. 4](https://www.legislation.gov.uk/eur/2019/1150/article/4)). Neither law binds LoadBoot today, but they are the safest shape to copy.

| Level | Trigger | What happens | Notice | Ends when | Basis |
|---|---|---|---|---|---|
| 0 Healthy | Rating ≥200, no metric in breach | Nothing | n/a | n/a | S |
| 1 Heads-up | A metric within 5 points of its floor, or rating 200-249 | In-app card + weekly digest. No limits | n/a | Metric/rating improves | S (DoorDash/Uber near-threshold notices), D |
| 2 Warning | Any new violation, a metric in breach, or rating under 200 | Email + in-app (+SMS for High/Critical) naming the rule, the load IDs, the data and the fix. **7 days to dispute.** Plan of Action requested if under 200 | Immediate | Item resolved, aged out or overturned | S (Uber 7-day report window ([Uber](https://www.uber.com/us/en/blog/new-reports-experience/))) |
| 3 Cure period | Metric still in breach after the warning | **Next 10 loads or 60 days** to get back to target | Immediate | Metric back at target | S (Uber's 20-load cure), D (10 loads for low volume) |
| 4 Restricted | Cure failed; or At risk for 30 days with no accepted Plan of Action; or 2 open High items | No high-value, high-theft or hazmat loads; no LoadBoot-direct premium lanes; at most 2 active loads; Top Carrier perks paused | **7 days** before it starts | Metric at target for 10 loads, or rating ≥200 with an accepted Plan of Action | S (Amazon scoped removal), D (scope, 7 days) |
| 5 Suspended | Rating under 100 from accumulated items; or a restriction broken again within 180 days | Cannot book new loads for **at least 7 days** and until a Plan of Action is accepted. **Loads in transit finish and are paid** | 72h (the earlier steps already warned) | Plan of Action accepted after 7 days | S (Uber 7-day suspension; C.H. Robinson pays in-transit loads), D |
| 6 Deactivated | A second suspension within 180 days not cured; or a confirmed Critical | Account closed. Always a human decision | **30 days** for performance; immediate for a confirmed Critical | Appeal won | S (P2B 30 days; Seattle egregious-misconduct exception) |
| Critical track | Any zero-tolerance report | Rating set to 0 and booking held **at once**. **72 hours** for the carrier to respond with evidence. Staff decide within 2 business days | Immediate, with reasons | Not confirmed → everything restored. Confirmed → level 6 | S (Amazon 3-day window), D |

Appeals use one-click "Dispute this" on every item and the three-field Plan of Action (root cause, actions taken, prevention, plus uploads) (S, [EntreResource](https://entreresource.com/amazon-suspension-appeal/)). The service levels are D but stay inside the published benchmarks: holds within 2 business days, other disputes within 7, and never more than 14 days, which is Seattle's limit ([Seattle OLS](https://www.seattle.gov/laborstandards/ordinances/app-based-worker-deactivation-rights-ordinance)). Deactivations can be appealed for 90 days (S, Seattle). While a carrier's **first** dispute on a Low or Medium item is open, its points do not count (D). A rejection must state the specific reason, never a form letter. The reviewer must be a human with power to overturn, and every input and decision is kept for **3 years**, the Colorado ADMT standard ([Wiley](https://wiley.law/alert-Colorados-AI-Rules-Are-Here-Key-Dates-and-Steps-for-ADMT-and-Chatbot-Compliance)) and the Minnesota record rule ([Minn. Stat. 181C](https://www.revisor.mn.gov/statutes/cite/181C/full)). Disputing, complaining or leaving a bad review of a broker never lowers a carrier's health, because that would be retaliation.

Five legal limits shape the wording and the consequences. **No money fines and no automatic deductions as penalties.** Truth-in-Leasing requires every chargeback to be itemised in writing in advance, and fines are "control" evidence ([49 CFR 376.12](https://www.law.cornell.edu/cfr/text/49/376.12)). **Measure outcomes, not methods.** Routes, hours and fuel stops are not health inputs, and tracking is a per-load requirement with consent. Control remains a primary factor in the federal contractor rule effective 22 Jan 2027 and in California's AB5, which applies to trucking ([DOL](https://www.dol.gov/index.php/newsroom/releases/whd/whd20261119); [FreightWaves](https://www.freightwaves.com/news/ooidas-fight-against-ab5-in-california-dealt-another-loss)). **Use eligibility language** ("load access", "action needed"), never "discipline" or "write-up". **Never restrict a carrier for working with other brokers.** **Treat a restriction like a deactivation** for notice and appeal, because Seattle and NYC count partial loss of access as deactivation ([Seattle SHRR 260](https://seattle.gov/documents/Departments/LaborStandards/SHRR_260_Final_Rules_3.26.25_ADA.pdf); [NYC LL 34/2026](https://digitalpolicyalert.org/change/22310-new-york-city-local-law-in-relation-to-the-wrongful-deactivation-of-app-based-contracted-delivery-workers-local-law-no-34-of-2026)).

### The reward side gives carriers something to protect

Fear works better when there is something to lose. Two rewards copy Amazon and Uber. **LoadBoot Protected** is the AHA version (D, from S). A carrier qualifies with a rating of 400 or more for 90 days (no more than 10 days below), no open High or Critical items, and a verified emergency contact. Before any restriction or suspension, that carrier gets a call from staff and 72 hours to work with LoadBoot. Holds and zero-tolerance items are excluded, as in Amazon's AHA ([Amazon blog](https://sell.amazon.com/blog/announcements/seller-account-health-assurance)). **Top Carrier** is the Uber version (S, [Uber Freight](https://help.uber.com/freight/carrier/article/carrier-performance-program?nodeId=609e5cff-5b9b-455a-8050-1caed66c16b7)). A carrier qualifies with all five enforced metrics at target, at least 10 delivered loads in 90 days, a Healthy rating and no open items, checked monthly. The perks are a badge visible to brokers, first offer on LoadBoot-direct loads, and (owner decision) faster pay on direct loads. Uber pays its Top Carriers in 2 days after POD. Every perk must be **actually built into matching and pay before it is advertised**, because claiming a benefit that does not exist is the FTC risk that kills today's Bronze-Platinum tier.

## Gates, notifications and the staff side turn the score into consequences

### Server gates

One cached row per carrier, `app_private.carrier_health_current`, holds the rating, band, ladder level, holds, restriction scope and badges. It is recomputed on every relevant event and by a daily cron. A new `app_private.health_gate(org, load)` reads that row and is called **inside** `cc_request_book_load`, inside every staff and dispatcher function that assigns a carrier to a load, and inside the filter of `cc_partner_eligible_carriers` (D). It blocks on: compliance hold, verification hold, suspended, deactivated, Critical-track hold, and restriction scope (load value, hazmat flag, direct premium lane, active-load cap). Gates fail closed for holds and fail open for metric-only restrictions if the health computation errors, so a bug cannot silently strand every carrier. `cc_prebook_check` keeps its display line but now reads the same row, so Command Center, carrier and server finally agree. Booking is blocked only at the server; client checks are for display.

### Notifications

Every message goes through `app_private.email_catalog`, with the premium shell and `app_private.email_kit`, with `{{contact_inline}}` tokens and never the Riley number. Health notices belong to the unblockable `account_critical` group. Walmart makes performance alarms impossible to unsubscribe from for the same reason ([Walmart](https://marketplacelearn.walmart.com/guides/Performance/Performance%20standards/Performance-alarms)).

| Key | Status | When it fires | Group / SMS |
|---|---|---|---|
| `account.violation` | Existing, reuse | New ledger item (warning) | account_critical, SMS for High/Critical |
| `health.poa_required` | Existing, reuse | Rating under 200 or staff demand | account_critical |
| `account.pause` / `account.resume` | Existing, reuse | Suspension starts / ends | account_critical, SMS |
| `compliance.expiring` | Existing, reuse | Insurance or document expiring in 30/14/7/1 days | account_critical, SMS at 7 and 1 days |
| `health.heads_up` | New | Level 1 (in weekly digest) | Opt-out allowed (not essential) |
| `health.cure_started` | New | Level 3 starts, with load count and deadline | account_critical |
| `health.restriction_notice` / `health.restriction_started` | New | 7 days before, and on the day | account_critical, SMS |
| `health.critical_hold` | New | Zero-tolerance hold, 72h countdown | account_critical, SMS |
| `health.compliance_hold` / `health.verification_hold` | New | A hold is placed or lifted | account_critical, SMS |
| `health.appeal_received` / `health.appeal_decided` | New | Dispute or Plan of Action received or decided, with the specific reason | account_critical |
| `health.deactivation_notice` | New | 30-day notice, or immediate after a confirmed Critical | account_critical, SMS |
| `health.top_carrier_earned` / `health.protected_earned` | New | Reward gained or lost | Opt-out allowed |
| `health.adjustment`, `health.reset` | Existing, retire | Free-form ± points removed | Mark as retired in the catalog |

### Command Center

Rebuild `/account-health` (`app/command-center/views/accountHealth.js`) as a work queue sorted by deadline: Critical holds against their 72h clock, disputes and Plans of Action against their SLA, cure periods ending, restrictions due to start, compliance and verification holds, and items with expiring documents. The Carrier 360 health card shows the same ledger as the carrier sees, plus staff tools. To **issue** an item, staff pick a policy row; the severity and points come from the table and cannot be typed in. Load ID and evidence are required, and a preview shows the carrier notice. To **decide**, staff choose uphold or overturn and must write a reason. Restriction, suspension and deactivation need staff approval in the early phases. Every popup uses `openDrawer()`. If the AI Brain is ever given health tools, they need `brain_permissions` rows. Recommended: read and draft only, never issue or decide.

### What brokers see

A computed score shown to brokers is LoadBoot's own statement about a business, and Section 230 does not shield it. Freight-rating defamation is real money: a broker's false report about a carrier led to **$208,000 compensatory plus $250,000 punitive** damages (Greenline v. High Plains; citation not verified) ([Overdrive](https://www.overdriveonline.com/business/article/15705912/carrier411-freightguard-changes-spark-legal-concerns)). So brokers should see **verifiable facts, not the number or the violations** (D, from the legal research). Show: authority verified and its age, insurance valid until a date, loads completed on LoadBoot, on-time pickup and delivery %, fall-off %, tracking % (last 20 loads), the star rating once there are 3 ratings, and the Top Carrier badge. Restricted, suspended or held carriers simply do not appear as eligible for the loads they cannot take, and the directory says "Not available for booking right now" with no reason. Never show words like "fraud risk". Carriers can reply to reviews, and reviews are moderated only under a published neutral policy, in line with the FTC review rule's ban on suppressing negative reviews by threats ([16 CFR 465](https://www.federalregister.gov/documents/2024/08/22/2024-18519/trade-regulation-rule-on-the-use-of-consumer-reviews-and-testimonials)).

### Data model changes

| Object | Change |
|---|---|
| `account_violations` (live: id, org_id, kind, severity, points, note, created_by, created_at, resolved_at, resolved_by) | Add `policy_key`, `policy_version`, `trip_id`, `source` (staff/system/broker_report/vetting), `reporter_org`, `evidence jsonb`, `status` (open/disputed/upheld/overturned/resolved/aged_out), `expires_at`, `dispute_deadline`, `repeat_of`, `carrier_response`, `decided_by`, `decided_at`. Severity becomes low/medium/high/critical (0 rows, so no mapping needed) |
| `app_private.health_policy` (new) | Versioned policy rows: key, category, plain-English text, severity, points, age-out days, fixable, zero_tolerance, education link, effective_from, retired_at. The public policy page is generated from this table |
| `app_private.health_metric_snapshot` (new) | org, metric, as_of, numerator, denominator, value, target, floor, state, load ids, locked (weekly) |
| `app_private.health_exclusions` (new) | trip, metric, reason code, evidence, status, decided_by/at |
| `app_private.health_actions` (new) | Every ladder step and hold: level, scope jsonb, facts jsonb, policy_version, automated flag, approved_by, notice_at, effective_at, ends_at, lifted_at, lift_reason |
| `app_private.carrier_health_current` (new) | One cached row per carrier, read by gates and every screen |
| `reinstatement_requests` (live) | Add kinds `dispute` and `exclusion` beside `reinstate`/`health_poa`; add `violation_id`, `trip_id`, `root_cause`, `actions_taken`, `prevention`, `due_at`; formalise `more_info` |
| `party_ratings` (live) | Allow LoadBoot (rater_kind `loadboot`) to rate carriers on direct loads, so direct-load carriers can finally earn ratings |
| `trips` | `cancelled_by` required on new cancels + `cancel_reason_code` |
| `health_adjustments` (live, 0 rows) | Block writes now, drop after one release |
| New `public` RPCs | `cc_my_account_health()` (one call for the whole page), `cc_health_dispute`, `cc_health_request_exclusion`, staff `cc_health_issue` (kept behind a `cc_issue_violation` wrapper), `cc_health_decide`, `cc_health_queue`. Each one explicitly **revokes execute from public, anon**, and the anon SECURITY DEFINER list is checked by name after each migration (36 on prod) |

## The new Account Health page, section by section

Rename the tab from "Ratings" to **"Account Health"**. Load everything from one RPC in parallel (no serial calls). Use only dark-theme tokens. Ship web (`app/carrier/app.js`) and native (`mobile/src/screens/`) in the same piece of work. The order follows Amazon's dashboard (status first, then what is hurting you, then the panels) and Relay's habit of naming the weakest metric first.

```
┌───────────────────────────────────────────────────────────────┐
│ [AT RISK]  Act within 6 days to avoid booking limits   🛡 Protected? │  1 Status banner
├───────────────────────────────────────────────────────────────┤
│  Account Health Rating   175 / 1000                           │  2 Rating hero
│  0 ─────[red]──100──[amber]──200──[green]────────────── 1000   │
│  Forecast: 250 on 22 Dec (a Medium item ages out)              │
├───────────────────────────────────────────────────────────────┤
│  ACTION NEEDED (2)   ● High  No-show, Load LB-1042  [Dispute] 5d │  3 Action list
├───────────────────────────────────────────────────────────────┤
│  Healthy ─ Warning ─(Cure 4/10 loads)─ Restricted ─ Suspended  │  4 Ladder tracker
├──────────────┬──────────────┬─────────────────────────────────┤
│ Policy       │ Performance  │ Compliance & documents           │  5-7 Three panels
├──────────────┴──────────────┴─────────────────────────────────┤
│ Rewards · Ratings & reviews · History · Policy & definitions   │  8-11
└───────────────────────────────────────────────────────────────┘
```

| # | Section | What it shows | Pattern it copies |
|---|---|---|---|
| 1 | Status banner | Band word, one-sentence meaning, the next deadline, and Protected / Top Carrier badges. The red state names the hold and the response clock | Amazon AHA badge at top; Uber 7-day yellow banner |
| 2 | Rating hero | Horizontal 0-1000 bar with 100 and 200 marks (not a dial, so the safe line is obvious); number shown smaller than the band word; "last updated"; forecast line ("250 on 22 Dec: one item ages out") | Amazon colour bar; Relay daily prediction; fixes the "252 looks weak" complaint |
| 3 | Action needed | Open items sorted Critical → Low, each with load ID, date, points, deadline countdown, and buttons from the server (Fix / Dispute / Plan of Action / Request exclusion) | Amazon "take action / appeal" per item |
| 4 | Ladder tracker | A stepper showing the current level, what triggers the next one, and the date it would happen | Uber ladder, made visible (D) |
| 5 | Policy compliance | One row per category with a count. Zero shows a green tick. Tap opens the items with points and an "ages out on" date | Amazon Policy Compliance panel |
| 6 | Performance | Five metric cards (value, target, floor, "last 20 loads", colour), the weakest one first, a 12-week sparkline, "view loads" showing each load's effect, exclusion button per load; advisory metrics in a smaller row | Amazon Shipping Performance; J.B. Hunt "View Loads"; Relay lowest-metric rule |
| 7 | Compliance & documents | Authority, insurance (days left), COI, W-9, agreement, bank verified, FMCSA safety rating, public out-of-service counts; upload buttons; active holds | Amazon "Manage your Compliance" |
| 8 | Rewards | Top Carrier progress ("3 of 5 targets met, 4 more loads"), Protected progress (days at 400+) | Uber Top Carrier; Etsy Star Seller |
| 9 | Ratings & reviews | Average and count only after 3 ratings ("2 of 3 ratings received" before that), reviews with "reply" | Fixes today's ★1.0 contradiction |
| 10 | History | Timeline of every change to the rating, with dates, and appeal outcomes | D (answers Amazon's opacity complaint) |
| 11 | Policy & definitions | Link to the versioned Carrier Health Policy (point table, metric formulas, grace, exclusions, notice periods, appeal SLAs) | P2B Art. 5 ranking transparency ([EUR-Lex](https://eur-lex.europa.eu/eli/reg/2019/1150/oj/eng)) |

On phones the same order applies with panels 5-11 collapsed under their headers. The dashboard "health" card and notification routing (`/health|warning|violation|strike|score/` → health tab) keep working, but they link to the server-sent action instead of regex-guessed tabs.

## Seven small phases ship it safely on staging first

The repo holds only comment stubs for most health functions, so **phase 0 starts by reading the live bodies on staging** (filtered `pg_get_functiondef`, never a full dump). Migration numbers must be checked on staging before numbering, because 0700a/b already exist there from another session. Each phase is tested on throwaway staging carriers with demo isolation intact, then applied to prod only after the owner says yes.

| Phase | Ships | Carrier-visible? | Test on staging |
|---|---|---|---|
| 0 Quick fixes (bl_health_07xx) | Delete the Bronze-Platinum tier and its claim; fix the star contradiction (3-rating rule everywhere); stop counting `cancelled_by` NULL; fix the false "BOOKING PAUSED automatically" CC copy; fix the dark-theme colours and the stale explainer, web + native | Yes, small | Throwaway carrier with 1 rating and a NULL-cancel trip |
| 1 Policy and data model | `health_policy` v1 seeded, new tables and columns, `cancel_reason_code`, retire `health_adjustments` writes | No | Anon list still 35 staging / 36 prod by name |
| 2 Engine in shadow mode | Rating, metrics, exclusions and daily/weekly cron computed into `carrier_health_current`, visible only in Command Center for about 30 days | No | Scripted events on test carriers: no-show, late, Critical report, overturn |
| 3 New page + published policy | `cc_my_account_health()`, the new web + native page, policy page, banner "New policy takes effect on <date>" with **30 days' notice** | Yes | Every band and every panel on test carriers |
| 4 Ladder and notifications | `health_actions`, catalog rows for new keys (previewed with `email_kit`), dispute/POA/exclusion flows, staff queue. Restriction and suspension need staff approval | Yes | Full ladder on one throwaway carrier, then cleanup |
| 5 Server gates and broker facts | `health_gate()` inside booking and assignment functions; broker RPCs switch from score to facts | Yes | Booking refused at each hold; in-transit load still pays |
| 6 Rewards and automation | Top Carrier and Protected (after the perks are really built); automatic warnings and cure periods once shadow data proves accurate | Yes | Monthly evaluation run |
| 7 Identity and safety watch | FMCSA contact-change, bank-change and shared-identifier checks → verification holds; public FMCSA data panel | Yes | Simulated contact change on a test MC |

## Decisions for the owner

| # | Decision | Recommended default |
|---|---|---|
| 1 | Scale and starting point | 0-1000 with Amazon's bands, start at **300** (pure Amazon would be 200) |
| 2 | Do overdue platform dues belong in health? | **No**: use a separate billing hold, so health stays about safety and service |
| 3 | How automatic is enforcement at first? | Warnings and cure periods automatic; **every restriction, suspension and deactivation approved by a human** for the first 6 months |
| 4 | Notice periods | Restriction 7 days, performance suspension 72h, performance deactivation 30 days; zero-tolerance hold at once with 72h to respond |
| 5 | Pay for delivered loads during a suspension | **Always pay**; hold only a specific load's settlement where fraud on that load is confirmed, after legal advice |
| 6 | What brokers see | **Facts only** (on-time %, fall-off %, loads, insurance date, badge), never the number or violations |
| 7 | Top Carrier money perk | Start with badge + first offer of direct loads; add faster pay only after phase 5 data |
| 8 | Back-solicitation of LoadBoot-direct customers as a policy | Medium, only if the carrier agreement already contains a non-circumvention clause |
| 9 | Minimum loads before metrics are graded | **5 loads**, window = last 20 loads within 180 days |
| 10 | Cargo-claim dollar line for High vs Medium | $2,500 (D; set from LoadBoot's typical load value) |
| 11 | Lawyer review | One review by a transportation lawyer before phase 5 goes live, especially for California carriers and broker-visible facts |

## Conclusion

The main finding is that LoadBoot's real problem is not design but **missing consequences**. A beautiful page over a score that blocks nothing teaches carriers that violations are free. Once gates sit inside the booking functions, a smaller and simpler policy will deter more than today's five-group formula ever could. Zero real history turns the usual migration risk into an advantage: LoadBoot can publish the policy, give 30 days' notice, and start every carrier on the same clean line. Amazon, Uber Freight and Relay all show that a carrier who can see a published rule, a dated next step and a way back stays inside the rules.

The second finding is that copying Amazon exactly would copy Amazon's mistakes. Its three biggest complaints are hidden points, form-letter appeals and false complaints from rivals. These are cheap for LoadBoot to avoid, and avoiding them is also what US fairness law points towards: published rules, specific reasons, a human who can overturn, and no money fines. LoadBoot's thin volume is the one constraint Amazon never faced. That is why fixed 20-load windows, minimum counts and the two-reporter rule matter more here than any colour or gauge. Without them, a single bad week or one hostile broker could mark a good small carrier as unhealthy.
