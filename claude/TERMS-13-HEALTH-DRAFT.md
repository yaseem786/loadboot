# Terms §13 (and §9 last sentence) — draft for the Carrier Health Policy

**Status: DRAFT ONLY. Not in `terms_module.py`.** It is the contract: the owner decides, and a transportation lawyer reviews
it (report decision 11 — same review as Phase 5) before it goes live. Nothing below is legal advice; it is a starting text.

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
