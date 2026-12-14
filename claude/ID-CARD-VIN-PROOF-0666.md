# bl_comp_0666 — insurance ID cards as VIN proof (14 Dec 2026)

Plan: "Insurance verification plan" artifact, step 2 of 3. **Staging: applied (migration + doc-precheck v9, staging fn
version 27). Prod: applied 14 Dec 2026 + doc-precheck v9 = prod fn version 19 (verify_jwt on).**

## What
- New document type **`insurance_id_card`** (no compliance-requirement row: it is proof for the approved COI).
  `protect_document_insert` lets carriers insert it.
- **doc-precheck v9**: checklist for ID cards / vehicle schedules; every verdict's `fields` now also carries
  `policy_number`, `effective_date`, `vins[]` (COI too). VINs cleaned to 17 chars, no I/O/Q.
- **Carrier popup** (web `app/carrier/id-card-popup.js`, native `mobile/src/screens/dash/id-card-sheet.tsx`, same words):
  type preset, several files, each read by AI on add ("VIN 1XKYD49X…4821 · Progressive · ✓ read"), "Send for review".
  Opened from the "Insurance approved — send us your vehicle list" banner (web + native) and from the link
  `#documents/id-cards` (web `lbOpenIdCards` in `lbRunDeepLink`; native `useDeepLink('documents')`).
- **CC → Carrier 360 → "VIN proof"** (`views/vinProof.js`): each card, VINs read, Truck # if in fleet, on-coverage,
  "Matches COI / Different policy / Policy not read"; **Add N VINs to coverage** (optional typed VINs replace the AI
  list) or **Ask again** (reason → card rejected + carrier bell → popup). Hidden when nothing to show.
- CC Documents queue: type shows "🪪 VIN proof"; the drawer offers no plain Approve for this type (it would approve with
  no VIN on file) and points to Carrier 360.

## DB (migration `20261214230000_bl_comp_0666_insurance_id_card.sql`)
`app_private.vin_proof_policy_match`, `app_private.vin_proof_rows`, `public.cc_vin_proof_list`,
`public.cc_vin_proof_add`, `public.cc_vin_proof_ask_again` (bells `compliance.vins_added`,
`compliance.vin_proof_again`, in-app only; audit `compliance.vin_proof_add` / `compliance.vin_proof_again`).
Policy match: both policy numbers (≥5 chars, alnum) equal → same / differ → different; else insurer's first real word.

## Proof (staging, Golden Test Carrier efc5a051, rolled back)
carrier inserts insurance_id_card ✓, unknown type refused · list: same/different/unknown read right · different policy
refused · no VIN refused · bad VIN refused · add → 2 added, pending false, doc approved, 1 bell · re-add → 0 · state
covered / not_covered · ask-again without reason refused · ask-again → rejected + bell `#documents/id-cards` · add after
reject refused · carrier cannot call cc_vin_proof_list. Anon SECDEF staging **35, md5 9b7ea66f… unchanged**.
UI: CC card and web popup rendered with mock data (screenshots in session). **Not tested live:** the Gemini read of a real
ID card (needs a signed-in carrier upload on staging) and the native sheet on a phone.

## Prod notes
- Prod `protect_document_insert` md5 `547f2a74…` ≠ staging's old `6cc37276…` — only one comment line differs (logic
  identical), so the 0666 body is safe for prod. Re-check md5 before applying.
- doc-precheck v9 must be deployed to prod with the migration (the popup sends `doc_type: insurance_id_card`; v8 treats
  it as "other").

## Not yet (step 3)
One Insurance card on the dashboard (states A/B/C) replacing the banner; agent-copy mail rewritten with the VIN ask.
