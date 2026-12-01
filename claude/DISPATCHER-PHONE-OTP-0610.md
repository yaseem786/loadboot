# Dispatcher phone verification by WhatsApp code — bl_disp_0610

Owner decision 15 Nov 2026: a dispatcher's phone must be a WhatsApp number he proved he holds.

## Channel
WhatsApp **authentication** template `dispatcher_phone_code` from the one LoadBoot number. Not utility, not marketing:
Meta's rule is "Only authentication templates can be used to send a one-time passcode". Not SMS: 85% of dispatchers
are outside the US.

## Rules (all in Postgres)
| | |
|---|---|
| Code | 6 digits, only the sha256 is stored, 10 minutes, one live code at a time |
| Wrong tries | 5, then locked for 1 hour |
| Sends | 60 s apart, 3 per hour, 6 per day per person and per number |
| Number format | must start with `+` (or `00`) and the country code |
| Verified means | verified number == number on file (`disp_phone_key`), so changing the number un-verifies by itself |

## Pieces
- Tables: `app_private.dispatcher_phone_config` (the switch), `dispatcher_phone_codes`, `dispatcher_phone_verified`.
- `public.svc_dispatcher_phone_start` / `svc_dispatcher_phone_sent` — **service_role only**. The code is returned to the
  edge function and to nobody else; it is never in the browser, an outbox, a WhatsApp thread or a log.
- Edge function `dispatcher-phone-otp` (verify_jwt = true) — identifies the caller from his own token, sends through Telnyx.
- `public.dispatcher_phone_code(code)`, `public.dispatcher_phone_status(phone)` — the signed-in person.
- `public.cc_dispatcher_phone`, `cc_dispatcher_phone_verify` (staff fallback, reason required, audited),
  `cc_dispatcher_phone_config` (the switch) — staff.
- `dispatcher_apply` gate: a first submit is refused (`need_phone_verify`) while the number is not verified.
- UI: `app/shared/ui/dispatcherPhoneVerify.js` — box under the phone field in the application; banner (grace) and lock
  screen (after the deadline) in the agent portal. CC → Dispatcher 360 → "Phone verification" card + Settings.
- `telnyx-wa-templates`: an AUTHENTICATION template is submitted with the copy-code button Meta requires.

## Switching it on (in this order)
1. CC → WhatsApp templates → submit `dispatcher_phone_code`; wait for Meta to approve.
2. Dispatcher 360 → Phone verification → Settings → "Switch code sending ON". Test with your own number.
3. (Optional) Settings → "Call me instead" ON — only after the Retell international-calling check (see 0611 below).
4. Settings → "Make verification mandatory". New applications need a verified number at once; existing dispatchers
   get 7 days (banner), then the portal asks at sign-in.

## "Call me instead" — bl_disp_0611 (owner decision, 1 Dec 2026)
WhatsApp stays the main route. When the message does not arrive, the person can ask for a call: Riley's verification
agent rings the number and reads a 6-digit code — the same mechanism as a carrier's phone check
(`carrier_phone_call`), but for any country.

- **One set of rules for both routes.** The rules that lived in `svc_dispatcher_phone_start` moved to
  `app_private.dispatcher_phone_prepare(user, phone, channel)` (no grant to anon/authenticated). The limits are shared:
  a call counts against the same 60 s gap, 3 per hour, 6 per day, and there is still only one live code.
- `public.dispatcher_phone_call(phone)` — the signed-in person. The code never leaves Postgres on this route: it goes
  from `dispatcher_phone_prepare` straight into `app_private.retell_dial_verify`; the browser gets the masked number only.
  The call is filed in `lc_calls` (`topic = verification`, `contact_role = dispatcher`, `source = verify`).
- Own switch: `dispatcher_phone_config.call_enabled` (OFF). It only counts while `enabled` is on, and the call also
  needs `retell_config.api_key` + `verify_agent_id`. CC → Dispatcher 360 → Phone verification → Settings.
- Columns: `dispatcher_phone_codes.channel` (`whatsapp` | `call`) and `call_id`; `dispatcher_phone_verified.method`
  gains `voice_code`. CC shows the route of each code; the audit line says which route verified the number.
- UI: the "Call me instead" link appears in the verify box only when `dispatcher_phone_status.call_enabled` is true.
- **Before switching it on:** confirm in Retell that the line may call internationally and what it costs per minute —
  most dispatchers are outside the US, and every call is paid.

## Production status (1 Dec 2026, after the first real send)
- `bl_disp_0610` then `bl_disp_0611` applied on prod. Every function is byte-identical to staging except a trailing
  comment in `svc_dispatcher_phone_sent`. Anon-executable SECURITY DEFINER surface unchanged: 36, same names.
- Edge functions, same source on staging and prod: `dispatcher-phone-otp` **v2** (prod v2, staging v2) and
  `telnyx-wa-templates` without the diagnostic block (prod v11, staging v7). The version numbers differ between the
  two projects, and so does `ezbr_sha256` even for identical source - compare the source, not the hash.
- Prod state: `enabled = true` (sending ON), `enforce_apply = false`, `call_enabled = false`. Template
  `dispatcher_phone_code` is **approved** by Meta.
- **Owner steps left:** Retell international-calling check -> "Call me instead" ON -> "Make verification mandatory".
  55 existing dispatchers have a number without a country code; they will have to re-enter it to verify.

## What the rollout taught us (1 Dec 2026)
- **Meta business verification comes first.** Meta refused the AUTHENTICATION template (code 10 / subcode 2388185)
  while the business was unverified; utility templates had been accepted on the same WABA, so nothing pointed at it.
  Once the business was verified the same submit was approved. `telnyx-wa-templates` logged the WABA's state on every
  sync while this was being found (commit 40683d5); that block is removed again.
- **An AUTHENTICATION template's body carries no text.** Meta writes it; we send
  `{ type: "BODY", add_security_recommendation: true }` plus the copy-code button. Sending `text` is refused.
- **CORS.** The first real send died at the preflight: OPTIONS 200, then no POST. supabase-js asks for more headers
  than the fixed allow-list had. v2 answers the preflight with the headers the browser asked for.
- **The test.** One real code to a real WhatsApp number on prod: `send_status = sent`, `send_error` empty - Telnyx
  accepted the copy-code **button** shape on the first request, so the body-only fallback did not run. Code typed in
  about 70 seconds later, `dispatcher_phone_verified.method = whatsapp_code`, zero wrong tries.
- **Form.** The number is entered as a country-code list (`app/shared/ui/dialCodes.js`) plus the local number, so the
  person never types `+`. The application also asks the city (Pakistan list) and "Lahore on-site"
  (`skills.onsite_lahore`); both show in CC -> Dispatcher 360.

## Known limits
- The lock for existing dispatchers is a portal screen, not a server-side block on every dispatcher RPC.
- Delivery receipts are not tracked for the code message; a number without WhatsApp simply never gets it
  (the person can resend or staff can mark it verified).
- Telnyx documents no copy-code button example for sending. The function sends Meta's shape and, if Telnyx refuses
  it, sends once more with the body only. The first real send (1 Dec 2026) went through with the button, so the
  fallback is untested in production - it stays as a guard.
