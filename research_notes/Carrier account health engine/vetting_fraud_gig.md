# Carrier vetting/monitoring, freight fraud red flags, and gig-platform health/deactivation systems (US, 2024-2026)

Research date: 15 Dec 2026. Search budget was roughly 15 tool calls. Most vendor detail (Highway, Carrier Assure, MyCarrierPackets) comes from vendor marketing or third-party integration guides, because the scoring rules sit behind logins. Gig-platform thresholds come from primary help pages where possible (DoorDash, Uber, Lyft help centres), and secondary sources are marked as such.

## Q1. Carrier vetting/monitoring platforms: which signals they score and what triggers an alert

### Takeaway
The vetting vendors have moved from one-time onboarding checks to continuous monitoring of identity and record changes. FMCSA contact changes, ownership and authorized-representative changes, insurance expiry or cancellation, authority status, flagged factoring companies and flagged addresses, and double-brokering indicators each raise an alert as they happen. Carrier Assure reduces carrier risk to a single A-F letter grade. None of the vendors publish numeric alert thresholds; their alerts are event-based ("this changed") rather than score-crossing.

### Cited Findings
- **Highway: what it monitors.** Highway continuously monitors ownership, authorized representatives and business information. Its fraud indicators include potential double brokering, identity mismatches and connections to suspicious carriers. Alerts fire when identity changes or expiring insurance surface. — [Highway: Connect product](https://highway.com/products/connect); [Highway 2024 fraud trends](https://highway.com/posts/2024-freight-fraud-trends)
- **Highway: named alert categories.** Its Terms of Service name the "Highway Identity Alerts", which include but are not limited to **Flagged Factor** and **Flagged Address** (a factoring company or address linked to many double-brokering reports). — [Highway Terms of Service](https://highway.com/terms-of-service) (seen in a search snippet; the page itself was not fetched)
- **Highway 2024 figures (vendor-reported):**
  - 914,719 fraudulent inbound emails blocked
  - 11,992 identity alerts reported (identity theft, double brokering, theft, unauthorized access)
  - 9,829 carrier users from 75 countries stopped from accessing Highway
  - **109,672 FMCSA contact changes detected and monitored**
  - Fraud scenarios it describes: an MC number's FMCSA record altered overnight; an email changed to a near-perfect lookalike; identity hijacked through unauthorized record updates.
  - The page gives no alert thresholds and does not cover ELD, VIN, phone or address-change monitoring.
  - — [Highway: 2024 Freight Fraud Trends](https://highway.com/posts/2024-freight-fraud-trends)
- **Limits of identity vetting.** A commentary piece notes that, by Highway's own data, about half of fraud comes from carriers with clean records. Vetting narrows the risk; it does not remove it. — [Freight/Signal](https://freightsignal.ai/issues/the-vetting-reckoning-the-supreme-court-just-made-your-broker-liable-for-you) (secondary)
- **Real-time tracking signals.**
  - A tracking device registered to a different carrier entity than the booked one is a live double-brokering signal.
  - Location data that does not match the booked carrier's operating area is another.
  - Guides recommend re-checking before each load or setting change alerts.
  - — [Keelway: how to prevent double brokering](https://www.keelway.com/learn/prevent-double-brokering) (vendor blog)
- **Carrier Assure: grading.**
  - Uses letter grades ("F or D rating", "the non-use of F carriers"), a "report card style evaluation" and a "performance score". The homepage names its risk signals as "indicators of **double brokering, poor visibility, and instability**".
  - It splits carriers into "Discover the Unicorns" (rising stars) and "Avoid the Bottomfeeders".
  - The homepage does not define the categories or the formula.
  - — [Carrier Assure homepage](https://carrierassure.com/)
- **Carrier Assure: inputs (third-party).**
  - Grades A-F from FMCSA/SAFER data: inspections, violations, CSA scores, safety ratings, insurance history.
  - The vendor calls the score informative guidance, not a safety indicator or a performance guarantee.
  - Premium plan reported at about $149/month (unverified).
  - — [MarketScale](https://www.marketscale.com/industries/transportation/carrier-assure-fleet-reliability); [TheGeeksClub](https://www.thegeeksclub.com/platforms/carrier-assure/) (secondary)
- **MyCarrierPackets / MyCarrierPortal (Assure Advantage).**
  - Monitoring is per-carrier: the broker calls `RequestMonitoring`, then polls a `CarriersChanges` incremental change feed every 5-15 minutes.
  - A risk result of "UnacceptableFail", or the carrier sitting on a blocked list, makes the broker's TMS block the carrier.
  - Insurance and authority are watched after onboarding.
  - — [MyCarrierPackets Integration Guide](https://mycarrierpackets.com/IntegrationGuide); [third-party API skill summary](https://agent-skills.md/skills/linehaul-ai/linehaulai-claude-marketplace/mycarrierpackets-api) (secondary; check against official docs)
- **FMCSA CSA BASICs.** Seven categories: Unsafe Driving, Crash Indicator, Hours-of-Service Compliance, Vehicle Maintenance, Controlled Substances/Alcohol, Hazardous Materials Compliance, Driver Fitness. This is the federal layer that vendor grades are built on; it is not the same thing as a vendor grade. — [GPS Insight: CSA scores explained](https://www.gpsinsight.com/blog/csa-scores-explained-how-to-understand-and-improve-your-fmcsa-safety-rating/)
- **Typical onboarding red flags:**
  - New or newly reactivated authority
  - Contact details that do not match SAFER
  - Email domain that differs from the company name
  - Insurance certificate sent only by email (not by the agent)
  - Unusually low rates
  - Pressure to dispatch before checks are complete
  - — [HaulerHub](https://haulerhub.com/blog/freight-fraud-on-load-boards-common-scams-red-flags-and-prevention) (vendor blog)
- **Cross-carrier phone match.** In a TIA case study, a caller's phone number traced to a second, unrelated motor carrier, which was "highly indicative of a double-broker situation". — reported via the [search summary of freight-fraud sources](https://www.heftiq.com/blog/double-brokering-catch-carrier-identity-fraud-before-tender) (secondary; the original TIA document was not fetched)
- **Changed payment instructions.** Changed wire/ACH instructions are a payment-side red flag. — [TruckerPro 2026 playbook](https://www.truckerpro.ca/blog/dispatch/freight-fraud-double-brokering-prevention-2026) (secondary)
- **Corroborate before investigating.** A Trucker Tools FAQ recommends checking carrier details against the onboarding providers, and investigating further when several fraud indicators appear together. — [Trucker Tools Fraud Toolkit FAQ](https://www.truckertools.com/?p=24117)

### Inferences
- A carrier health engine should model **events** (record changed, insurance lapsed, contact changed, linked to a flagged factor/address), not only rolling scores. The vendors alert on the change itself, and so should LoadBoot.
- The most fraud-relevant signals, in order:
  1. FMCSA contact change (email, phone, address) since the last check
  2. Insurance cancellation, expiry or non-renewal
  3. Authority status change (revoked, inactive, reinstated)
  4. Mismatch between the identity the user holds on the platform and FMCSA data (email domain, phone)
  5. Factoring company or remit-to address shared with flagged carriers
  6. Bank/payment detail change
  7. Tracking device or ELD entity mismatch against the booked MC
  8. Phone, email or address shared across several MCs
  9. Age of the authority
- Vendor grades (Carrier Assure A-F) show that a **single letter grade** is the industry-familiar presentation for brokers. Gig platforms (below) instead show metric bars against a threshold. LoadBoot could use both: a grade for broker-facing trust, and metric-vs-threshold bars for the carrier's own "health" page.

### Gaps
- No numeric alert thresholds were found for Highway, RMIS, Carrier Assure, MyCarrierPackets, Truckstop or SaferWatch (for example "alert if more than N contact changes in X days"). The vendors appear to alert on any change.
- RMIS/Carrier411, Truckstop carrier monitoring, DAT CarrierWatch and SaferWatch were not covered: the searches returned no primary material within budget.
- Highway's ELD-based checks and VIN/equipment-match checks were not confirmed from a primary source.
- How Carrier Assure weights each input category is not public.

## Q2. Freight fraud: red flags, statistics for 2024-2026, and platform responses

### Takeaway
Cargo theft losses jumped about 60% in 2025 to roughly $725M (Verisk CargoNet), even though incident counts stayed flat. Theft is becoming strategic, deception-based theft that targets high-value loads: identity theft, double brokering and misdirecting loads tendered to legitimate carriers. Double brokering is the dominant fraud brokers report.

### Cited Findings
- **Verisk CargoNet 2025 figures (published 21 Jan 2026), US and Canada:**

  | Measure | 2024 | 2025 | Change |
  |---|---|---|---|
  | Estimated losses | about $453M (implied by the 60% rise; not quoted directly) | about **$725M** | **+60%** |
  | Supply-chain crime events | 3,607 | 3,594 | flat |
  | Confirmed thefts | 2,243 | 2,646 | +18% |
  | Average value per theft | $202,364 | $273,990 | +36% |
  | Food and beverage thefts | - | 708 | +47% |
  | Metals thefts | - | - | +77% (copper) |

  — [Supply Chain 24/7](https://www.supplychain247.com/article/cargonet-report-cargo-theft-losses-2025); [CCJ](https://www.ccjdigital.com/regulations/article/15815405/cargo-theft-activity-flat-losses-surged-in-2025-cargonet); [TruckingInfo](https://www.truckinginfo.com/news/cargo-theft-losses-jump-60-in-2025-as-criminals-target-higher-value-freight)
- **CargoNet's read on the trend.** Criminal groups are "becoming more selective and sophisticated, targeting extremely high value shipments". For 2026, it expects theft-by-deception groups to focus more on **misdirecting shipments tendered to legitimate carriers**. — [Fleet Equipment](https://www.fleetequipmentmag.com/cargo-theft-losses-2025-verisk-cargonet/); [TheTrucker](https://www.thetrucker.com/trucking-news/business/cargo-theft-losses-skyrocket-to-725m-in-2025)
- **Other statistics. All are secondary and unverified against the primary reports:**

  | Claim | Original source (not fetched) |
  |---|---|
  | 86% of brokers who experienced fraud identified double brokering | Truckstop 2025 Broker Insights Survey |
  | 22% of respondents lost more than $200,000 to fraud in the previous six months | TIA, April 2025 survey |
  | More than 8,000 broker-fraud complaints in 2025, about 4x the 2021 level | FMCSA |
  | 406 unauthorized FMCSA contact changes in Q1 2025 | Attributed to the FBI |

  — all from search snippets of vendor blogs, e.g. [Ultraship](https://ultraship.ai/blogs/double-brokering), [Foreigh deep dive](https://foreigh.com/blog/freight-fraud-deep-dive)
- **Highway 2024 corroboration.** Highway's 109,672 monitored FMCSA contact changes and 11,992 identity alerts in 2024 show that contact-record hijacking is a volume problem. — [Highway](https://highway.com/posts/2024-freight-fraud-trends)
- **Fraud schemes seen across sources:**
  - Double brokering
  - MC/DOT identity theft through hijacked FMCSA records or lookalike email domains
  - Chameleon carriers
  - Fictitious pickups / misdirection
  - Broker impersonation
  - Changed payment instructions
  - — [Highway](https://highway.com/posts/2024-freight-fraud-trends); [Drivetrucky: broker impersonation](https://drivetrucky.com/resources/broker-impersonation-fraud); [Prospect Licensing: Highway and chameleon carriers](https://prospectlicensing.com/2026/10/30/highway-chameleon-trucking-companies/)

### Inferences
- For a load platform, the **zero-tolerance, immediate-hold** class should cover:
  - Confirmed double brokering
  - Identity mismatch (FMCSA contact changed and the platform user cannot re-verify)
  - Authority revoked or inactive
  - Insurance cancelled
  - Payment/bank change without re-verification
  - Multiple accounts tied to the same phone, email or bank
- The practical action is **hold plus forced re-verification**, not silent deactivation. This mirrors how MyCarrierPackets "UnacceptableFail" blocks tendering until resolved.
- Because loss per theft is rising, the engine should weight signals by load value: stricter gating on high-value or high-theft commodities (food and beverage, metals, electronics).

### Gaps
- The full CargoNet annual report was not read: fictitious-pickup counts and the identity-theft share were not available in coverage.
- The TIA Fraud task force outputs (e.g. Watchdog reports) and FMCSA's 2025-26 registration anti-fraud steps (new registration system, identity verification) were not fetched within budget.
- The FMCSA complaint count, TIA survey percentage and FBI contact-change figure are unverified secondary citations.

## Q3. Gig platforms' quality and deactivation systems: thresholds, windows, warning ladders, appeals

### Takeaway
DoorDash publishes the clearest model. Every metric is a rolling window of the last 100 events with a published floor:

| Metric | Floor | Can it deactivate you? |
|---|---|---|
| Customer rating | 4.2 | Yes |
| Completion rate | 90% | Yes |
| Acceptance rate | No minimum | No, only perks |
| On-time rate | No numeric minimum | Only through repeated late "contract violations" |

Uber uses city-specific rating and cancellation floors, with a "report" warning system launched June 2025. All three platforms split zero-tolerance safety and fraud offences (immediate deactivation) from metric-based offences (warning, then deactivation), and all offer in-app appeals.

### Cited Findings
**DoorDash** (primary sources)
- **Metrics and windows** — [DoorDash: Dasher Ratings Explained](https://help.doordash.com/dashers/s/article/Dasher-Ratings-Explained?language=en_US)

  | Metric | Floor | Rolling window | What the page says happens |
  |---|---|---|---|
  | Customer rating | **4.2** | Last **100** customer ratings | Low ratings are removed in some situations (long restaurant waits, outages) |
  | Completion rate | **90%** | Last **100** accepted offers | "must maintain 90% ... to stay active"; the app warns below 90% "could result in account deactivation" |
  | Acceptance rate | **No minimum** | Last **100** offers | Affects Rewards status only; letting the timer run out counts as a decline |
  | On-time rate | No numeric floor | Last **100** completed offers | "Repeated contract violations for late deliveries may result in deactivation" |
  | Quality rate (pilot areas) | No numeric floor | Last **100** orders | Minor issue -1% per order, major issue -3% per order; repeated major issues may lead to deactivation |
  | Last 30-day orders and lifetime orders | No floor | 30 days / lifetime | Shown for information |

- **Older 80% completion floor.** Older guides (around 2024-2025) cite an 80% completion floor; DoorDash's current help page says 90%. — [Financial Panther](https://financialpanther.com/doordash-completion-rate/) (older and secondary) vs. the primary help page above
- **Deactivation policy** (Service Provider Platform Access Policy) — [DoorDash deactivation policy](https://help.doordash.com/legal/document?type=dx-deactivation-policy&region=US&locale=en-US)
  - **Zero tolerance: "immediate account deactivation"** for unsafe conduct, including violence or harassment, working under the influence, criminal activity, unauthorized use of personal information, tampering with orders, and failing identity or background screening.
  - Fraud or abuse "will be subject to account deactivation".
  - Contract violations "may result in" lost access or deactivation.
  - Dashers "may be notified" when a rating or completion rate nears its threshold. This is a courtesy, not a guarantee; Dashers are responsible for monitoring their own metrics.
  - Deactivated accounts receive appeal instructions.
  - No independent review is described, and the page carries no effective date.
- **Rewards pilot scoring (Dec 2024, reported).** Completion rate 35 points, on-time 30, acceptance 25, customer rating 10. This is a positive-tier model kept separate from deactivation. — reported in [ShiftTracker](https://shifttrackerapp.com/blog/doordash-dasher-rewards-driver-tiers-2026) (secondary; attributed to the DoorDash newsroom)

**Uber**
- **Account-status warnings (announced 30 Jun 2025)** — [Uber blog: Helping you stay informed about risks to your account status](https://www.uber.com/us/en/blog/new-reports-experience/); [Uber Help](https://help.uber.com/en/driving-and-delivering/article/helping-you-stay-informed-about-risks-to-your-account-status?nodeId=3ecd1f45-dd43-410c-a288-6d76cddbfb97)
  - Triggered when a report is filed for inappropriate behaviour, unsafe driving, incomplete orders or account sharing; more report types are planned.
  - The driver gets a homescreen notification, an email and an in-app message, and a **yellow banner stays for 7 days**.
  - The driver can tell their side with dashcam, audio, photos or screenshots. The response is attached to the report and included in any decision on account status.
  - "Receiving multiple reports over time can lead to deactivation." No count is published.
  - Serious safety incidents can mean **immediate restriction**.
  - Uber expanded its "Review Center" for disputing deactivations.
- **Appeals.** In the app: open the deactivation notice, tap Appeal, submit evidence. Specialised agents review it, with a decision expected in about **7 business days**. This is the only appeal channel. — [Uber Help: Deactivated account](https://help.uber.com/en/driving-and-delivering/article/deactivated-account?nodeId=2568a313-3ab3-45b9-9452-909a5221def7) (as summarised in search results)
- **Ratings and cancellations.**
  - An Uber help page (Japanese locale) recommends an average rating of **4.8 or higher** and a cancellation rate of **5% or less**. It says each city has a maximum cancellation rate and that exceeding it may lead to deactivation. — [Uber Help (JP locale) suspended account](https://help.uber.com/en/driving-and-delivering/article/%E3%82%A2%E3%82%AB%E3%82%A6%E3%83%B3%E3%83%88%E3%81%8C%E5%81%9C%E6%AD%A2%E3%81%95%E3%82%8C%E3%81%9F%E5%8F%AF%E8%83%BD%E6%80%A7%E3%81%8C%E3%81%82%E3%82%8B?nodeId=3e1350a3-e014-4b1a-8e19-4683d184aea9) (this may not be the US policy)
  - US secondary sources say the minimum rating varies by city, commonly about **4.6**, computed over the **last 500 rated trips**. — [Gridwise](https://gridwise.io/blog/uber-deactivation); [Ridewise](https://getridewise.com/blog/uber-lyft-driver-ratings-explained) (secondary; not confirmed on a US Uber page)
  - Uber sends in-app notices as a driver nears a threshold but does not always state the exact distance. — [Gridwise](https://gridwise.io/blog/uber-deactivation) (secondary)

**Lyft**
- **Appeals.** A permanently deactivated driver can appeal through the in-app process (one appeal open per deactivation) and submit new evidence for review by Lyft's Safety team; the account may be reactivated if the evidence changes the decision. — [Lyft Help: Deactivations](https://help.lyft.com/hc/en-us/all/articles/7366276697-Deactivations)
- **Independent review: unconfirmed.** No official Lyft "independent review panel" was found. A third-party claim of a three-employee internal panel is unverified. — [terms.law FAQ](https://terms.law/FAQ/gig-economy/deactivation-appeals-faq.html) (secondary)
- **External appeals by law:**
  - Seattle runs a Deactivation Appeals Panel under its TNC ordinance. — [Seattle Office of Labor Standards](https://www.seattle.gov/documents/departments/laborstandards/contact%20information%20for%20deactivation%20appeals%20panel%20filings.pdf)
  - In New York City, a 2026 law moves deactivation hearings to the city's OATH court, and the companies paused the Drivers Guild appeals program. — [Independent Drivers Guild](https://driversguild.org/deactivation/); [Lyft letter to the NYC Council, Sept 2025](https://pix11.com/wp-content/uploads/sites/25/2025/09/LYFT-LETTER.pdf)

**Instacart:** not researched; see Gaps.

### Inferences
**Patterns worth copying**
1. **Fixed rolling windows of recent events.** DoorDash uses 100 events; Uber's rating window is reportedly 500 trips. The oldest event drops off as each new one arrives, so a carrier can recover by performing well.
2. **Published floors on a few metrics only.** DoorDash: completion 90%, rating 4.2.
3. **Some metrics never punish.** DoorDash's acceptance rate only affects perks.
4. **Removal of events the worker could not control.** DoorDash drops low ratings caused by restaurant waits or outages.
5. **Report, then respond, then decide.** Uber's 7-day banner gives the worker a chance to answer before account status changes.
6. **Two-tier severity.** Safety, fraud and identity offences mean immediate restriction. Metric and contract violations follow a progressive ladder.
7. **In-app appeal with an SLA.** Uber targets about 7 business days.

**Mapping to a carrier health engine** (Amazon-style)
- **Hard gates** (zero tolerance, immediate hold): authority, insurance, identity and fraud.
- **Rolling performance metrics** with published floors, for example the last N loads:
  - Load-completion / tender-fall-off rate
  - On-time pickup and delivery
  - POD/document timeliness
  - Shipper or broker rating
- **Report system**: a report against a carrier gives a 7-day response window, with the carrier's evidence attached to the decision.
- **"Not counted" exclusions** for causes outside the carrier's control: shipper delays, weather, platform outages.

### Gaps
- Instacart shopper thresholds were not researched within budget.
- No US Uber page giving the exact rating floor or window was found; 4.6 and 500 trips are from secondary sources.
- The DoorDash policy page carries no effective date, so when the floor moved from 80% to 90% is unconfirmed.
- Lyft's metric thresholds (rating floor, cancellation) were not found.

## Q4. Lessons: "you are at risk" before acting, education, zero-tolerance vs progressive

### Takeaway
The mature pattern has five parts:
1. Show the metric against its floor at all times.
2. Warn when it nears the floor.
3. On a report, notify through several channels, with a fixed window to respond and attach evidence.
4. Deactivate immediately only for safety, fraud or identity offences.
5. Always give an in-app appeal.

The platforms put responsibility on the worker to watch their own dashboard. Notice is a courtesy, not a promise.

### Cited Findings
- **DoorDash.** The app warns when completion falls below 90%. The policy says Dashers "may be notified" as metrics near the threshold but must monitor them themselves. — [DoorDash Ratings Explained](https://help.doordash.com/dashers/s/article/Dasher-Ratings-Explained?language=en_US); [DoorDash deactivation policy](https://help.doordash.com/legal/document?type=dx-deactivation-policy&region=US&locale=en-US)
- **Uber.**
  - Reports reach the driver on three channels (homescreen banner for 7 days, email, in-app message). Uber frames this as giving "the chance to share your side of the story before your account status is impacted".
  - It publishes tips for responding (facts, media, respond quickly) and suggests in-app recording as a preventive habit.
  - — [Uber blog, 30 Jun 2025](https://www.uber.com/us/en/blog/new-reports-experience/)
- **Zero tolerance vs progressive.**
  - DoorDash: unsafe conduct means "immediate account deactivation"; contract violations "may result in" deactivation.
  - Uber: serious safety incidents may restrict access immediately; other reports accumulate.
  - — [DoorDash policy](https://help.doordash.com/legal/document?type=dx-deactivation-policy&region=US&locale=en-US); [Uber blog](https://www.uber.com/us/en/blog/new-reports-experience/)
- **Positive incentives sit alongside the penalty floors.** DoorDash's Rewards tiers weight completion 35, on-time 30, acceptance 25 and rating 10 (reported). — [ShiftTracker](https://shifttrackerapp.com/blog/doordash-dasher-rewards-driver-tiers-2026) (secondary)
- **Freight vendors use broker-facing "avoid" tiers rather than carrier education.** Carrier Assure's "Unicorns" vs "Bottomfeeders". — [Carrier Assure](https://carrierassure.com/)

### Inferences
- To make carriers "afraid to violate" while still treating them fairly, a carrier health page should combine:
  - A visible status (Healthy / At risk / Restricted)
  - Each metric shown against its floor, with the rolling window stated
  - An "at risk" warning band above the floor (for example within 5 points)
  - A list of open reports with a response deadline and an evidence upload
  - A short education item linked from each violation type
  - A two-class violation list: zero-tolerance violations cause an immediate hold; progressive violations follow warning, then restriction, then deactivation
  - An appeal button with a stated review SLA
- Positive tiers (DoorDash Rewards) give the "carrot". Search priority or a badge for top-grade carriers would mirror Carrier Assure's grade, with "Unicorn"-style recognition.

### Gaps
- Gig platforms do not publish their education modules. Uber's tips article was the only education content found.
- No platform publishes a precise count-based warning ladder (for example 3 warnings, then suspension) for metric violations.
