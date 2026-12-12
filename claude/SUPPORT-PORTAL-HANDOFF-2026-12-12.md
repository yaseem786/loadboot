# Call Support Portal — handoff (12 Dec 2026, ~18:40 UTC)

Written for a fresh Claude session that has seen none of this project. Read `CLAUDE.md` in the repo root first: it is
the owner's standing policy. The owner is Muhammad Yaseen (GitHub `yaseem786`). He writes Roman Urdu mixed with
English; answer the same way, in plain words, and say what you checked and what you only assumed.

## 1. What this is
A **Call Support Portal** for staff call agents at `/app/staff/` (repo `yaseem786/loadboot`). Agents answer the main
phone line in their browser; **Riley** (an AI phone agent that lives in Retell, not in this repo) takes every call
agents cannot. Everything agents may do is controlled from the Command Center (CC) → Team → **Support line**.
Stack: static JS front end (no framework, `el()/mount()` helpers in `app/shared/ui/dom.js`), Supabase Postgres
(all logic in SQL functions, `app_private` schema + `public` RPCs), Supabase edge functions (Deno), Telnyx Call
Control for the phone, Netlify deploy previews per PR.

## 2. Owner's decisions and standing rules (do not re-ask)
- **STAGING ONLY.** Nothing goes to production and nothing is merged without his explicit yes for that step.
- **One piece at a time: inbound first.** Do not start outbound / dialing callbacks until he says he is satisfied with inbound.
- Routing: **agents first, the rest to Riley** (decided 12 Dec, replaces an older "Riley first").
- **No phone number is ever shown to an agent**, for anyone. Names + registration role only. Numbers live in CC.
- Agents may play **only** Riley's recording tied to their own callback or live call, behind a CC switch (default off), every play audited.
- The word **"Claude" must not appear anywhere in the portal** (use "AI Brain" if needed).
- Portal uses the **CC theme**. Agents have **no settings**; control is only in CC.
- New caller → a form first (name, email, best number, who they are), then the script. Account pull is read-only, status only.
- He wants a real staging link he can log in to, not mock-ups.
- Every CC popup uses `openDrawer()` (CLAUDE.md §8). Every new `public` function must `revoke ... from public, anon`
  and the anon-executable SECURITY DEFINER surface must be re-checked by NAME after each migration (CLAUDE.md §4):
  staging = 35, prod = 36.
- CLAUDE.md §0 says "all work on main", but this project has been working on thread branches + draft PRs with his
  knowledge, because nothing may reach prod yet. Keep doing that until he says merge.

## 3. Branches and PRs (all DRAFT, base `main`, each contains the previous one)
| PR | Branch | What |
|---|---|---|
| 203 | `claude/project-thread-iya47o` | Portal shell, inbound screen, My day dashboard, Riley card, new caller form, account pull, recordings switch |
| 204 | `claude/project-thread-7hhs5s` | Real Telnyx call wiring (browser phone) on top of 203 |
| **205** | `claude/project-thread-6k8lc3` | **This work**: queue, duty hours, live connection, cards as drawer tabs. On top of 204. Continue here. |

Staging preview of 205: https://deploy-preview-205--loadboot.netlify.app/app/staff/ and
https://deploy-preview-205--loadboot.netlify.app/app/command-center/#/support-line

## 4. Migrations (all applied to STAGING only; NONE on prod)
Supabase staging project id: `snslhvmkjusozgjelghi`. Prod apply order when he says yes: 0660, 0661, 0662, 0663, 0664, 0665.
- `bl_sp_0660_support_portal_inbound.sql` — tables `app_private.sp_config / sp_agents / sp_calls / sp_scripts`, role `call_support`, RPCs `sp_bootstrap`, `sp_state_set`, `sp_call_answer/hangup/save/submit`, `sp_callback_set`, `sp_test_call`, `cc_sp_overview`, `cc_sp_config_set`, `cc_sp_agent_set`.
- `bl_sp_0661_support_portal_real_calls.sql` — `sp_config.real_calls` (master switch) + `line_number`, agent SIP credential columns, `sp_hook_new / sp_hook_action / sp_hook_step`, two anchor patches in `public.dialer_hook_event`.
- `bl_sp_0662` call detail (`sp_call_detail`), `bl_sp_0663` accounts (`sp_account_lookup`, numbers stripped in `sp_call_json`), `bl_sp_0664` recordings (`sp_recording_get`, `sp_config.agent_recordings`).
- **`bl_sp_0665_support_portal_queue.sql` (this work)** — see §5. Anon surface on staging after apply: 35, same names (md5 of the sorted name list unchanged).

