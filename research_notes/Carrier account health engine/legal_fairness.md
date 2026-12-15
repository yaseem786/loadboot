# US legal and fairness constraints on a carrier "account health" engine (scoring, penalizing, restricting, deactivating independent trucking carriers)

Research notes, 15 Dec 2026. Not legal advice. Several primary-source pages (seattle.gov, leginfo, ecfr.gov, overdriveonline.com) returned 403/redirects to the fetch tool, so some points rest on search snippets of those pages or on law-firm summaries; this is flagged where it matters. Statute citations marked "(statute text, not fetched this session)" are well-known provisions cited from general knowledge and should be verified before relying on them.

Context assumed: LoadBoot's carriers are mostly small motor carriers / owner-operators with their own operating authority who book loads through the platform (B2B relationship), not drivers leased to LoadBoot.

---

## 1. Platform-worker deactivation laws: what they require, and do they cover trucking/freight?

### Takeaway
The 2024-2026 deactivation laws (Seattle, Minnesota, NYC, California Prop 22) are written for rideshare and local app-based delivery; none that I found expressly names freight brokerage or long-haul trucking, so LoadBoot is very likely outside their scope today. But they converge on the same pattern — written policy, reasons tied to legitimate operations, advance notice (Seattle: 14 days), the records relied on, a challenge with human review and a deadline, and records retention — which is the de facto US "fair deactivation" standard and the safest design template.

