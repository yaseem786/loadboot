# bl_comp_0667 — the ONE Insurance card + agent-copy mail with the VIN ask (14 Dec 2026)

Plan: "Insurance verification plan" artifact, step 3 of 3. **Staging: applied. Prod: NOT applied** (0665 + 0666 + 0667
go to prod together; doc-precheck v9 with them).

## What
- **Carrier dashboard card** (web `app/carrier/coi-trucks-banner.js`, native `mobile/src/screens/dash/coi-banner.tsx`,
  same words) replaces the "Insurance approved — send us your vehicle list" banner:
  - **A** agent copy + VINs owed: "Insurance approved · 2 things to finish · by Dec 28", days pill, due bar,
    rows "Agent emails hello@loadboot.com" + "Truck VINs (Upload →)", buttons **Copy message for my agent** /
    **Upload insurance ID cards**. ID cards already sent → "2 ID cards sent — we are checking them (Add more →)".
  - **B** one thing owed (VINs done → "2 trucks covered ✓"; or COI came from the agent → "Certificate received ✓").
  - While anything is owed: always shown, **no ✕**.
  - **C** nothing owed: one strip "✓ Insurance verified · N trucks covered · Post → · ✕" (+ FMCSA power-unit gap line
    and "Upload updated certificate"). Old rule: hides 2 days after first seen / on ✕. An agent copy received in the
    last 2 days gives it a fresh key, so C shows once after that.
  - After the ID-card popup sends, the card reloads (web `openIdCards(refresh)`, native `onDone`).
- **Mails** `document.agent_copy.request / .reminder / .hold` rebuilt on `email_kit` (no hand HTML, no contact line).
  VINs owed → same mail asks for the vehicle schedule, warning card "Truck VINs are still needed", CTA
  **Upload ID cards now** → `#documents/id-cards`. Subject for COI: "Insurance approved ✓ — 2 things to finish by …".
  Bell opens `#documents/id-cards` (VINs owed) or `#dashboard`; hold → `#documents`.
- `cc_coi_request_vins` (staff "Request VIN schedule" and the from-agent approve path): link + bell now open the popup.

## DB (`supabase/migrations/20261214235500_bl_comp_0667_insurance_card.sql`)
- NEW `app_private.agent_copy_msg(org)` — the text the carrier forwards; ONE source for the mail's quote box and the
  card's copy button (adds the vehicle-schedule line while VINs are owed). Revoked from public/anon/authenticated.
- `app_private.email_kit` + **`quote` block** `{title, text}` (dashed box, new lines → `<br>`). Additive anchor patch.
- `carrier_coi_trucks_banner()` + `owed`, `can_dismiss`, `agent_copy{pending,due,days_left,total_days,agent | received_at}`,
  `id_cards_in_review`, `agent_msg`.
- `agent_copy_mail` rewritten (full body in the file). `cc_coi_request_vins` anchor patch (4 strings).
- Catalog rows re-described for the three agent-copy keys + `document.coi_vins.request` (kept for the no-agent-copy path).
- Staging got the file + `bl_comp_0667b` (the `v_short` subject fix, already folded into the file). Prod: apply the file only.

## Proof (staging, Golden Test Carrier efc5a051, all rolled back)
card: A owed 2, shown, ✕ ignored (dismiss → still shown) · agent_msg has schedule line · B (scheduled + 1 VIN) owed 1,
no schedule line · C key `…:ac…`, can_dismiss, dismiss → hidden · from-agent + no VINs → owed 1, no agent_msg.
mail (sys_email stubbed in the same rolled-back tx, nothing sent): request (VINs) / reminder / hold / request (any auto)
built, 4 bells. Preview rendered through `tools/email-preview` (real shell). Web card rendered with mock data for all
states. Anon SECDEF staging **35, names md5 9b7ea66f… unchanged**.
Staging md5 after: banner `08c17ae1…`, agent_copy_mail `704da928…`, email_kit `426b4b52…`, cc_coi_request_vins
`f0d640f7…`, agent_copy_msg `4f59d32d…` — prod must read the same after the file.

## Prod checklist (with 0665 + 0666)
md5 before (prod = staging before 0667): banner `2a71164b…`, agent_copy_mail `24ba74b8…`, email_kit `26e20e77…`,
cc_coi_request_vins `7927a2d8…`. Then the 0665/0666 list from those docs. After: md5s above + anon 36 `948a3af9…`.

## Not tested live
Native card on a phone (syntax-checked only; no node_modules here for tsc). Clipboard copy on a real browser/phone.
