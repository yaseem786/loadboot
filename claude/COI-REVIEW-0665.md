# bl_comp_0665 — one COI review drawer in CC Carrier 360 (14 Dec 2026)

Plan: "Insurance verification plan" artifact, step 1 of 3. **Staging: applied. Prod: applied 14 Dec 2026** (with 0666 + 0667; record in `INSURANCE-CARD-0667.md` → Prod rollout).

## What
- CC → Carrier 360 → Onboarding & compliance → COI row → **🛡 Review** opens `views/coiReview.js` (openDrawer lg):
  1. Certificate check: holder / $1M auto / $100k cargo / insured name vs our name / expiry / PDF edit check (AI fields)
     + FMCSA filing panel (`carrier_insurance_filings`, bl_comp_0664 — amounts only, no insurer/policy no.).
  2. Coverage: Any auto / Scheduled (AI pick tagged), VIN chips, paste → "Pull VINs"; "Came from"; agent-copy switch
     (ON always; can be turned off only when came-from = agent AND the edit check is clean — server enforces too).
  3. Decision: Approve (expiry required) / Reject (reason required) + "What the carrier gets".
  One button → `public.cc_coi_review_save(...)`: link doc → coverage + VINs + provenance → `cc_set_compliance` →
  agent-copy request (one mail, decision mail muted) → audit `compliance.coi_review`.
- Other requirements (hazmat COI etc.) keep the old Verify drawer.

## Fixed
- `cc_compliance_approve_agent_copy` now runs `coi_ingest_from_document` (VINs were lost on that path).
- `trg_coi_approved_add_truck` no longer reads `lb.compdec_mute` ("add your truck" notice was muted on that path).
- `coi_ingest_from_document` uses new `app_private.coi_ai_read`: AI `coverage_basis` first, then VINs, then wording.

## Proof (staging, Golden Test Carrier efc5a051, all rolled back)
read: scheduled+0 VIN → scheduled / "any auto" → any_auto / broken-up VINs → 2 read · skip agent copy from carrier →
refused · reject w/o note → refused · bad VIN → refused · approve → valid, due +14d, truck notice 1, doc approved ·
from agent + 1 VIN → no agent copy, not pending · reject ok · old path → coverage ingested (ai).
Anon SECDEF staging 35, names md5 9b7ea66f… unchanged. Prod functions replaced here had md5 = staging before.

## Not yet
- Agent-copy mail still old hand-made HTML and has no VIN line (step 3 of the plan rewrites `document.agent_copy.request`).
- When the agent copy is skipped and VINs are still needed, the old `document.coi_vins.request` mail goes too (until step 3).