Note: several functions are patched by **anchor replace on the live definition** (`pg_get_functiondef` → `replace` → `execute`) because prod and staging bodies differ. Follow that pattern; never retype a prod function.
Note: the Supabase MCP runs one `execute_sql` as one transaction. Tests are written as a `DO` block that ends in `RAISE EXCEPTION 'RESULT %'` so everything rolls back.

## 5. What bl_sp_0665 + PR 205 built
**Queue ("Waiting with Riley").** A caller nobody could answer goes to Riley (`sp_calls.status='riley'`). When the
caller asks for a person, `public.sp_human_request(jsonb)` (service_role only) marks `wants_human_at`, sets
`queue_state='waiting'` and runs `app_private.sp_queue_run()`: oldest waiting caller is offered to a free agent
(`status='ringing'`, `queue_state='offered'`), whose portal rings with "Handover from Riley". Nothing on the phone
moves until the agent presses Answer. Unanswered offer → back to `waiting` (`sp_tick`). Agent answers →
`queue_state='taken'`, `handled_by='agent'`, Riley's open callback is cleared (trigger `sp_calls_queue_answer`).
`sp_human_request` returns `state` (`ringing_agent | waiting | waiting_long | closed | callback | off`) and a
sentence `say` for Riley.

**Taking the call on the phone (real calls).** Portal Answer → edge function `sp-queue` (deployed to staging, v1,
verify_jwt true) → `public.sp_queue_take(call, user)` (service_role only) → Telnyx `transfer` of the caller's leg to
the agent's SIP with client_state `q:<dialer call id>`. `app_private.dial_b64uuid` now parses leg `q`;
`dialer_hook_event` treats a `q` hang-up like `b` (never closes the call record); `sp_hook_step` handles
`call.answered q` (on_call + start recording) and `call.hangup q` (re-route). Telnyx refusal → `sp_queue_take_failed`
puts the caller back in the queue, still with Riley.

