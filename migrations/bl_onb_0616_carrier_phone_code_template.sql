-- bl_onb_0616 — WhatsApp one-time-code template for CARRIERS, as a draft (1 Dec 2026)
--
-- Owner, 1 Dec 2026: "carrier k leeya bna do whatsapp template, mn submit kar don ga". A carrier's phone is checked
-- by a call today (carrier_phone_call, bl_onb_0490); a WhatsApp code will be the second option. Meta has to approve
-- the template first, so this migration only files the DRAFT. The owner submits it from CC → WhatsApp templates;
-- the sender and the carrier-side screen are built after Meta approves it.
-- Same shape as dispatcher_phone_code (bl_disp_0610): AUTHENTICATION category, Meta writes the body, one copy-code
-- button (telnyx-wa-templates adds both on submit). A separate template on purpose: the two audiences can then be
-- paused, measured and worded apart.
-- No function, no e-mail; anon surface unchanged.
-- Rollback: delete from app_private.wa_templates where name = 'carrier_phone_code' and status = 'draft';

insert into app_private.wa_templates (name, category, language, body, variables, var_labels, status, note, example_vars, hidden_from_dispatcher)
values ('carrier_phone_code', 'authentication', 'en_US',
        '{{1}} is your verification code. For your security, do not share this code.', 1, '["Code"]'::jsonb, 'draft',
        'bl_onb_0616 - one-time code that verifies a carrier''s WhatsApp number (second option next to the verification call). AUTHENTICATION category. Not wired to a sender yet: submit it to Meta first.',
        '["123456"]'::jsonb, true)
on conflict (name) do nothing;