### Cited Findings
**Seattle — App-Based Worker Deactivation Rights Ordinance (SMC 8.40, Ord. 126878) — IN FORCE**
- Effective 1 Jan 2025; OLS administrative rules (SHRR Chapter 260) effective 24 Jun 2025 — [Seattle OLS ordinance page](https://www.seattle.gov/laborstandards/ordinances/app-based-worker-deactivation-rights-ordinance) (via search snippet; page 403 to fetcher)
- Companies generally must give notice 14 days before deactivation and again on the effective date; immediate deactivation allowed for "egregious misconduct" or where required by law — [Seattle OLS](https://www.seattle.gov/laborstandards/ordinances/app-based-worker-deactivation-rights-ordinance)
- Worker may challenge for 90 days after notice; company must review and respond within 14 days of receiving the challenge — [Seattle OLS](https://www.seattle.gov/laborstandards/ordinances/app-based-worker-deactivation-rights-ordinance)
- Applies to network companies with 250+ app-based workers worldwide — [Seyfarth legal update](https://seyfarth.com/news-insights/additional-protections-for-seattle-app-based-workers-take-effect-on-january-1-2025.html) (via search snippet)
- "Deactivation" = permanent or temporary blocking of a worker's ability to perform services; OLS rules define it to include cutting access to categories of offers the worker could otherwise take; rules say "deactivation" does not include a temporary suspension consistent with SMC 8.40 — [Seattle OLS](https://seattle.gov/laborstandards/ordinances/app-based-worker-ordinances/app-based-worker-deactivation-rights-ordinance); [SHRR 260 final rules](https://seattle.gov/documents/Departments/LaborStandards/SHRR_260_Final_Rules_3.26.25_ADA.pdf) (via search snippets)
- Seattle's app-based worker ordinances do not cover TNC (rideshare) drivers (those have a separate TNC deactivation ordinance) — [Seattle OLS poster/notice of rights](https://www.seattle.gov/documents/departments/laborstandards/english_abwdr_nor_mobile_ada.pdf); [TNC Driver Deactivation Rights Ordinance](https://www.seattle.gov/laborstandards/ordinances/tnc-legislation/driver-deactivation-rights-ordinance)
- City describes the target as large delivery app companies — [Seattle govdelivery bulletin](https://content.govdelivery.com/accounts/WASEATTLE/bulletins/40d161e)
- OLS has limited authority to enforce some rights before 1 Jun 2027 — [Seattle OLS](https://www.seattle.gov/laborstandards/ordinances/app-based-worker-deactivation-rights-ordinance)
- Uber/Instacart challenge failed: preliminary injunction denied before 1 Jan 2025 and the Ninth Circuit upheld the denial (ordinance regulates conduct, not protected speech) — [GeekWire](https://www.geekwire.com/2025/judge-denies-ubers-motion-to-block-new-seattle-law-regulating-the-driver-deactivation-process/); [Seattle bulletin](https://content.govdelivery.com/accounts/WASEATTLE/bulletins/40d15fb)
- "Network company" (city licensing page) = uses an online-enabled platform such as an application dispatch system to connect customers with app-based workers — [Seattle Network Companies](https://www.seattle.gov/business-regulations/network-companies)

**Minnesota — Minn. Stat. ch. 181C (TNC drivers) — IN FORCE**
- Deactivation provisions (181C.04) began 1 Dec 2024 — [MN DLI TNC page](https://dli.mn.gov/tnc)
- TNC must maintain a written, plain-language deactivation policy, provided in English, Amharic, Arabic, Hmong, Oromo, Somali and Spanish — [Minn. Stat. 181C.04](https://www.revisor.mn.gov/statutes/cite/181C.04/pdf) (search snippet)
- "Deactivation" excludes loss of access because the driver failed licensing, insurance or regulatory requirements — [Minn. Stat. 181C](https://www.revisor.mn.gov/statutes/cite/181C/full) (search snippet)
- Earlier bill summary: cannot deactivate for failing to accept a ride, working too few hours, or asserting rights under the law (verify against enacted text) — [MN House research HF4746 summary](https://www.house.mn.gov/hrd/bs/93/HF4746.pdf) (search snippet)
- Scope is transportation network companies (rideshare) only — [MN DLI TNC page](https://dli.mn.gov/tnc)

**New York City — Local Law 34 of 2026 (Int. 1332-A), wrongful deactivation of app-based contracted delivery workers — ENACTED, NOT YET IN FORCE**
- Became law without the Mayor's signature; Council passed it Dec 2025 — [Digital Policy Alert](https://digitalpolicyalert.org/event/45278-bill-on-the-wrongful-deactivation-of-app-based-contracted-delivery-workers-int-no-1332-a-became-local-law-no-34-of-2026-without-the-mayor-of-new-york-citys-signature); [Streetsblog](https://nyc.streetsblog.org/2025/12/18/at-last-council-to-pass-delivery-worker-deactivation-protections)
- Reported effective 17 Jan 2027 — [Digital Policy Alert](https://digitalpolicyalert.org/change/22310-new-york-city-local-law-in-relation-to-the-wrongful-deactivation-of-app-based-contracted-delivery-workers-local-law-no-34-of-2026) (sources not fully consistent on dates)
- Standard: deactivation only for just cause, legitimate economic reasons, or when required by law; progressive discipline before a just-cause deactivation except egregious misconduct; "deactivation" includes restrictions on platform access, not just termination — [Digital Policy Alert](https://digitalpolicyalert.org/change/22310-new-york-city-local-law-in-relation-to-the-wrongful-deactivation-of-app-based-contracted-delivery-workers-local-law-no-34-of-2026); [amNY](https://www.amny.com/news/city-council-unfair-deactivations-rideshare-delivery-workers)
- Scope: delivery services that use a website/app to arrange delivery of goods in NYC (incl. grocery) — [Digital Policy Alert](https://digitalpolicyalert.org/change/22310-new-york-city-local-law-in-relation-to-the-wrongful-deactivation-of-app-based-contracted-delivery-workers-local-law-no-34-of-2026)

**California — Prop 22 (Bus. & Prof. Code 7448 et seq.) — IN FORCE; AB5 — IN FORCE incl. for trucking**
- Prop 22: app-based rideshare/delivery drivers are independent contractors unless the company sets hours, requires acceptance of specific ride or delivery requests, or restricts working for other companies / other lawful occupations — [CA AG title & summary](https://vigarchive.sos.ca.gov/2020/general/propositions/22/title-summary.htm); [B&P 7451](https://california.public.law/codes/ca_bus_and_prof_code_section_7451)
- California Supreme Court upheld Prop 22 in 2024 — [DLA Piper](https://www.dlapiper.com/insights/publications/2024/08/california-proposition-22-upheld-independent-contractors-live-to-drive-another-day)
- AB5 and trucking: Ninth Circuit rejected OOIDA's appeal of a March 2024 ruling upholding AB5 as applied to trucking; district court (Judge Benitez) later rejected further challenges; OOIDA is the remaining plaintiff — [FreightWaves](https://www.freightwaves.com/news/ooidas-fight-against-ab5-in-california-dealt-another-loss); [HDT/truckinginfo](https://www.truckinginfo.com/10218361/judge-denies-latest-challenge-to-californias-ab5-independent-contractor-law)
- State position: owner-operators can keep working in CA via the 12-part business-to-business (B2B) exemption or as employees; trade press calls the B2B bar nearly impossible for the traditional leased owner-operator model; courts rejected OOIDA's claim that Truth-in-Leasing conflicts with the "free from control" requirement — [FreightWaves](https://www.freightwaves.com/news/ooida-makes-now-solo-case-in-court-that-californias-ab5-should-exempt-trucking)
- First likely AB5 trucking enforcement action reported against 3 companies — [FreightWaves](https://www.freightwaves.com/?p=567789)

**EU benchmark — P2B Regulation (EU) 2019/1150 — IN FORCE (EU)**
- Art. 4(1): restriction/suspension needs a statement of reasons on a durable medium prior to or at the time it takes effect; Art. 4(2): termination needs a statement of reasons at least 30 days before; Art. 4(3): business user can clarify facts via the internal complaint system (Art. 11) and must be reinstated without undue delay (incl. data access) if revoked; Art. 4(4): shorter notice for legal obligations or repeated breaches; Art. 4(5): statement must cite specific facts incl. third-party notifications and the T&C ground — [legislation.gov.uk Art. 4](https://www.legislation.gov.uk/eur/2019/1150/article/4); [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2019/1150/oj/eng)
- Art. 5(1): T&Cs must set out main ranking parameters and the reasons for their relative importance; Commission guidance (2020/C 424/01) says the Regulation doesn't limit choice of parameters but requires an adequate understanding of how ranking works — [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2019/1150/oj/eng); [mbkaya summary of guidelines](https://mbkaya.com/it-law-eu-commission-p2b-ranking-transparency-guideline-2020-c-424-01/)

### Inferences
- None of these laws is drafted for interstate freight (Seattle = local delivery/app-based work, MN = TNC, NYC = delivery of goods in NYC, Prop 22 = rideshare/delivery). LoadBoot is probably not covered. However, Seattle and NYC define "deactivation" to include partial restrictions (loss of access to categories of offers / platform access) — so if a future law did reach freight, a "health score that hides premium loads" would likely count as a deactivation, not just a full ban. Design as if partial restrictions are deactivations.
- Recurring prohibited grounds worth avoiding voluntarily: penalizing declined offers, low hours/volume, or a worker asserting rights/disputing (MN, Prop 22 logic).
- The P2B pattern (published ranking parameters + statement of reasons + 30-day notice for termination + internal complaint + reinstatement) maps cleanly onto an "Amazon-style" health page and is the most B2B-appropriate benchmark, since carriers are businesses.

### Gaps
- Exact SMC 8.40.020 definitions of "app-based worker"/"network company" and whether any freight/trucking platform is excluded or included — the ordinance PDF and SHRR 260 PDF were 403 to the fetcher. I found no source saying Uber Freight or similar freight platforms comply with Seattle's ordinance.
- Exact enacted wording of Minn. Stat. 181C.04 prohibited bases and notice timing (only snippets seen).
- Whether Prop 22 itself contains a deactivation-appeal procedure (I did not verify; do not assume).
- Illinois, Colorado, Massachusetts and other 2025-2026 deactivation bills were not researched within the call budget; status unknown.

---

## 2. Independent-contractor misclassification risk from scoring, tracking and penalties

### Takeaway
The control factor is central under every test (FLSA economic reality, California ABC, Prop 22 conditions). A health engine that dictates how a carrier works (forced acceptance, mandatory hours, fines, mandatory use of LoadBoot-only services) adds "control" evidence; one that measures outcomes the shipper/broker contracted for and uses them only to decide eligibility for future offers is much safer. For a B2B platform serving carriers with their own authority, the real exposure is state law (CA AB5/ABC), not the federal rule.

### Cited Findings
- DOL stopped enforcing the 2024 IC rule via Field Assistance Bulletin 2025-1 (1 May 2025) — [Ogletree](https://ogletree.com/insights-resources/blog-posts/trump-administration-to-rescind-biden-era-independent-contractor-rule-what-could-a-new-rule-look-like/); [Holland & Knight](https://www.hklaw.com/en/insights/publications/2026/03/dol-proposes-to-rescind-biden-era-independent-contractor-rule)
- NPRM 26 Feb 2026 to rescind/replace, modeled on the 2021 rule's "core factors" (control and opportunity for profit/loss; actual practice matters more than contract terms) — [Mayer Brown](https://www.mayerbrown.com/en/insights/publications/2026/03/dol-proposes-new-independent-contractor-rule-to-replace-biden-era-regulation); [DOL release](https://www.dol.gov/newsroom/releases/WHD/whd20260226)
- FINAL rule published 23 Nov 2026 (91 FR 75646), effective 22 Jan 2027; control and potential for profit or loss are primary factors; applies to FLSA, FMLA, MSPA only; does not affect IRS tests or preempt state/local law — [DOL news release](https://www.dol.gov/index.php/newsroom/releases/whd/whd20261119); [Morgan Lewis](https://www.morganlewis.com/pubs/2026/11/dol-finalizes-simplified-economic-reality-independent-contractor-test); [Dechert](https://www.dechert.com/knowledge/onpoint/2026/11/dol-finalizes-independent-contractor-rule--greater-flexibility-a.html)
- Truth-in-Leasing 49 CFR 376.12(c)(1): lease must give the authorized carrier lessee "exclusive possession, control, and use of the equipment" and "complete responsibility for the operation"; 376.12(c)(4): "Nothing in the provisions required by paragraph (c)(1) ... is intended to affect whether the lessor or driver ... is an independent contractor or an employee" — [49 CFR 376.12 (Cornell LII)](https://www.law.cornell.edu/cfr/text/49/376.12)
- 376.12(d) compensation must be clearly stated before the trip; (h) every chargeback item must be listed with how it's computed, and the owner is entitled to documents to verify it; (i) owner cannot be forced to buy/rent products or services from the carrier as a condition of the lease; (j) insurance/cargo-damage deductions must be defined and itemized in writing before being taken. Part 376 binds authorized carriers that lease equipment, not brokers/load boards — [49 CFR 376.12 (Cornell LII)](https://www.law.cornell.edu/cfr/text/49/376.12)
- Prop 22 conditions (no set hours, no required acceptance of specific requests, no restriction on working for others) show what regulators treat as the line between contractor and employee in the platform context — [CA AG summary](https://vigarchive.sos.ca.gov/2020/general/propositions/22/title-summary.htm)
- AB5 applies to trucking; B2B exemption is a 12-part test including being "free from the control and direction" of the hiring entity — [FreightWaves](https://www.freightwaves.com/news/ooida-makes-now-solo-case-in-court-that-californias-ab5-should-exempt-trucking)

### Inferences
- LoadBoot is not the lessee of carriers' equipment, so Part 376 does not bind it directly. But if a LoadBoot customer is a motor carrier using LoadBoot's fleet/dispatcher tools to score its leased owner-operators, its leases govern: any score-linked deduction or fee must be listed in the lease (376.12(h)/(j)) — never auto-deduct money as a "health penalty."
- Safer wording/design (inference from the control factor; this is industry practice, not a cited rule): "eligibility for offers / load visibility / booking limits" rather than "discipline/punishment/write-up"; measure outcomes (on-time delivery, tender acceptance after commitment, documents submitted, claims) not methods (route, hours, breaks, which truck stop); never require acceptance of offers or minimum volume; never restrict working with other brokers/load boards; tracking only as a load-level requirement the shipper/broker contracted for, with the carrier's consent, not continuous monitoring; no monetary fines — the only consequences are platform-access consequences.
- California carriers are the highest-risk population for AB5 arguments; keep the engine outcome-based everywhere so a single design is defensible.

### Gaps
- No source found on how specific digital brokers (Uber Freight, Convoy legacy, Loadsmart, DAT) word scorecards to avoid control arguments; the "eligibility not discipline" framing is my inference, not a cited practice.
- No case found holding a load board/broker liable as an employer because of carrier scorecards.

---

## 3. FCRA, defamation, Section 230, accuracy/dispute duties

### Takeaway
FCRA likely does not apply to scores about carriers as businesses, but small owner-operators are often individuals/sole proprietors, so avoid using personal-credit-type data and keep scores strictly about business performance. The bigger real-world risk is defamation/tortious interference: freight-industry courts have awarded six-figure damages over false negative reports about carriers. A score LoadBoot computes itself is LoadBoot's own speech (Section 230 would not shield it); third-party broker reviews may be shielded, but only if LoadBoot doesn't materially author them.

### Cited Findings
- FCRA commentary: a report that is not a consumer report is outside the Act; a commercial credit report on a business is not a report on a consumer — [16 CFR Part 600 Appendix commentary](https://chanrobles.com/usa/uslaws/cfr/title16/16-1.0.1.6.60.0.45.3.41.php); see also [FTC 40 Years of FCRA staff report](https://www.ftc.gov/sites/default/files/documents/reports/40-years-experience-fair-credit-reporting-act-ftc-staff-report-summary-interpretations/110720fcrareport.pdf)
- Advocates note a consumer report need not relate to credit at all (broad definition) — [NCLC](https://library.nclc.org/article/data-gatherers-evading-fcra-may-find-themselves-still-hot-water)
- FCRA defines "consumer" as an individual (15 U.S.C. 1681a(c)) and "consumer report" by purpose (credit, insurance, employment, etc., 1681a(d)) — [15 U.S.C. 1681a](https://www.law.cornell.edu/uscode/text/15/1681a) (statute text, not fetched this session)
- Freight-rating defamation: in Greenline v. High Plains, a court found the broker who posted a negative report liable for defamation and tortious interference — $208,000 compensatory + $250,000 punitive; Carrier411 itself was found not a party; a plaintiff's lawyer said he'd likely have to sue Carrier411 to force removal if the broker didn't remove the allegation — [Overdrive](https://www.overdriveonline.com/business/article/15705912/carrier411-freightguard-changes-spark-legal-concerns) (via search snippet; page 403 to fetcher)
- Defamation over business credit assessments has been litigated (Carroll Management v. Dun & Bradstreet, 4th Cir.) — [ABI](https://dev.abi.org/node/496287)
- Section 230 can apply to consumer reporting agencies "only sometimes" (Foley v. IRBsearch) — [Harvard TagTeam/Technology & Marketing Law Blog](https://tagteam.harvard.edu/hub_feeds/3626/feed_items/13496058)
- 47 U.S.C. 230(c)(1): no provider of an interactive computer service is treated as publisher/speaker of information provided by another information content provider — [47 U.S.C. 230](https://www.law.cornell.edu/uscode/text/47/230) (statute text, not fetched this session)

### Inferences
- Health score shown only to the carrier itself = low publication risk. Showing a score or "tier" to brokers/shippers = publishing a statement of fact about a business → it must be accurate, data-derived, explainable, and correctable. Prefer showing brokers verifiable facts (e.g., "on-time 96% over last 50 loads") over labels like "unreliable"/"fraud risk".
- Don't base carrier scores on owner's personal credit, criminal background, or similar consumer-report data; that could pull a sole-proprietor carrier's record toward FCRA territory and adds dispute/adverse-action duties.
- Third-party broker reviews: moderate only for legitimate reasons and don't rewrite them; allow the carrier to respond and to dispute false factual claims; remove proven-false allegations promptly (the Carrier411/Greenline story shows the platform is the practical target for removal).

### Gaps
- No court decision found holding carrier-rating platforms (Carrier411, Highway, etc.) to be consumer reporting agencies, nor one squarely holding them protected by Section 230.
- Greenline v. High Plains court, year and citation not verified (source page blocked).

---

## 4. FTC rules: reviews/ratings and Section 5 deception

### Takeaway
The FTC's Consumer Reviews and Testimonials Rule (16 CFR Part 465) is in force and carries civil penalties; it bans fake reviews and suppressing negative reviews through threats, intimidation or false accusations, while allowing neutral moderation. Separately, any marketing claim about what a better health tier earns ("Gold carriers get 3x more loads") must be true and substantiated under FTC Act Section 5.

### Cited Findings
- Final rule published 22 Aug 2024 at 16 CFR Part 465 — [Federal Register](https://www.federalregister.gov/documents/2024/08/22/2024-18519/trade-regulation-rule-on-the-use-of-consumer-reviews-and-testimonials); [FTC press release](https://www.ftc.gov/news-events/news/press-releases/2024/08/federal-trade-commission-announces-final-rule-banning-fake-reviews-testimonials)
- Fully effective 21 Oct 2024 with the force of federal law; FTC may seek civil penalties for non-compliance; FTC used warning letters in 2025 — [FTC 2025 warning-letter template](https://search.ftc.gov/system/files/ftc_gov/pdf/2025-Fake-Review-Warning-Template.pdf)
- Prohibits selling/buying fake reviews and buying positive or negative reviews; § 465.7 bars using threats, intimidation or false public accusations to prevent or remove negative reviews; safe harbor for withholding reviews that are obscene, discriminatory, or reveal trade secrets etc. — [Federal Register / govinfo text](https://www.govinfo.gov/content/pkg/FR-2024-08-22/html/2024-18519.htm); [Morgan Lewis](https://www.morganlewis.com/pubs/2024/08/ftc-issues-final-rule-on-consumer-reviews-and-testimonials)
- FTC Act Section 5 (15 U.S.C. 45) prohibits unfair or deceptive acts; unfairness requires substantial injury not reasonably avoidable and not outweighed by benefits (45(n)) — [15 U.S.C. 45](https://www.law.cornell.edu/uscode/text/15/45) (statute text, not fetched this session)

### Inferences
- The rule is consumer-review oriented; whether broker-on-carrier B2B reviews are "consumer reviews" is unclear, but following it is cheap: no paid/incentivized reviews conditioned on sentiment, no hiding negative reviews except under the published neutral moderation policy, no "review gating" (only asking happy brokers to review), no threatening carriers/brokers over reviews.
- Do not market tier benefits ("priority dispatch", "more loads", "lower factoring fees") unless the engine actually delivers them and LoadBoot can show data. Describe benefits as what the platform does ("Gold carriers are shown first in broker search"), not outcomes it can't control ("earn more").

### Gaps
- No 2025-2026 FTC enforcement actions under § 465.7 found in the searches.
- No authority found on whether Part 465 applies to B2B ratings between brokers and carriers.

---

## 5. Automated decision-making laws (Colorado, California CCPA ADMT, NYC AEDT)

### Takeaway
These regimes protect individual consumers/residents (and in some cases workers/applicants) and focus on employment, housing, credit, insurance, health, education. B2B carrier scoring of business entities likely falls outside them, but a sole-proprietor owner-operator is a natural person, so coverage is not impossible; borrowing their requirements (adverse-outcome notice, explanation, correction, human review with authority to override, 3-year records) is a cheap safe harbor.

### Cited Findings
- Colorado: the original AI Act (SB 24-205) was delayed to 30 Jun 2026 (SB 25B-004), then repealed and replaced by the Colorado ADMT Act (reported as SB 26-189), effective 1 Jan 2027; AG adopted final rules (announced 19 Nov 2026), effective 20 days after publication by the Secretary of State — [Wiley](https://wiley.law/alert-Colorados-AI-Rules-Are-Here-Key-Dates-and-Steps-for-ADMT-and-Chatbot-Compliance); [Davis Polk](https://www.davispolk.com/insights/client-update/colorado-repeals-and-replaces-landmark-ai-act-publishes-draft-rules-public); [Hunton](https://www.hunton.com/privacy-and-cybersecurity-law-blog/enforcement-of-colorado-ai-act-delayed-until-june-2026)
- Colorado ADMT Act covers ADMT that materially influences decisions in employment, housing, education, lending, insurance, health care, essential government services; independent contracting not listed in the summary — [Wiley](https://wiley.law/alert-Colorados-AI-Rules-Are-Here-Key-Dates-and-Steps-for-ADMT-and-Chatbot-Compliance)
- Colorado obligations: adverse-outcome disclosure within 30 days (plain-language decision description + ADMT's role + rights link, through all usual channels); on request, more info within 15 days (tool name/version/developer, types and sources of personal data); correction requests within 45 days (+45 extension); human review acknowledged within 10 days and generally completed within 45 days, by a reviewer with actual authority to override; review records kept 3 years — [Wiley](https://wiley.law/alert-Colorados-AI-Rules-Are-Here-Key-Dates-and-Steps-for-ADMT-and-Chatbot-Compliance)
- A xAI lawsuit (filed 9 Apr 2026) against Colorado's AG created uncertainty about effectiveness — [Chambers practice guide](https://practiceguides.chambers.com/practice-guides/artificial-intelligence-2026/usa-colorado/trends-and-developments/O25632) (outcome not verified)
- California CPPA finalized CCPA regulations (July 2025) incl. ADMT, risk assessments, cybersecurity audits; ADMT obligations begin 1 Jan 2027; apply only to CCPA-covered businesses — [IAPP](https://iapp.org/news/a/a-view-from-dc-navigating-the-california-and-colorado-admt-rules); [Seyfarth](https://www.seyfarth.com/news-insights/artificial-intelligence-legal-roundup-colorado-postpones-implementation-of-ai-law-as-california-finalizes-new-employment-discrimination-regulations-and-illinois-disclosure-law-set-to-take-effect.html)

### Inferences
- CCPA covers California residents' personal information and only businesses meeting CCPA thresholds; LoadBoot may not meet them, and carrier business performance data may be B2B data — but the B2B exemption expired 1 Jan 2023, so personal info of a sole-proprietor's owner can be in scope if thresholds are met. Treat as "possibly applicable from 2027; low cost to comply."
- NYC AEDT (Local Law 144) covers hiring/promotion tools for employment decisions in NYC — not carrier load eligibility (from general knowledge; not researched this session).
- Practical: label automated vs human decisions; any restriction or deactivation should be reviewed by a human with power to reverse; keep the inputs used for each decision for at least 3 years.

### Gaps
- Exact consumer definition in the Colorado ADMT Act and whether independent-contractor engagement counts as "employment" — not in sources found.
- CCPA ADMT "significant decision" definition and whether it includes "independent contracting opportunities" — not verified this session (I recall the CPPA definition of employment-related significant decisions covers independent contractors, but I did not confirm it; treat as a gap).
- NYC AEDT not researched.

---

## 6. Practical safe-harbor practices (synthesis)

### Takeaway
Across Seattle, MN, NYC, Prop 22, EU P2B and Colorado ADMT the same safe harbor emerges: publish the rules and ranking factors; tie every metric to legitimate safety/service outcomes; warn and give a chance to fix before restricting; give a specific written reason with the data relied on; offer a challenge with a real human who can override, within a deadline; reinstate quickly when wrong; keep records; never retaliate for disputes; apply rules consistently.

### Cited Findings
- Written, plain-language policy (MN, multilingual) — [Minn. Stat. 181C.04](https://www.revisor.mn.gov/statutes/cite/181C.04/pdf)
- 14-day advance notice + notice on effective date; immediate only for egregious misconduct/legal requirement — [Seattle OLS](https://www.seattle.gov/laborstandards/ordinances/app-based-worker-deactivation-rights-ordinance)
- Challenge window (90 days) and company response deadline (14 days) — [Seattle OLS](https://www.seattle.gov/laborstandards/ordinances/app-based-worker-deactivation-rights-ordinance)
- Progressive discipline before just-cause deactivation; partial restrictions count — [NYC LL 34/2026 summary](https://digitalpolicyalert.org/change/22310-new-york-city-local-law-in-relation-to-the-wrongful-deactivation-of-app-based-contracted-delivery-workers-local-law-no-34-of-2026)
- Statement of specific facts incl. third-party complaints; 30-day notice for termination; internal complaint; reinstatement incl. data — [P2B Art. 4](https://www.legislation.gov.uk/eur/2019/1150/article/4)
- Publish main ranking parameters and their relative importance — [P2B Art. 5 / EUR-Lex](https://eur-lex.europa.eu/eli/reg/2019/1150/oj/eng)
- Human reviewer with authority to override; 3-year review records — [Wiley on Colorado ADMT](https://wiley.law/alert-Colorados-AI-Rules-Are-Here-Key-Dates-and-Steps-for-ADMT-and-Chatbot-Compliance)
- MN TNC record retention of receipts/summaries 3 years (181C.02) — [Minn. Stat. 181C](https://www.revisor.mn.gov/statutes/cite/181C/full) (snippet)
- Don't penalize declined offers / low hours / asserting rights — [MN House summary](https://www.house.mn.gov/hrd/bs/93/HF4746.pdf); [Prop 22 summary](https://vigarchive.sos.ca.gov/2020/general/propositions/22/title-summary.htm)
- No threats/intimidation to suppress negative reviews; neutral moderation allowed — [16 CFR 465 / Federal Register](https://www.federalregister.gov/documents/2024/08/22/2024-18519/trade-regulation-rule-on-the-use-of-consumer-reviews-and-testimonials)
- Real damages for false negative reports about carriers — [Overdrive (Greenline v. High Plains)](https://www.overdriveonline.com/business/article/15705912/carrier411-freightguard-changes-spark-legal-concerns)

### Inferences — concrete DO / DON'T list for the LoadBoot health engine
DO
1. Publish a "Carrier Health Policy" page: each metric, its formula, the look-back window, thresholds, and what each status means (P2B Art. 5 style). Version it and keep old versions.
2. Use only outcome metrics tied to safety/service the broker contracted for (FMCSA authority/insurance validity, on-time pickup/delivery, cancellations after booking, document submission, verified claims/fraud). Separate "compliance blockers" (no authority, lapsed insurance — legally required, can be immediate like MN's exclusion) from "performance" metrics.
3. Ladder: Healthy → At risk (warning + fix-it steps) → Restricted (specific load categories) → Suspended → Deactivated. Give at least 14 days' notice before any restriction/deactivation for performance (Seattle); 30 days for full termination (P2B) is a stronger benchmark; immediate only for egregious misconduct (fraud, double-brokering, cargo theft, safety) or legal requirement, with reasons sent immediately.
4. Every notice: the specific rule, the specific loads/events and data relied on (dates, load IDs, broker report), what to do to fix it, the deadline, and how to dispute.
5. Disputes: one-click "Dispute this event" per metric event; a human with authority to override responds within a fixed SLA (Seattle: 14 days; Colorado: acknowledge 10, decide 45); remove the event from the score while under review if possible; reinstate and restore data quickly if overturned; log the outcome.
6. Exclude events outside the carrier's control (shipper/receiver delays with timestamps, weather, broker-caused cancellations, platform outages) and let carriers submit evidence (POD, detention timestamps).
7. Keep an audit trail of every score input, decision, notice and appeal for at least 3 years.
8. Treat partial restrictions (hiding load categories, lowering visibility) as "deactivation-like" — same notice and appeal rights.
9. Show brokers verifiable facts, not pejorative labels; let carriers respond to reviews.
10. Apply the same rules to everyone; no manual "special treatment" without a logged reason.

DON'T
1. Don't penalize declining offers, low volume, inactivity, or using other load boards/brokers (control / Prop 22 / MN logic).
2. Don't impose money fines or auto-deductions as health penalties (Truth-in-Leasing chargeback rules, control evidence).
3. Don't dictate methods (routes, hours, specific apps/fuel cards/factoring) as health criteria; tracking only per-load with consent where the broker requires it.
4. Don't lower a score or restrict a carrier because it disputed an event, complained, or left a negative review (retaliation).
5. Don't use personal credit/criminal background data in the score (FCRA drift).
6. Don't publish unverified accusations ("fraud", "scam") about a carrier to brokers.
7. Don't suppress or gate reviews, or pay for sentiment-conditioned reviews (16 CFR 465).
8. Don't promise outcomes ("Gold tier = more money/more loads") the platform can't substantiate (FTC Act § 5).
9. Don't rely solely on an automated decision for restriction/deactivation without human review.
10. Don't use wording like "discipline", "write-up", "punishment", "violation fine"; use "eligibility", "load access", "account health", "action needed".

### Gaps
- Whether any of these laws would be extended to freight platforms in 2027 — no evidence found either way.
- Massachusetts (2024 AG settlement with Uber/Lyft incl. deactivation appeals), Illinois and Colorado gig-worker deactivation bills were not researched.
- None of the above has been reviewed by a transportation-law firm (e.g., Scopelitis, Benesch); a short review by such counsel before launch is advisable, especially for California carriers and broker-visible scores.
