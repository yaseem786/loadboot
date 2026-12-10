-- bl_sec_0645 — live chat: the "page" a visitor sends is cleaned before it is stored (10 Dec 2026).
--
-- Found in the 10 Dec front-end audit: public.lc_start (anon-callable) stored p_page as left(v_page, 200) with no
-- cleaning, and the Command Center chat view printed it as HTML while the visitor was online. Anyone could start a
-- chat with markup in p_page and have it run inside a staff member's Command Center session. No such row existed on
-- prod on 10 Dec (0 of all conversations had <, >, " or & in page). The view is fixed in the same commit
-- (liveChatV3.js prints it as text; links only accept a same-site path). This is the second lock, at the door:
-- page keeps only the characters a path can have. Anything else is dropped.
--
-- Anchor patch (CLAUDE.md §3): one string in the live function is replaced; the rest is untouched, so the two
-- databases keep their own bodies. Signature, owner, ACL and the anon surface (36 prod / 35 staging) do not change.
do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('public.lc_start(text,text,text,text,text,text)'::regprocedure) into v_def;
  if position('regexp_replace(v_page' in v_def) > 0 then raise notice 'bl_sec_0645: already applied'; return; end if;
  if (length(v_def) - length(replace(v_def, 'left(v_page, 200)', ''))) / length('left(v_page, 200)') <> 1 then
    raise exception 'bl_sec_0645: anchor left(v_page, 200) not found exactly once in lc_start';
  end if;
  v_new := replace(v_def, 'left(v_page, 200)',
                   'left(regexp_replace(coalesce(v_page, ''''), ''[^A-Za-z0-9/_.~%?=&#+-]'', '''', ''g''), 200)');
  execute v_new;
end $$;

-- Old rows: none had markup on prod; clean any that do (staging test data), same rule.
update app_private.lc_conversations
   set page = left(regexp_replace(page, '[^A-Za-z0-9/_.~%?=&#+-]', '', 'g'), 200)
 where page ~ '[^A-Za-z0-9/_.~%?=&#+-]';
