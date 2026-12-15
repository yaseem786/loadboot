# Amazon Seller Central Account Health (design model for a carrier account health engine)

Research date: 15 Dec 2026. Note on sources: Amazon's Seller Central help pages (G521, GR786P4BPEVKTBAG, GGQY933W4RDPJT29, GQ5DSES264XVXNX7) render with JavaScript and came back empty to the fetch tool. Their wording here comes from quotes in Amazon-hosted seller forum threads, Amazon's own news and blog posts, an Amazon help PDF, and dated third-party guides. Each line says which kind of source it is.

## 1. Account Health Rating (AHR): scale, bands, points, window, what counts

### Takeaway
AHR is a 0-1000 score shown with colours. 200-1000 is Healthy (green), 100-199 is At Risk (yellow), and 0-99 is Unhealthy/Critical (red). Every new seller starts at 200. Points come off for each new policy violation and go back on when the violation is resolved, appealed or ages out of a rolling 180-day window. The only way to rise above 200 is order volume: +4 points per 200 successful orders in the last 180 days. A "critical" violation drops the score straight to 0 and gives the seller about 3 days to act. Amazon does not publish how many points each violation costs.

### Cited Findings
- Launch: Amazon announced the AHR on 21 Jul 2022 (Dharmesh Mehta, VP Worldwide Selling Partner Services). Rollout started Aug 2022 in the US and Canada, with other stores in 2023. It "replaces a list of policy violations" as the main view of account standing and is "the determining factor for account suspension based on accumulated policy violations". The three status labels are "Healthy", "At-Risk" and "Unhealthy". Account Health Specialists help by phone or email. — [About Amazon, 21 Jul 2022](https://www.aboutamazon.com/news/small-business/amazon-helps-sellers-manage-their-account-health)
- Starting score and window, quoting Amazon's AHR help page: "All new sellers start with a score of 200, and over time, sellers will see a score that accurately reflects their account health based on policy adherence and selling activities over the last 180 days." — [Amazon AHR program policy page G521, as quoted in search results](https://sellercentral.amazon.com/gp/help/external/G521); [Seller Forums thread](https://sellercentral.amazon.com/seller-forums/discussions/t/c9e6150e31d5d239270cfb32b9e4fd7a)
- Point mechanics, quoting the help page: "Points are deducted from your AHR score each time we find a new policy violation", "added back when you successfully address that violation", and "you also gain 4 points for every 200 successful orders you fulfilled over the last 180 days." — [Seller Forums thread quoting the AHR help page, posted about 2022](https://sellercentral.amazon.com/seller-forums/discussions/t/c9e6150e31d5d239270cfb32b9e4fd7a)
- The order bonus is the only route above 200. A forum post says 1000 corresponds to about 40,000 orders in 180 days with no violations, which matches 200 + (40,000/200 x 4) = 1000. Other forum posters gave different rules ("every 50 sales, 90 days"), but those were guesses that an Amazon staffer disputed. — [Seller Forums, AHR 0-1000 thread](https://sellercentral.amazon.com/seller-forums/discussions/t/823d4aefbd4c8467407a0636c02259ca); [Seller Forums "How do I not have 1000+?"](https://sellercentral.amazon.com/seller-forums/discussions/t/18440b0f4b63668f77f39a8ddf287f23)
- Bands and colours: 200-1000 Healthy (green, "no deactivation risk"), 100-199 At Risk (yellow, "take action immediately"), 0-99 Unhealthy (red, "eligible for deactivation at any time"). — [Seller Labs guide, updated 29 Jul 2026](https://www.sellerlabs.com/knowledge-base/how-amazon-account-health-rating-ahr-works-the-complete-seller-s-guide/)
- An Amazon employee's forum reply, as reported in search results: green ("Healthy", 200-1000) "means your account is not at risk of deactivation based on the policies comprising the score". Feedvisor calls the bottom band "Critical" (0-99) rather than "Unhealthy". — [Seller Forums](https://sellercentral.amazon.com/seller-forums/discussions/t/f360047c-af63-4910-a37a-e26df9b14b45); [Feedvisor](https://feedvisor.com/university/seller_rating)
- Critical violations: per Amazon's FAQ as reported in search results, the "AHR will turn red and reflect a numeric score of zero", with a 3-day period to address the critical violation before deactivation. — [Amazon AHR FAQ GR786P4BPEVKTBAG](https://sellercentral.amazon.com/gp/help/external/GR786P4BPEVKTBAG)
- Severity tiers. The 2022 announcement says sellers "can see the severity level of each" violation. A third-party description of the four tiers: Critical drops the score to 0 at once (counterfeits, prohibited items, major safety issues). High is a "significant point loss" (IP complaints, infringing-product reports). Medium is a moderate loss (listing policy, product condition complaints). Low is a minor loss (minor listing inaccuracies). Severity depends on customer impact, whether a law was broken, and prior violations of the same policy, and repeats cost more. — [About Amazon 2022](https://www.aboutamazon.com/news/small-business/amazon-helps-sellers-manage-their-account-health); [Seller Labs 2026](https://www.sellerlabs.com/knowledge-base/how-amazon-account-health-rating-ahr-works-the-complete-seller-s-guide/)
- Each policy reportedly has a maximum number of violations allowed, and those maximums are not public. A "250+" threshold is tied to Account Health Assurance (section 4). — [search summary of third-party guides incl. entreresource.com](https://entreresource.com/amazon-account-health/)
- Ageing out: policy warnings leave the Account Health page after 180 days. The score can rise as violation points age out of the window and fall as order volume ages out. One forum seller claims points for performance violations were not added back at 180 days; this is unverified. — [Seller Forums](https://sellercentral.amazon.com/seller-forums/discussions/t/3f72777f3d117df2f8b309294f24f15b); [Seller Forums EU "AHR dropping"](https://sellercentral-europe.amazon.com/seller-forums/discussions/t/eff519154b24c5505c2fc6d93f05cc5a)
- Which policies count: Amazon keeps a help page titled "Policies included in Account Health Rating" (GQ5DSES264XVXNX7). Per secondhand reports it lists, among others, the Restricted Products policy and the Customer Product Reviews policies. — [Amazon help GQ5DSES264XVXNX7 (title only retrievable)](https://sellercentral.amazon.com/gp/help/external/GQ5DSES264XVXNX7)
- AHR does not guard against everything: Amazon "may deactivate an account immediately for suspected fraudulent, deceptive, illegal, or harmful activity, regardless of AHR." — [The FBA Guys, 19 Jun 2026](https://thefbaguys.com/blog/amazon-account-health-rating-explained)
- The FBA Guys criticise the design: a 0-1000 scale where 200 is "healthy" "can make a normal healthy account look weaker than it is". Sellers say the same thing in a forum thread titled "despite 0 violations... my rating is ONLY 252 out of 1000. Why?" — [The FBA Guys 2026](https://thefbaguys.com/blog/amazon-account-health-rating-explained); [Seller Forums](https://sellercentral.amazon.com/seller-forums/discussions/t/690fdcbb97e88d641d2a378f123b9031)
- The Seller Labs article includes "scenario figures" (IP violation 200 to 85, ODR decline 720 to 510, critical safety 350 to 0). These read as illustrative examples, not Amazon data, so do not treat them as real point values. — [Seller Labs](https://www.sellerlabs.com/knowledge-base/how-amazon-account-health-rating-ahr-works-the-complete-seller-s-guide/)

### Inferences
- The AHR is two separate engines. One is a penalty ledger: violations deduct, resolution or appeal restores, and 180 days expires them. The other is a reputation accrual from volume, capped at 1000. Only the ledger can push an account below the 200 "safe line", and volume can push it far above. A carrier version could copy this exactly: start at 200, deduct per violation by severity, and add points per N delivered loads without incident in 180 days.
- The 200 baseline plus the volume bonus means a big seller can absorb a violation that would put a small seller into "At Risk". That favours established accounts. Decide on purpose whether carriers should get that buffer.
- "Critical = 0 plus a short cure window" is the key deterrent. One severe act (for a carrier, e.g. double-brokering or fraud) skips the gradual scale.

### Gaps
- Amazon does not publish the point value per violation or per severity tier. A forum thread asking for the formula went unanswered.
- I could not load the live text of G521, GR786P4BPEVKTBAG or GQ5DSES264XVXNX7 because they render with JS. The full official list of included and excluded policies is therefore unconfirmed.
- Whether the customer-service metrics (ODR) and shipping metrics (LSR, cancellation rate) feed the AHR number is contested. Some guides say the AHR is policy-violation only; others say it rolls in ODR and shipping. Amazon's 2022 wording ("accumulated policy violations") points to policy-only, but I could not settle this from a primary source. — [search summary of conflicting guides](https://entreresource.com/amazon-account-health/)

## 2. Policy compliance categories on the dashboard, and severity

### Takeaway
The Policy Compliance panel lists violations by category with a count per category. Commonly cited categories: Suspected IP Violations, Received IP Complaints, Product Authenticity Customer Complaints, Product Condition Customer Complaints, Food and Product Safety Issues, Listing Policy Violations, Restricted Product Policy Violations, Customer Product Reviews Policy Violations, and Other Policy Violations. Account-wide warnings appear separately as "Policy Violation Warnings".

### Cited Findings
- An Amazon moderator's guide to the Account Health page (Atlas_Amazon, about 2024) says the Policy Compliance section covers listing-level violations, account-wide violations appear under "Policy Violation Warnings", and the steps to fix each violation are under Performance > Notifications. — [Seller Forums "Navigating the Account Health Page"](https://sellercentral.amazon.com/seller-forums/discussions/t/8a41416f-e1ad-4221-9675-7145d5cc5e28)
- Category names (Suspected IP Violations, Food and Product Safety Issues, Restricted Product Policy Violations, Customer Product Reviews Policy Violations) are confirmed as dashboard categories by Amazon forum threads "Common Violations found on the Account Health page" and secondary guides. Reports say a *suspected* IP violation does not hurt health if the seller edits or deletes the listing. — [Seller Forums "Common Violations..." (US)](https://sellercentral.amazon.com/seller-forums/discussions/t/3ada7746-4a76-43e0-8726-af6544d0fe4b); [EU copy](https://sellercentral-europe.amazon.com/seller-forums/discussions/t/87bcb731-53cf-4869-bbda-35139349ae79); [Seller Forums thread](https://sellercentral.amazon.com/seller-forums/discussions/t/2a2a4bce-7015-4844-a832-368e3345207c); [ecomclips 2026 guide](https://ecomclips.com/blog/amazon-compliance-issues-2026-the-complete-guide-to-account-health-violations-complaints-recovery/)
- "Food and product safety issues" means a shopper complained that a product is unsafe or below applicable standards. Sellers report these as very hard to appeal (anecdotal). — [Seller Forums thread](https://sellercentral.amazon.com/seller-forums/discussions/t/2a2a4bce-7015-4844-a832-368e3345207c)
- A "Manage your Compliance (MYC)" panel at the bottom right handles documentation requests; each request opens a support case. — [Seller Forums "Navigating the Account Health Page"](https://sellercentral.amazon.com/seller-forums/discussions/t/8a41416f-e1ad-4221-9675-7145d5cc5e28)
- Severity tiers are Critical, High, Medium and Low, as described in section 1. — [Seller Labs](https://www.sellerlabs.com/knowledge-base/how-amazon-account-health-rating-ahr-works-the-complete-seller-s-guide/)

### Inferences
- The design pattern is one row per category, each with a count. Zero rows read as reassurance; non-zero rows link to a list of individual violations, each with a "take action / appeal" button. Carrier mapping: Insurance/Authority lapses, Double-brokering/Re-brokering, Load abandonment / no-shows, Cargo claims, Fraud/Identity, Document authenticity (BOL/POD tampering), Communication/Tracking compliance, Other.
- The separate "suspected" and "received complaint" categories are a useful split: a system flag versus a third-party complaint, with different evidentiary weight.

### Gaps
- I could not get the official, complete current (2026) category list from Amazon. The list above is assembled from forum and guide sources.

## 3. Customer service and shipping performance metrics: targets and windows

### Takeaway
Amazon's hard ("may deactivate") targets: ODR < 1% (60 days), Pre-fulfilment Cancel Rate < 2.5% (7 days), Late Shipment Rate < 4% (10 and 30 days), Valid Tracking Rate > 95% (30 days, per category). Softer targets: On-Time Delivery Rate (recommended > 90% or 97% depending on version), Return Dissatisfaction Rate < 10% (no penalty), Invoice Defect Rate < 5% (EU B2B, mandatory from April 2021). The shipping metrics apply only to seller-fulfilled orders, not FBA.

### Cited Findings
- ODR: "all orders with one or more defects represented as a percentage of total orders during a given 60-day time period". Defects are negative feedback, an A-to-z Guarantee claim that is not denied, and a credit card chargeback. "Our policy is that sellers maintain an ODR under 1% in order to sell on Amazon. An ODR above 1% may result in account deactivation." — [Amazon help PDF G200205250 (older, references 2021 dates)](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf); [Amazon help: Order defect rate](https://sellercentral.amazon.com/gp/help/external/G200285170)
- Cancellation Rate: seller-cancelled orders as % of total "during a given 7-day time period", seller-fulfilled only, target "under 2.5%", "may result in account deactivation". — [Amazon help PDF G200205250](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf)
- Late Shipment Rate: orders ship-confirmed after the expected ship date, "over both a 10-day or 30-day period", seller-fulfilled only, target "under 4%", "can result in account deactivation". The help page says an LSR above 4% may deactivate seller-fulfilled offers. — [Amazon help PDF](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf); [Amazon help: Late shipment rate](https://sellercentral.amazon.com/gp/help/external/200285190)
- Valid Tracking Rate: "greater than 95%", 30 days, "calculated for each product category". Below 95% "may result in restrictions on your ability to sell non-FBA items within that category" and may affect Premium Shipping / guaranteed delivery eligibility (policy effective for orders after 1 Apr 2021). Per search reporting, the VTR requirement was expanded in Jan 2025 to cover all shipping providers. — [Amazon help PDF](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf); [Amazon Order Performance policy PDF (UK)](https://m.media-amazon.com/images/G/03/B2B/MFN/Changes_to_Order_Performance_Program_Policy_-_UK.pdf)
- On-Time Delivery Rate: shipments delivered by the estimated date as % of tracked shipments. Older Amazon help text: "We recommend that sellers maintain an OTDR greater than 97%... however, there is no penalty for not meeting the performance target at this time." OTDR performance determines which Transit Times a seller may set (faster promises, better conversion). A more recent Amazon moderator post gives OTDR "over 90%"; Seller Labs gives ">= 90% (Amazon recommends 95%)". The sources conflict, and the figure appears to have changed over time. — [Amazon help PDF (97%)](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf); [Seller Forums Atlas_Amazon (90%)](https://sellercentral.amazon.com/seller-forums/discussions/t/8a41416f-e1ad-4221-9675-7145d5cc5e28); [Seller Labs](https://www.sellerlabs.com/knowledge-base/how-amazon-account-health-rating-ahr-works-the-complete-seller-s-guide/)
- Windows and delays per the Amazon moderator post: ODR 60 days with a 14-day delay; LSR 10 and 30 days, no delay; Cancel Rate 7 days with a 1-day delay; VTR 30 days with a 10-day delay; OTDR has a 14-day/7-day delay (garbled in source). — [Seller Forums "Navigating the Account Health Page"](https://sellercentral.amazon.com/seller-forums/discussions/t/8a41416f-e1ad-4221-9675-7145d5cc5e28)
- Return Dissatisfaction Rate: sub-measures are Negative Return Feedback, Late Response (no response within 48 hours), and Invalid Rejection. Target "under 10%", "no penalty... at this time". ChannelX reported RDR disappeared from the UK version in 2020. — [Amazon help PDF](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf); [ChannelX 2020](https://channelx.world/2020/06/amazon-account-health-metrics-split-into-contractual-and-nice-to-have/)
- Invoice Defect Rate (EU B2B): introduced July 2020 with a recommended < 5%, mandatory from 5 Apr 2021 in UK/DE/FR/IT/ES. — [Seller Forums EU](https://sellercentral-europe.amazon.com/seller-forums/discussions/t/50984c9ca2378f08c2214f6a447038df)
- The Account Health page layout splits metrics into Customer Service Performance (ODR and its three components) and Shipping Performance (four seller-fulfilled metrics; FBA shipping does not affect them). — [Seller Forums Atlas_Amazon](https://sellercentral.amazon.com/seller-forums/discussions/t/8a41416f-e1ad-4221-9675-7145d5cc5e28)
- ChannelX (2020) describes Amazon splitting metrics into "contractual" ones (enforced: ODR, LSR, CR, VTR) and "nice-to-have" ones (no penalty: OTDR, RDR). — [ChannelX 2020](https://channelx.world/2020/06/amazon-account-health-metrics-split-into-contractual-and-nice-to-have/)
- Third-party tools suggest stricter internal goals than Amazon's minimums, e.g. ODR < 0.5%, LSR < 2%, VTR > 99%. — [search summary incl. Feedvisor](https://feedvisor.com/university/seller-performance-measurements/)

### Inferences
- Carrier analogues map almost one-to-one. ODR maps to a Load Defect Rate: claims, shipper disputes, and negative ratings over 60 days. Pre-fulfilment Cancel maps to tender-accepted-then-cancelled/fell-off rate (7 or 30 days). LSR maps to late-pickup rate. OTDR maps to on-time delivery. VTR maps to tracking compliance (ELD/app pings) per load. RDR/48h maps to response time on check-calls or document requests.
- Two tiers are worth copying: enforced metrics that can restrict an account, and advisory metrics that only affect perks such as access to premium loads, the way Amazon's OTDR affects Transit Time eligibility.
- Short windows (7-30 days) for operational behaviour and 60 days for customer-harm metrics, plus a reporting delay so disputes can settle before a defect counts, are design choices worth copying.

### Gaps
- I did not find the current (2026) official OTDR target or whether any OTDR penalty now exists.
- I found no current Amazon source for a "Customer Service Dissatisfaction Rate". It appears to be an older, retired metric (CSDR was associated with Buyer-Seller Messaging, about 2017-2019), but I could not confirm this from a source.
- The "AHR for FBA vs merchant-fulfilled" question is answered only indirectly: shipping metrics exclude FBA, while policy violations apply to both. I found no separate AHR for FBA.

## 4. Account Health Assurance (AHA)

### Takeaway
AHA launched on 16 Nov 2022 (US and Canada) as a free benefit. Sellers who keep AHR at about 250 or above for 6 months, with a valid emergency contact, are protected from deactivation as long as they work with an Amazon specialist within 72 hours of being contacted. Suspected fraud or harmful activity is excluded.

### Cited Findings
- Amazon blog, 16 Nov 2022: "a new, free benefit for sellers". Amazon will not deactivate a seller's account as long as the seller works with Amazon to resolve issues. A team member proactively contacts at-risk sellers one-on-one. Enrolment shows as a badge at the top of the Account Health page. It launched first in the US and Canada, with other countries "in the coming months". — [Amazon sell blog](https://sell.amazon.com/blog/announcements/seller-account-health-assurance)
- AHA FAQ, as quoted in search results: "With Account Health Assurance, we will no longer deactivate your selling account as long as you work with us within 72 hours of contacting you to resolve any issues." Eligible sellers are auto-enrolled at no cost and get an email. Contact is by phone and email. — [Amazon AHA FAQ GGQY933W4RDPJT29](https://sellercentral.amazon.com/help/hub/reference/external/GGQY933W4RDPJT29)
- Eligibility, per SPS Commerce citing the FAQ: "only sellers who maintain an AHR score of 250 or higher in the last 6 months". A forum post adds no more than 10 days below 250 and a valid emergency contact number. Some third parties also mention priority-shipping eligibility; this is unverified. Professional sellers only. — [SPS Commerce](https://www.spscommerce.com/community/articles/how-does-amazons-account-health-assurance-work); [Seller Forums](https://sellercentral.amazon.com/seller-forums/discussions/t/5d3c3c94-e128-4185-a64d-373ebfea847d); [EcommerceBytes](https://www.ecommercebytes.com/?p=228412)
- Exclusion: Amazon "may immediately remove you from the AHA programme and deactivate your seller account" for suspected fraud or harmful activity. — [Seller Forums EU](https://sellercentral-europe.amazon.com/seller-forums/discussions/t/0c82cb4b-ed74-4f3d-af74-cd0a28995d3e)
- Criticism: sellers questioned whether 72 hours is enough, and one called it "a stay of execution for 72 hours". — [EcommerceBytes](https://www.ecommercebytes.com/?p=228412); [Seller Forums](https://sellercentral.amazon.com/seller-forums/discussions/t/a69cf5c3d9eb7dcf387c21f0f2d3fb78)

### Inferences
- AHA converts a high score into due process: a human contacts the seller before any automated deactivation. For carriers this could be a "Trusted Carrier" tier, where carriers with sustained high health get a call and a 72-hour cure window before any suspension, except for fraud or safety events.
- Requiring an emergency contact on file is a cheap, useful gate to copy.

### Gaps
- I could not confirm from Amazon's own page whether AHA has expanded beyond US/CA by 2026, or its exact current threshold wording.

## 5. Escalation ladder, triggers and notifications

### Takeaway
Amazon's escalation runs: metric off-target or violation, then a Performance Notification, then a warning, then removal of listings or offers (often per category), then account deactivation. Very poor performance or critical violations can deactivate immediately. Notifications arrive by email, through Performance > Notifications in Seller Central, and on the Account Health dashboard. Under AHA, specialists also phone the seller.

### Cited Findings
- "We regularly review the performance of all sellers and notify them when they are off-target. The intent of this review is to give you the opportunity to improve your performance before the issue affects your ability to sell. Occasionally, seller accounts with very poor performance are immediately deactivated." — [Amazon help PDF G200205250](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf)
- Partial restrictions come before full deactivation. VTR below 95% restricts non-FBA selling in that category, and LSR above 4% may deactivate seller-fulfilled offers. — [Amazon help PDF](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf); [Amazon help: LSR](https://sellercentral.amazon.com/gp/help/external/200285190)
- Steps for each violation live in Performance > Notifications. — [Seller Forums Atlas_Amazon](https://sellercentral.amazon.com/seller-forums/discussions/t/8a41416f-e1ad-4221-9675-7145d5cc5e28)
- Under the US Business Solutions Agreement (BSA), Amazon "will promptly notify you of a suspension or termination by email or through Seller Central", stating the reason and any appeal options, unless that would hinder a fraud investigation. The BSA allows termination for convenience with 30 days' notice. Disbursements may need a completed appeal. — [search summary of legal commentary on the BSA](https://revisionlegal.com/internet-law/tips-for-protecting-your-business-before-an-amazon-seller-account-suspension/attachment/hello-i-m-nik-r22qs5ejods-unsplash) (secondary; I did not open the BSA itself)
- Critical violation: AHR goes to 0 (red), with 3 days to address it before deactivation. — [Amazon AHR FAQ (reported)](https://sellercentral.amazon.com/gp/help/external/GR786P4BPEVKTBAG)

### Inferences
- Carrier ladder to copy: notification, then warning, then scoped restriction (e.g. no high-value or hazmat loads, or no new bookings for lane X), then booking hold, then suspension. Use direct suspension only for critical events.
- Scoped, per-category restriction is the strongest deterrent that does not end the business. It hurts without killing, so carriers fear it but can recover.

### Gaps
- I found no official statement of the exact AHR band at which Amazon deactivates; red (0-99) is described as "eligible".
- The "17-day notice before deactivation" mentioned in the brief could not be confirmed by any source I found. I found no evidence it exists.

## 6. Plan of Action (POA), appeals, review times, and 2019-2026 rule changes

### Takeaway
Appeals are filed from the Account Health page. A POA has three parts: root cause, corrective actions already taken, and preventive measures. Sellers widely report repeated rejections. Formal notice rules come from outside pressure: Germany's Bundeskartellamt settlement (Jul 2019, applied globally, 30-day notice for terminations) and the EU P2B Regulation 2019/1150 (in force 12 Jul 2020: a statement of reasons before or when a restriction or suspension takes effect, 30 days' notice before termination, and an internal complaint route).

### Cited Findings
- Appeal route: "you can view the issues that led to your deactivation and submit an appeal on the Account Health page". Amazon also has an appeal questionnaire flow (G201623610). — [Amazon help 200370560](https://sellercentral.amazon.com/gp/help/external/200370560); [Amazon help G201623610](https://sellercentral.amazon.com/help/hub/reference/external/G201623610)
- Amazon's help text: "You can appeal by providing us with a plan of action for correcting the problems that contributed to the enforcement action." — [Amazon help PDF G200205250](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf)
- POA structure: root cause (the underlying business reason, not the symptom), actions taken, and preventive measures. Do not blame Amazon, customers or competitors, and avoid hedging such as "I believe". Amazon replies often ask for more root-cause detail. — [EntreResource](https://entreresource.com/amazon-suspension-appeal/); [Seller Forums](https://sellercentral.amazon.com/seller-forums/discussions/t/2a388a30417954139ac13d261dd3fa72); [Seller Forums CA](https://sellercentral.amazon.ca/seller-forums/discussions/t/7344a85b-3011-485e-8adf-bb56d90ca617)
- Seller reports of more than 20 failed appeals and six rejections (anecdotal). — [Seller Forums EU](https://sellercentral-europe.amazon.com/seller-forums/discussions/t/0d688e99-af19-4ba2-9968-3eb6128c8aac); [Seller Forums CA](https://sellercentral.amazon.ca/seller-forums/discussions/t/7344a85b-3011-485e-8adf-bb56d90ca617)
- Bundeskartellamt, 17 Jul 2019: Amazon amended its seller terms. Sellers must be notified, with reasons, of termination or blocking, and Amazon committed to 30 days' notice for ordinary terminations. The changes applied worldwide. — [Bundeskartellamt press release](https://bundeskartellamt.de/SharedDocs/Meldung/EN/Pressemitteilungen/2019/17_07_2019_Amazon.html?nn=219148); [Wolters Kluwer competition blog](https://legalblogs.wolterskluwer.com/competition-blog/bundeskartellamt-ends-abuse-probe-after-amazon-agrees-to-changing-business-terms-for-dealers/)
- P2B Regulation Art. 4: for a restriction or suspension, a statement of reasons "before or at the time" it takes effect. For termination, the statement of reasons at least 30 days before. The statement must refer to "the specific facts or circumstances, including contents of third party notifications", and the user must get an opportunity to clarify through the Art. 11 internal complaint-handling system. Germany's Bundesnetzagentur confirms terminations are notified 30 days ahead. — [P2B Art. 4 (legislation.gov.uk)](https://www.legislation.gov.uk/eur/2019/1150/article/4/data.html); [CCPC Ireland](https://www.ccpc.ie/enforcement-and-regulation/digital/platform-to-business-regulation); [Bundesnetzagentur case study](https://bundesnetzagentur.de/EN/Areas/Digitalisation/P2B/_func/article_caseStudy.html?nn=1018838)

### Inferences
- For a US carrier platform, P2B does not apply legally. Its shape is still the best practice to copy: a written reason citing the specific facts, an in-product appeal attached to each violation, a structured POA form (three fields: root cause, fix done, prevention, plus document upload), and notice before any permanent ban except for fraud or safety.
- The main complaint about Amazon's appeal process is form-letter rejections. A carrier engine should return a specific reason when an appeal fails and should cap review times (e.g. 2 business days).

### Gaps
- I found no official Amazon statement of appeal review times.
- The "dispute button" and in-dashboard per-violation appeal changes of 2023-2025 were mentioned in the brief. Amazon's help pages confirm appeals are filed from the Account Health page, but I found no dated announcement of specific 2023-2025 UI changes.
- I found nothing on US seller arbitration changes.

## 7. Dashboard UI

### Takeaway
The dashboard has a large colour-coded AHR gauge/bar (green, yellow, red), plus three panels: Customer Service Performance, Policy Compliance (category rows with counts), and Shipping Performance (four metrics with target, current value and window). There is also a Manage your Compliance panel, an AHA badge for enrolled sellers, and "view details / take action / appeal" links on each violation.

### Cited Findings
- Layout per an Amazon moderator: A = Policy Compliance; B = Customer Service Performance (ODR and its 3 components); C = Shipping Performance (4 seller-fulfilled metrics); D = Manage your Compliance (bottom right). — [Seller Forums Atlas_Amazon](https://sellercentral.amazon.com/seller-forums/discussions/t/8a41416f-e1ad-4221-9675-7145d5cc5e28)
- AHR is "a color-coded 0 to 1,000 score". — [The FBA Guys 2026](https://thefbaguys.com/blog/amazon-account-health-rating-explained)
- The AHA enrolment badge sits at the top of the account page. — [Amazon sell blog 2022](https://sell.amazon.com/blog/announcements/seller-account-health-assurance)
- Each outstanding violation shows its severity, so sellers can prioritise. — [About Amazon 2022](https://www.aboutamazon.com/news/small-business/amazon-helps-sellers-manage-their-account-health)
- Path: Seller Central home > Performance > Account Health. — [Amazon help PDF](https://m.media-amazon.com/images/G/09/jpmplegal/G200205250_EN.pdf)

### Inferences
- A good carrier version needs: one big score with a band colour and plain words ("Healthy - no risk"), a "what is hurting you" list sorted by severity with a one-click fix or appeal, per-metric target vs. actual with the window, and a history timeline showing when each item ages out ("drops off on 12 Jun").
- The "ages out on" date is a motivational element that Amazon reportedly does not show clearly. Adding it would answer a frequent seller complaint.

### Gaps
- I could not view a current screenshot, so exact gauge styling (bar vs. dial) and the 2026 layout are unverified.

## 8. Comparable systems (short): eBay, Walmart, Etsy

### Takeaway
eBay evaluates monthly on the 20th over 3 months (more than 400 transactions) or 12 months. Below Standard is a transaction defect rate above 2% or more than 0.3% cases closed without resolution. Top Rated requires a defect rate of 0.5% or less and gives a 10% fee discount. Walmart uses 30/60-day windows with tighter thresholds (99% tracking, 2% cancel) and unsubscribable "performance alarms". Etsy Star Seller is a pure reward badge evaluated monthly over 3 months.

### Cited Findings
- eBay: evaluated on the 20th of each month; the 3-month window applies with more than 400 transactions, otherwise 12 months. Below Standard means defect rate above 2% (counted only if more than 4 different buyers are involved) or cases closed without seller resolution above 0.3% or 2 cases (whichever is higher). Top Rated means defect rate of 0.5% or less, late shipments 3% or less (or 5), tracking uploaded and validated on 95% or more, at least 90 days active, 100 or more transactions and $1,000 or more in US sales over 12 months. Top Rated Plus gets 10% off final value fees. Below Standard leads to lower search placement, selling limits, Promoted Listings blocked, fund holds, higher fees from the 1st of next month, and eventually store downgrade and restrictions on related accounts. — [eBay seller performance policy](https://www.ebay.com/help/policies/selling-policies/seller-performance-policy?id=4347)
- Walmart (US, page updated 4 Dec 2026): Cancellation 2% or less; On-Time Delivery 90% or more; Valid Tracking 99% or more; Seller Response 95% or more within 48h; Negative Feedback 2% or less (60 days); Return Rate 6% or less (9% for resold, 60 days); Item Not Received 2% or less (60 days); Late Shipment 5% or less. Failure "may result in suppression, suspension or termination". Sellers are notified by email and in Seller Center with recommendations, and these notifications cannot be unsubscribed. — [Walmart Marketplace Learn](https://marketplacelearn.walmart.com/guides/Policies&standards/Performance/Seller-performance-standards); [Walmart Performance alarms](https://marketplacelearn.walmart.com/guides/Performance/Performance%20standards/Performance-alarms)
- Etsy Star Seller: 95% or more of first messages answered within 24h; 95% or more of orders dispatched on time with tracking (US); 4.8 or higher average review; at least $300 in sales over the period (sources conflict on a minimum order count, 5 vs 10). Evaluated on the 1st of each month over the prior 3 months, starting 90 days after the first sale. — [Etsy Seller Handbook, 28 Aug 2024](https://www.etsy.com/seller-handbook/article/476775452989); [Etsy help](https://help.etsy.com/hc/articles/29665255990039)

### Inferences
- eBay's rule of "only counts if more than N distinct buyers" is a strong anti-false-positive guard to copy: one hostile broker cannot sink a carrier. The low-volume fallback to a 12-month window protects small carriers.
- eBay and Etsy pair penalties with tangible rewards (fee discount, badge). A carrier engine could link high health to faster pay, lower factoring fees, or access to premium loads.

### Gaps
- I did not verify Walmart's per-metric window for cancel, OTD, VTR and LSR beyond its statement that "generally 30 or 60 days" apply.

## 9. Criticism and Amazon's responses

### Takeaway
Long-running criticism covers opacity (no point formula, vague reasons), automated false positives (including competitor-filed bad-faith complaints), and form-letter appeal rejections. Amazon's responses were the 2019 global terms change (reasons plus 30-day notice for terminations), EU P2B compliance (2020), the AHR itself (2022, giving more visibility), and AHA (2022, human contact within 72 hours before deactivation).

### Cited Findings
- CNBC (20 Jul 2019): after the Bundeskartellamt settlement, sellers and consultants still worried. The 30-day notice helps, but the rest of the language "is vague and gives Amazon wide latitude". Machine-learning flagging produces "false positives", especially from competitors' bad-faith complaints. — [CNBC](https://www.cnbc.com/2019/07/20/amazons-updated-suspension-policy-still-has-sellers-worried.html)
- Business Insider (Sep 2019): some sellers expected a 30-day notice and received none. — [Business Insider NL](https://businessinsider.nl/amazon-sellers-suspended-no-notice-policy-2019-9)
- The 2022 AHR launch was framed as transparency built on seller feedback, and AHA too. — [About Amazon 2022](https://www.aboutamazon.com/news/small-business/amazon-helps-sellers-manage-their-account-health); [Amazon sell blog](https://sell.amazon.com/blog/announcements/seller-account-health-assurance)
- Score-design confusion: healthy sellers see scores like 252/1000 and assume something is wrong. — [Seller Forums](https://sellercentral.amazon.com/seller-forums/discussions/t/690fdcbb97e88d641d2a378f123b9031); [The FBA Guys 2026](https://thefbaguys.com/blog/amazon-account-health-rating-explained)

### Inferences
- Lessons for the carrier engine:
  1. Publish the point table, so carriers know exactly what each violation costs. That removes the opacity complaint and makes the deterrent concrete.
  2. Require distinct-reporter thresholds or staff verification before a complaint counts, against false positives and broker sabotage.
  3. Give specific reasons and a human contact before suspension, except for fraud or safety.
  4. Do not let the score look bad when it is healthy: label bands clearly, or start new carriers at a visibly "healthy" number.

### Gaps
- I found no independent quantitative study of false-positive rates in Amazon enforcement.
- I found no 2024-2026 regulatory actions specific to Amazon seller suspensions. Bundeskartellamt's 2025 action concerns price controls, not suspensions.
