# How US carriers are measured: FMCSA CSA/SMS, broker scorecards, shipper (Amazon Relay) scorecards

Research date: 15 Dec 2026. US only. Every number below has its source next to it; items marked (older) are pre-2025.

## 1. FMCSA CSA / SMS: BASICs, thresholds, window, weights, public vs hidden, status of the overhaul

### Takeaway
The live system is still SMS Methodology **v3.21** (methodology revised May 2026, document June 2026) with the **7 BASICs**, a **24-month** window, time weights **3 / 2 / 1** (0-6 / 6-12 / 12-24 months), severity weights **1-10** (capped at 30 per inspection per BASIC) and intervention thresholds **65% / 80% / 80%** for general property carriers (lower for passenger and HM carriers). The approved overhaul (Nov 2024 notice) is **not live** as of Dec 2026; FMCSA's stated target is by 30 Sep 2027.

### Cited Findings
**The 7 BASICs (live):** Unsafe Driving, Crash Indicator, HOS Compliance, Vehicle Maintenance, Controlled Substances/Alcohol, Hazardous Materials (HM) Compliance, Driver Fitness. SMS uses the last two years of roadside inspection and crash data plus investigation data, updated monthly — [FMCSA CSA "Measure"](https://csa.fmcsa.dot.gov/About/Measure)

**Intervention thresholds (Table 2-2, SMS Methodology v3.21, June 2026)** — [SMS Methodology PDF](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf):

| BASIC | Passenger | HM | General |
|---|---|---|---|
| Unsafe Driving, Crash Indicator, HOS Compliance | 50% | 60% | 65% |
| Vehicle Maintenance, Controlled Substances/Alcohol, Driver Fitness | 65% | 75% | 80% |
| HM Compliance | 80% | 80% | 80% |

- Percentiles are 0-100, **100 = worst**; computed within "safety event groups" of carriers with similar numbers of inspections/crashes, only for carriers with a non-zero measure — [SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf)
- A carrier at/above a threshold, or with one or more Acute/Critical violations found in an investigation in the past 12 months, gets the "prioritized" symbol and may get warning letters, investigations or monitoring — [SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf)
- Critical Violation counts only if violations are found in at least 10% of records checked and there is more than one occurrence. Examples: Acute = using a disqualified driver, using a driver known to have tested positive; Critical = false RODS, no driver qualification file — [SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf)
- HM threshold applies if a carrier has ≥2 HM-placardable vehicle inspections in 24 months AND ≥1 in 12 months AND ≥5% of vehicle inspections are HM-placardable, OR holds an HM Safety Permit — [SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf)

**Time and severity weights:**
- Time weight 3 = last 6 months; 2 = 6-12 months; 1 = 12-24 months; events older than 24 months are dropped. Same 3/2/1 for crashes in the Crash Indicator — [SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf)
- Severity weight 1 (less severe) to 10 (most severe) per violation; sum of severity weights per inspection per BASIC capped at 30 before multiplying by time weight; out-of-service violations get an additional OOS weight of 2 (not used for Unsafe Driving or Controlled Substances); "convicted of a different charge" sets severity to 1 — [SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf)
- Normalization: driver inspections normalize HOS, Controlled Substances, Driver Fitness; vehicle inspections normalize Vehicle Maintenance and HM; Unsafe Driving and Crash Indicator are normalized by carrier size (power units + VMT) and segmented into "Combination" (≥70% tractors/motorcoaches) vs "Straight" — [SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf)
- Data sufficiency example (HOS): carriers with fewer than 3 relevant driver inspections, or no inspection with a BASIC violation, get no percentile; safety event groups 3-10, 11-20, 21-100, 101-500, 501+ inspections; carriers with no violation in the last 12 months and none on the latest inspection are removed — [SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf)
- Crashes found "not preventable" under FMCSA's Crash Preventability Determination Program are shown as "Reviewed — Not Preventable" and excluded from the Crash Indicator — [SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf)
- Violations count even if the officer gave only a verbal warning; carriers challenge data through DataQs — [FMCSA CSA "Measure"](https://csa.fmcsa.dot.gov/About/Measure)

**Public vs hidden:**
- Crash Indicator and HM Compliance BASICs are not public (only the carrier logged in, and enforcement) — [FMCSA CSA "Measure"](https://csa.fmcsa.dot.gov/About/Measure)
- Since the FAST Act, property-carrier percentiles/alerts are hidden from the public SMS site; inspection, crash and investigation data and measures for the public BASICs remain visible; passenger carrier info stays public — [LucidELD summary, Dec 2026](https://lucideld.com/news/fmcsa-csa-changes-2026) (secondary)
- Monthly snapshot on roughly the third/last Friday, released ~10 days later (e.g., snapshot 18 Dec 2026 → release week of 4 Jan 2027) — [LucidELD citing CSA FAQ](https://lucideld.com/news/fmcsa-csa-changes-2026); [CSA FAQ](https://csa.fmcsa.dot.gov/HelpCenter/GetFAQById/30897)

**The SMS overhaul ("Prioritization" / revised SMS):**
- Proposed 15 Feb 2023 ([88 FR 9954](https://www.federalregister.gov/documents/2023/02/15/2023-02947/revised-carrier-safety-measurement-system)); approved with edits 20 Nov 2024 ([89 FR 91874](https://www.federalregister.gov/documents/2024/11/20/2024-27087/enhanced-carrier-safety-measurement-system-sms)) — 176 comments answered — [LucidELD](https://lucideld.com/news/fmcsa-csa-changes-2026)
- **Not live as of 1 Dec 2026, no launch date published**; FMCSA said a separate Federal Register notice will announce launch; CSA "Prioritization Preview" still says "Coming Soon" (Phase 2 "Revise Prioritization" current; Phase 3 "Launch Updated CSA") — [LucidELD](https://lucideld.com/news/fmcsa-csa-changes-2026); [CSA Prioritization Preview](https://csa.fmcsa.dot.gov/prioritizationpreview/)
- FMCSA reportedly told GAO (June 2026) it targets deployment by **30 Sep 2027** — [LucidELD citing GAO](https://lucideld.com/news/fmcsa-csa-changes-2026) (note: the GAO product number cited there, GAO-14-114, is a 2014 report; the 2026 date is likely a recommendation-status update — not verified)
- Transport Topics reportedly quoted FMCSA's Chief Safety Officer (28 Oct 2026) saying SMS proposals will go out for industry comment again — [LucidELD](https://lucideld.com/news/fmcsa-csa-changes-2026) (no primary link)
- What the approved design changes: BASICs renamed "compliance categories" (FMCSA dropped "safety categories" after comments) — [Trucksafe](https://trucksafe.com/post/fmcsa-pushing-forward-with-safety-measurement-system-sms-changes-in-light-of-public-comments); Controlled Substances/Alcohol folded into Unsafe Driving; Vehicle Maintenance split into "Vehicle Maintenance" and "Vehicle Maintenance: Driver Observed"; severity weights simplified to 1 or 2 (2 for OOS / driver-disqualifying); 959 violations grouped into 116 groups, each group counted once per inspection; "proportionate percentiles" replace safety event groups; percentile only if ≥1 violation in that category in the past 12 months (HOS, both VM, HM, Driver Fitness); utilization factor cap rises 200,000 → 250,000 miles/truck; Driver Fitness and HM thresholds 80% → 90%; FMCSA estimates 3% more carriers prioritized with a 10% higher crash rate than today's prioritized group — [LucidELD](https://lucideld.com/news/fmcsa-csa-changes-2026); [89 FR 91874](https://www.federalregister.gov/documents/2024/11/20/2024-27087/enhanced-carrier-safety-measurement-system-sms)
- Methodology housekeeping inside the current system: v3.19→3.20 implemented July 2025; v3.21 added 19 violations and updated 11 descriptions effective the 15 May 2026 snapshot — [LucidELD](https://lucideld.com/news/fmcsa-csa-changes-2026); [SMS Methodology](https://csa.fmcsa.dot.gov/Documents/SMSMethodology.pdf)

**Safety ratings:** Satisfactory / Conditional / Unsatisfactory come from compliance reviews under 49 CFR Part 385, not from BASIC percentiles — [LucidELD](https://lucideld.com/news/fmcsa-csa-changes-2026); [49 CFR 385](https://www.ecfr.gov/current/title-49/part-385)

**Out-of-service rates (benchmarks):**
- CVSA International Roadcheck 2025: vehicle OOS 18.1%, driver OOS 5.9% (6.1% of 54,953 Level I/II/III inspections); brakes = 24.4% of vehicle OOS violations — [CVSA 2025 Roadcheck results](https://cvsa.org/news/2025-roadcheck-results/)
- CVSA Brake Safety Week (Aug 2025): 15.1% OOS — [FreightWaves](https://www.freightwaves.com/?p=567122)
- FMCSA's own national OOS report defines the rates (driver OOS = % of Level I/II/III/VI inspections with ≥1 driver OOS violation; vehicle OOS = % of Level I/II/V/VI inspections with ≥1 vehicle OOS violation) but the downloadable doc is a help file without the figures — [FMCSA A&I OOS Rates](https://ai.fmcsa.dot.gov/downloadfile.axd/Enforcement_Programs_Roadside_Inspection_OOS_Rates.pdf)

**Broker use of SMS data (2026):**
- C.H. Robinson (late May 2026) began moving carriers to "non-certified" when they "exceed intervention thresholds for C.H. Robinson's scoring model based on data from the FMCSA"; they lose booking on Navisphere Carrier and via their rep immediately; in-transit loads still deliver and get paid. Which BASICs/thresholds it uses is not published — [FreightWaves via Yahoo Finance, 30 May 2026](https://finance.yahoo.com/economy/policy/articles/c-h-robinson-removing-carriers-122950741.html)
- Context: *Montgomery v. Caribe Transport II* (US Supreme Court, 14 May 2026, 9-0, Barrett J.) held state negligent-selection claims against brokers are NOT preempted by the FAAAA; the case alleged CHR picked a carrier with a Conditional rating. Link to CHR's change is the reporter's inference, not company-confirmed — [same article](https://finance.yahoo.com/economy/policy/articles/c-h-robinson-removing-carriers-122950741.html)

### Inferences
- A platform health score that shows a carrier its own CSA picture should use the live v3.21 rules (7 BASICs, 3/2/1, 65/80/80 for general freight) and be built so the category mapping can switch to the "compliance categories" (6 + VM Driver Observed) when FMCSA publishes the launch notice — likely 2027.
- After *Montgomery*, brokers have legal reason to gate on Conditional/Unsatisfactory ratings and BASIC alerts; a carrier-facing health page warning "this will get you blocked at brokers" is aligned with real market behaviour.
- Because property-carrier percentiles are not public, a third-party platform cannot read a carrier's percentiles from the public site; it can read inspections, OOS counts, crashes and ratings (public) and compute its own OOS rates vs the national benchmark.

### Gaps
- Official FMCSA national average OOS rates (the commonly quoted ~21-22% vehicle / ~5-6% driver) were NOT confirmed from an FMCSA page this session; the only primary 2025 figure found is the CVSA Roadcheck snapshot (18.1% / 5.9%), which is a 72-hour blitz, not an annual average.
- New Entrant program details (18-month monitoring, safety audit within the first 12 months, automatic-failure violations) — the FMCSA page returned 403; regulation is 49 CFR 385 Subpart D ([eCFR Part 385](https://www.ecfr.gov/current/title-49/part-385)) but the text was not fetched to confirm the numbers.
- Exact data-sufficiency minimums for every BASIC (only HOS was read).

## 2. Broker carrier scorecards (Uber Freight, J.B. Hunt 360, C.H. Robinson, others)

### Takeaway
The big digital brokers converge on the same 3-4 metrics: **on-time pickup/delivery, automated tracking, cancellations/fall-offs after acceptance, and app/automation usage**, measured over the **last ~10-20 loads**, with ~**95%** as the "top" bar and the **weakest metric** often deciding overall status. Rewards are faster pay and priority access; penalties are warnings → suspension → deactivation.

### Cited Findings
**Uber Freight — Carrier Performance Program (official help center, current):** — [Uber Freight Help: Carrier Performance Program](https://help.uber.com/freight/carrier/article/carrier-performance-program?nodeId=609e5cff-5b9b-455a-8050-1caed66c16b7)

| Metric | Top Carrier | In good standing | At risk |
|---|---|---|---|
| On-time pickup and delivery | ≥95% | ≥85% | <85% |
| Tracking updates from an automated source | ≥85% | ≥50% | <50% |
| Cancellation rate | ≤5% | ≤10% | >10% |

- Overall status = the LOWER of the reliability and tracking scores; no minimum volume; only loads booked directly with Uber Freight brokerage count.
- Reliability window = last 20 loads booked/hauled (on-time pickup and on-time delivery computed separately) — [Uber Help search summary](https://help.uber.com/en/freight/carrier/article/performance-du-transporteur%C2%A0%E2%80%93%C2%A0fiabilit%C3%A9?nodeId=00c8754a-3362-49e2-8347-9ca07c3fed59)
- Escalation: at-risk carrier gets 20 loads (reliability) / 5 loads (tracking) to improve; past performance reset; up to 2 warnings; failing within the next 20 loads → **7-day suspension** (cannot book); one more 20-load chance; fail again → **permanent deactivation**; improving at any point clears at-risk. Tracking suspension is lifted by passing a short tracking quiz; reliability suspension = wait one week.
- Top Carrier reward = **2-day pay** after valid POD upload (ACH direct deposit only, not factoring); qualification checked quarterly with ≥15 loads/quarter; snapshots 29 Dec, 30 Mar, 29 Jun, 29 Sep.
- Late cancellation: no penalty if cancelled ≥24 hours before pickup or within 15 minutes of booking; waived when caused by a delay on a previous Uber Freight load — [Uber Help: Cancellation Policy](https://help.uber.com/freight/carrier/article/carrier-performance---cancellation-policy?nodeId=280175c7-aa18-4091-8b90-ebd8b9e3e646)
- Bundled loads: cancelling a bundle for reasons outside carrier control (customer cancel, facility delay) has no scorecard penalty — [Uber Freight blog](https://uberfreight.com/blog/uber-freight-new-bundled-loads)
- Showing the scorecard in near real time in the app moved behaviour: about −0.4% late cancellations, +0.6% on-time pickup, +1.0% on-time drop-off, +1.0% auto-tracking (company-reported, 2022, older) — [Uber Engineering blog](https://www.uber.com/en-MX/blog/uber-freight-carrier-metrics-with-near-real-time-analytics/)

**J.B. Hunt Carrier 360:**
- "My Performance" (Admin users): last 20 loads in the last 12 months (empty moves excluded; loads >12 months excluded); 3 categories: Carrier 360 Usage (assign drivers, update status/location, upload BOLs in-app), Load Fall Off (cancellations after tender accepted), On Time Service (pickup and delivery, every stop); "View Loads" shows how each load affected the score (post dated 5 Jun 2020, older) — [J.B. Hunt blog](https://www.jbhunt.com/blog/j-b-hunt-360/carrier/boost-your-service-with-my-performance-in-carrier-360)
- Elite status (scorecard PDF): load completion ≥95% (accepted tender carried through to delivery), on-time ≥95%, App Usage & Automation (tracking now folded into it; check calls done in-app), and ≥1 J.B. Hunt load per month — [J.B. Hunt Carrier 360 Scorecard PDF](https://www.jbhunt.com/content/dam/jbhunt/technology/carrier-360/carrier-360-dray-help-center/pdfs/Carrier%20360%20-%20AUS%20Scorecard%20LEARN.pdf) (date not shown; the file path suggests the drayage help center)

**C.H. Robinson (Navisphere Carrier):**
- Scoring based on the last 10 "booking events" (a hauled or bounced load); tracking compliance = tracking ID submitted ≥2 hours before the pickup window closes (or within 30 minutes if booked inside that window); automated tracking counts toward the automation score in the Carrier Advantage Program; an in-app performance scorecard was announced as "expected early 2026" — [C.H. Robinson Carrier FAQ](https://www.chrobinson.com/en-us/carriers/faq/)
- Safety gate: non-certified status when FMCSA BASIC data exceed CHR's internal model (May 2026) — [FreightWaves/Yahoo](https://finance.yahoo.com/economy/policy/articles/c-h-robinson-removing-carriers-122950741.html)

**Authority age / onboarding:** brokers set their own insurance, authority-age, safety, equipment and fraud rules on top of FMCSA authority; some accept new authorities, others require 30, 90 or 180+ days; carrier packet typically = authority letter, W-9, COI, signed agreement, banking/contact details — [The Carrier Standard](https://thecarrierstandard.com/guides/carrier-packets-what-brokers-need-before-they-approve-a-new-authority/) (vendor blog, moderate reliability)

### Inferences
- A compatible platform score should use the same four pillars (on-time, tracking, fall-off/late cancel, app/document usage), a rolling last-20-loads window (Uber, J.B. Hunt) and a "weakest metric decides" rule (Uber, Amazon) so carriers recognise the logic from the brokers they already work with.
- Uber's ladder (warning → 20-load cure period → 7-day suspension → one more chance → deactivation) is the clearest published template for "consequence without surprise".
- Rewards that cost the platform little but matter to carriers: faster pay, early/priority booking.

### Gaps
- No public metric pages found for TQL, Echo, Arrive, Coyote, RXO, Schneider FreightPower or Convoy/Flexport in the searches run; not covered.
- C.H. Robinson's numeric targets and whether its scorecard launched in 2026 were not confirmed.
- J.B. Hunt Elite benefits (e.g., pay terms) not confirmed.

## 3. Standard industry definitions (on-time, grace, tracking, TONU, POD)

### Takeaway
There is **no single legal standard**; each broker/shipper defines on-time, grace and tracking in its own terms. Common practice: lateness measured from the end of the appointment window, with a **15-minute grace** as a common default; ≥95% on-time as a "good" target; late cancellation measured against a cutoff before pickup (Uber: 24 h).

### Cited Findings
- Lateness measured from the end of the appointment window; grace decides on-time; default grace 15 minutes (10 min late under 15-min grace = on time) — [TrackFlo help](https://help.trackflo.tech/success-recipes/score-carriers-and-customers-on-on-time-performance-ns5fd) (vendor)
- Scorecards should write down: window vs to-the-minute, whether a 15-minute grace applies, who owns weather delays, whether a reworked appointment counts — [SupplyChainBrain](https://www.supplychainbrain.com/blogs/1-think-tank/post/44057-building-a-carrier-scorecard-that-actually-changes-behavior)
- Rule-of-thumb bands: 96-99% good, <94% critical for on-time pickup; another source ≥95% target — [Emerge](https://www.emergemarket.com/post/what-is-a-carrier-scorecard); [MDX Line](https://www.mdxline.com/blog/freight-carrier-reliability-how-to-measure-on-time-performance-before-it-costs-y) (rules of thumb)
- Fall-off / load completion: J.B. Hunt defines Load Fall Off as cancellations after tender acceptance — [J.B. Hunt](https://www.jbhunt.com/blog/j-b-hunt-360/carrier/boost-your-service-with-my-performance-in-carrier-360); Uber late cancel = <24 h before pickup and >15 min after booking — [Uber](https://help.uber.com/freight/carrier/article/carrier-performance---cancellation-policy?nodeId=280175c7-aa18-4091-8b90-ebd8b9e3e646)
- Tracking compliance: CHR = tracking ID ≥2 h before pickup window closes — [CHR FAQ](https://www.chrobinson.com/en-us/carriers/faq/); Uber = share of updates from an automated source — [Uber](https://help.uber.com/freight/carrier/article/carrier-performance-program?nodeId=609e5cff-5b9b-455a-8050-1caed66c16b7); Amazon = Relay app running with location for the whole trip — [Amazon Relay](https://relay.amazon.com/blog/amazon-relay-performance-score)
- TONU = "truck ordered, not used"; a signed POD defeats a TONU invoice on a delivered load — [LaneProof](https://www.laneproof.com/blog/billing-disputes-freight-documents-that-win)
- POD speed is tied to pay: Uber 2-day pay starts at valid POD upload — [Uber](https://help.uber.com/freight/carrier/article/carrier-performance-program?nodeId=609e5cff-5b9b-455a-8050-1caed66c16b7)

### Inferences
- The platform must publish its own definitions block (window, grace, cutoff, exclusions) on the health page, because definitions differ across the industry and carriers will dispute anything undefined.

### Gaps
- No source found for a standard tracking ping interval (e.g., every 15/30 min) or a standard "POD within 24-48 h" rule, nor a standard check-call cadence; detention and claims-ratio standards not researched.

## 4. Shipper-side scorecards — Amazon Relay (and Amazon DSP, which is different)

### Takeaway
Amazon Relay's performance score (0-100%, shown as grade F to A+) covers the **last 6 weeks of hauls**, refreshes **weekly** with a **daily prediction**, has **4 metrics** (On-time, Acceptance, App usage, Disruption-free) and the overall score **equals the lowest metric**. **Contracts require B or above**; top performers get early booking and priority matching. Exact grade cutoffs and weights are NOT published publicly. "Fantastic/Great/Fair/Poor" is the **DSP** (last-mile delivery) scorecard, not Relay.

### Cited Findings
- Metrics: On-time (arrival by planned time at origin and destination, from site check-in timestamps); Acceptance (rejecting booked loads incl. letting them expire — rejecting closer to pickup is penalised more; Amazon-cancelled loads don't count); App usage (Relay app running with location available for the whole trip); Disruption-free (in-transit interruptions — stationary trailers and loads with no assigned driver) — [Amazon Relay blog, 17 Jun 2024](https://relay.amazon.com/blog/amazon-relay-performance-score)
- Window = last 6 weeks of hauls; score 0-100% mapped to F…A+; "only as good as their lowest performance metric"; contracts reserved for B or above; spot eligibility also uses the grade; top performers get early booking access and priority load matching in Post A Truck; carriers can notify Relay of events that affected on-time and dispute; dashboard by domicile and by load — [Amazon Relay blog](https://relay.amazon.com/blog/amazon-relay-performance-score)
- Score refreshes weekly with a daily prediction of the upcoming score; it decides how much and how often a carrier can book — [Amazon Relay: high-volume events](https://relay.amazon.com/blog/amazon-relay-news-events/best-practices-for-amazons-high-volume-events)
- Conflicting third-party claim: a 30-day rolling window and 96%+ on-time target — [otrucking](https://otrucking.com/resources/guides/amazon-relay-performance-score/) — contradicted by Amazon's own "six weeks" statement above.
- Amazon DSP scorecard (last-mile, different program) uses tiers from "Fantastic Plus" down to "At Risk"; the Fantastic threshold reportedly moved from 61 to 70 in Q2 2025 — [automateboring.ai](https://www.automateboring.ai/amazon-dsp-scorecard-explained) (secondary, unverified)

### Inferences
- The "lowest metric = your score" rule + a daily predicted score + per-load drill-down is the closest freight analogue to Amazon Seller Central's Account Health: it tells the carrier exactly which one thing to fix and shows it before the weekly lock.
- A letter-grade face (A+…F) on a 0-100 base, with a clear "you need B for X" gate, is a pattern carriers already know from Relay.

### Gaps
- Relay grade cutoffs (which % = A+, A, B, C…) and any metric weights are not public (Amazon links to a separate, carrier-only article); third-party claims (e.g., "B = 90%") are unverified.
- Walmart carrier scorecard not researched.
