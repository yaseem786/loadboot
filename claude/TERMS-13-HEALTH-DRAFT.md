# Terms §13 (and §9 last sentence) — draft for the Carrier Health Policy

**Status (15 Dec 2026): APPLIED on the branch, in `terms_module.py` (Clauses 9 + 13) — goes live with the Health release.**
Owner decision 15 Dec 2026: no outside lawyer for now ("jb kaam chalny lagy tb hum proper laywer rakhy ge"); Claude did the
review below. **It is not a lawyer's opinion.** When LoadBoot hires counsel, this file + the residual-risk list are the brief.
The sections 1-3 below are the ORIGINAL draft, kept for history; the applied text is in `terms_module.py`.

Why: the Carrier Health Policy (`carrier-health-policy.html`, `health_policy_module.py`) now has real consequences — the server
refuses bookings while an account is Suspended, Deactivated, on a Critical hold, on a verification/compliance hold, or over a
Restricted limit (`app_private.health_gate`, `bl_health_0712`). The Terms still only say "We may suspend or terminate accounts for
material breach, fraud, safety risk or extended inactivity". A carrier who is limited under the policy should be able to point to
the contract and find the policy there, with its notice and appeal rights.

## 1. §13 Term & termination — `terms_module.py` ~L183

**Now (last sentence):**
> We may suspend or terminate accounts for material breach, fraud, safety risk or extended inactivity.

**Proposed (replaces that sentence):**
> We may suspend or terminate accounts for material breach, fraud, safety risk or extended inactivity. For carrier accounts,
> standards, booking limits, suspensions and deactivations follow the published
> <a href="carrier-health-policy.html">Carrier Health Policy</a>, which forms part of these Terms. Under that policy we give
> written notice with the specific reason before a booking limit, suspension or deactivation starts (except a hold for a
> Critical safety, fraud or payment-diversion report, which starts at once and is decided by a person within the time the policy
> states); you may dispute an item and appeal a decision, and a person reviews every appeal. Loads already in transit when a
> limit or suspension starts may be completed and are paid. The policy never charges money fines and never penalises you for
> declining a load. We may change the policy as described in Section 18 (Changes to these Terms), with at least 30 days&rsquo;
> notice before a stricter rule takes effect.

## 2. §9 Acceptable use — `terms_module.py` ~L170 (last sentence)

**Now:**
> We may suspend or remove accounts that put the network at risk, with notice where practicable.

**Proposed:**
> We may suspend or remove accounts that put the network at risk, with notice where practicable; for carriers, as set out in the
> Carrier Health Policy (Section 13).

## 3. Date line — `terms_module.py` L61

`Last updated <b>6 September 2026</b>` → the release day, and add "&middot; Carrier Health Policy incorporated <b>[release day]</b>"
in the same style as the API line. §18 already promises notice before material changes take effect: the release notice email
(policy v1 `notice_from`, `effective_from` = +30 days) is that notice — use one date for both.

## Questions for the lawyer (short list)

1. Incorporation by reference of a policy page we can change with 30 days' notice — enough for carriers in CA / IL / NY?
2. "Brokers see facts, not the item list": is "open to book: no" shown to brokers a statement that needs its own notice?
3. Critical hold starts without notice (fraud, double brokering, payment diversion, violence) — acceptable as worded?
4. Records kept 3 years (policy page) — consistent with the Privacy Policy retention section?
5. Does the carrier agreement (signed in onboarding) need the same sentence, or does the Terms reference cover it?


---

## Claude's review (15 Dec 2026) — what changed from the draft, and why

**Applied text:** `terms_module.py` Clause 13 second paragraph + Clause 9 last sentence + stamp line. Dates are two constants at
the top of the file, `HEALTH_NOTICE` / `HEALTH_EFFECTIVE`: fill them on release day (= policy v1 `notice_from` / `effective_from`).
While empty the paragraph says "takes effect 30 days after we notify you of it" and "Last updated" stays 6 September 2026.

Fixes against the draft:
1. **Holds.** The draft said only a Critical hold starts without notice. But compliance holds (insurance/authority lapsed) and
   verification holds (bank/contact change) also start at once (`health_gate`). The contract must not promise notice we do not
   give, so the clause now names both kinds, says we tell the reason when they start, and that holds cost no points.
2. **No retroactive rules.** Added "a stricter rule applies only to what happens after it takes effect".
3. **The paragraph itself gets 30 days' notice** (Clause 18 promises notice before a material change) - it says when it starts.
4. **"A person approves each one"** for restriction, suspension, deactivation - true in `cc_health_action` (staff-only RPC).
5. **Policy page FAQ fixed** - "Can LoadBoot suspend me without warning?" said the only immediate hold is a Critical report; it
   now names compliance/verification holds too, so the page and the Terms say the same thing.

Answers to the five questions (my reasoning, not legal advice):
1. *Incorporation by reference, CA/IL/NY.* Reasonable: the policy is a public page, linked from the clause, carriers accept the
   Terms by clickwrap at sign-up, changes get email + portal notice 30 days ahead, and the carrier can leave at any time with no
   fee. The parts courts dislike (surprise, one-sided unilateral change, penalties) are absent: no fines, no retroactivity.
2. *"Open to book: no" to brokers.* Low risk: it is a true fact, with no reason given; truth is the main defence. Keep brokers
   on facts only (current `carrier_broker_facts`): never the rating, items or notes.
3. *Critical hold without notice.* Acceptable as worded: it is a hold, not a penalty; the reason is given at once, 72 h to
   respond, a person decides within 2 business days, and it is lifted with the item removed if not upheld.
4. *3-year records.* Consistent: Privacy Policy keeps transport records 3 years from delivery, fraud records 5 years.
5. *Dispatch Service Agreement.* Its §17 already says "This Agreement plus platform-published policies form the entire
   agreement", so the Health Policy is inside the DSA too. No re-sign needed for this release.

**Residual risks for the future lawyer (not fixed here, owner decision needed):**
- **FIXED 15 Dec 2026 (owner: implement): two different dispute forums.** Terms §17 = Texas courts + jury waiver; DSA §15 = AAA
  arbitration in Dallas County. Terms §17 now has a second paragraph: a carrier with a signed DSA goes to the DSA's arbitration for
  every dispute (DSA or Terms), after the 30-day informal step; courts only to compel arbitration or confirm/enforce/set aside an
  award. Deliberately NOT added: a general "signed agreement wins every conflict" line - it would let DSA §17 (amendments need
  both parties' consent) override the policy-by-notice route. Still open for a lawyer: Terms §15 cap (6 months of fees) vs DSA
  §15 cap (3 months); a small-claims carve-out; AAA cost rules for a one-truck carrier.
- DSA §17 says amendments need both parties' written consent, while the policy can change by notice. Covered today because the
  DSA names "platform-published policies"; a lawyer may want the DSA to say "as published from time to time".
- California AB5-style "control" argument: the rating scores outcomes (on time, documents, claims), never how a carrier drives,
  and declining loads is never penalised - keep it that way. My guess, not checked law: FCRA does not apply because these are
  business-to-business facts about motor carriers; a lawyer should confirm for one-truck owner-operators.