**Duty hours.** `sp_config.duty_enforce / duty_tz / duty_days / duty_start / duty_end / queue_wait_secs`,
`app_private.sp_duty_open()`, `sp_duty_text()`. **Off by default** (placeholder Mon–Fri 9:00–18:00 Central: the owner
has NOT given his real hours). When enforced and closed: `sp_route` sends every call to Riley (reason "Outside duty
hours"), and `sp_human_request` answers `closed` with the hours. CC: `public.cc_sp_duty_set(jsonb)` (audited) and a
"Duty hours and the queue" block in `app/command-center/views/supportLine.js`.

**Live connection.** Triggers on `sp_calls` / `sp_agents` / `sp_config` call `app_private.sp_poke()` →
`realtime.send({at}, 'poke', 'sp:live', false)` (public topic, no data in it; same pattern as `partners:live`).
`app/staff/live.js` subscribes and re-reads `sp_bootstrap` at once. The poll stays as the heartbeat (6 s when live,
2.5 s when the socket is down) because `sp_tick` (ring timers, seats) runs on each `sp_bootstrap`.

**Cards as drawer tabs.** `app/staff/dock.js`: every detail card (Caller, Account, Already said, Riley call, my own
call) opens as a tab in one right-hand drawer. Max 4 (the one looked at longest ago makes room), switch, close,
widen, minimise (Esc) to a strip under the header, restore by pill. On answer the call's cards open by themselves,
Riley's card in front when she has spoken to the caller. On screens under 1280px they start minimised. The row
"Cards" above the script reopens any of them.

**Edge function `sp-riley`** (in the repo, NOT deployed): Riley's `request_human` door. Verifies Retell's signature
or the inbound URL token (same as `retell-inbound-hook`), then calls `sp_human_request`.

**Staging test button.** "Caller with Riley asks for a person" (`public.sp_test_queue_call`) in the yellow
"Test the line" box.

## 6. The three inbound scenarios he asked for, and where each stands
1. **Brand new caller, nothing on file** → rings a free seated agent → not answered → Riley. Riley offers a callback
   or keeps talking; the moment the caller wants a person the queue keeps looking and rings the next free agent, who
   takes the call. **Portal/routing side: built and tested with test calls. Riley side: NOT done** (needs §8 step 2).
2. **Caller who already spoke to Riley** → the agent sees Riley's full card. **Built**: the Riley tab opens in front on answer.
3. **Existing account holder, off hours** → Riley answers; asked for an agent she says the duty hours. **Routing and
   the sentence are built** (`state: closed`); Riley only says it once §8 step 2 is done, and the owner must set real hours.

## 7. What was checked, and what was not
Checked on 12 Dec:
- Rolled-back SQL test on staging, all passed: queue offer, answer, two callers waiting in order, offer timeout,
  duty closed, and a full synthetic Telnyx event run (call → Riley → wants human → take → Riley leg hang-up ignored →
  agent leg answered → caller hang-up → wrap-up; and a failed take re-routed).
- Headless Chromium on the PR 205 preview, signed in as the test agent: Live chip, Ready, phone connected, test
  call rings, Answer opens 4 tabs, switch, close, reopen, widen, minimise, restore, finish; queue test rings as
  "Handover from Riley", answer shows "Handed over by Riley" + Riley tab; a caller waits while the agent is Away
  and rings when the agent goes Ready; phone-size view. 27 realtime pokes seen on the socket. No app errors
  (only the known Google Fonts CSP line and Netlify's own preview widget).

NOT checked:
- **No real phone call has ever been placed** through the portal (not for 204, not for 205). Telnyx `transfer` on a
  leg already bridged to Riley is from the docs + code, unproven. What Telnyx does to Riley's leg is unknown.
- CC duty-hours block in a browser (no CC login was available to the session). `cc_sp_duty_set` was not called from the UI.
- `sp-riley` end to end (not deployed, Riley not configured).
- The 5th-tab rule in the real page (only the code path).

## 8. Exact next steps (in order)
1. Ask the owner to open the 205 preview, sign in, press Ready, try "Caller Riley spoke to" and "Caller with Riley
   asks for a person", and say what he wants changed in the drawer/tabs design. Also open CC → Support line and set
   his real duty hours.
2. **Riley (Retell) — needs his explicit yes first, because the same Riley may answer live production callers.**
   Deploy `sp-riley` (verify_jwt false) to the environment being tested, then in Retell add a custom function
   `request_human` (POST to `<supabase url>/functions/v1/sp-riley?t=<inbound token>`, no parameters) and prompt lines:
   "When the caller asks for a person/agent/human, call request_human and say what `say` tells you. If state is
   waiting, keep helping and call it again when the caller asks again. Never invent duty hours; use `hours`."
   Check which Retell agent/number staging uses before touching anything.
3. **Real call test on staging.** Staging support line is `sp_config.line_number = +14695272754` (Dallas 469). It is
   unknown whether that number still points at the staging `telnyx-hook` (last staging webhook was 20 Sep). Prod main
   line is +1 (815) 365-1168 and only reaches prod. Test: direct call to an agent; no-answer → Riley; then the
   Riley → agent handover. Watch `app_private.dialer_webhook_log`.
4. Still not built: Riley's real note linked to the callback row (`lc_calls` ↔ `sp_calls` is matched by number + time
   window only), script editor in CC, caller verification beyond "confirm name + company", a supervisor view.
5. Go-live on prod (only on his yes): apply 0660→0665 in order, deploy `telnyx-token`, `sp-queue`, `sp-riley`, merge,
   add agents in CC, flip "Real phone calls reach the portal". Re-check the anon surface names (36).

## 9. How to test on staging
Portal link above. Test agent: `delivered+lb-staff-0499@resend.dev` ("Sara Malik", a staging-only test account; ask
the owner for the password, it is not written in this file). Owner's own login: `owner@lb.test`. Press **Ready for
calls**, then use the yellow **Test the line** box (shown only where `sp_config.test_calls` is true, i.e. staging).
Test callers use fake 555 numbers set in `sp_config.test_numbers`. Staging config now: enabled, real_calls on,
2 seats, ring 20 s, recordings off, duty hours not enforced.

## 10. Files
`app/staff/` (index.html, app.js, staff.css, phone.js, dock.js, live.js) · `app/command-center/views/supportLine.js`
· `app/shared/api.js` (ccSp*) · `supabase/functions/` (telnyx-hook, telnyx-token, sp-queue, sp-riley,
retell-inbound-hook) · `migrations/bl_sp_066*.sql`.
