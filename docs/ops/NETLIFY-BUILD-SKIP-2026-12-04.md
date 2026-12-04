# Netlify build skip — 4 Dec 2026

**What happened.** On 4 Dec 2026, around 00:45 UTC, the Netlify team (Personal plan) hit its usage limit.
The origin `loadboot.netlify.app` answered `{"error":"usage_exceeded"}` and Cloudflare served the 503 downpage
on every URL. The owner fixed the plan the same day. Since 1 Dec, `main` had taken 134 commits from parallel
sessions, and every push was a full production build.

**What changed.** `netlify.toml` now has `ignore = "bash ./netlify-ignore.sh"`. A push builds only when
something outside `docs/`, `mobile/` and `claude/` changed since the last built commit.

**Why that is safe.** Checked before shipping:
- `build_site.py` and its `*_module.py` files read nothing from those three folders. `app/` imports nothing
  from them. They are not published (`publish = "site"`).
- A full build from a copy of the repo with the three folders deleted produced a `site/` that was byte-identical
  to the normal build. The only differences were the build-id stamp in `app/env-config.js` and `app/sw.js`.
- Build hooks always build. The CC Market data "Publish → rebuild site" button and the weekly diesel/rates
  refresh fire them about 6 times in 30 days (`app_private.site_publish_log`). A hook rebuilds the same commit
  with new data, so the script builds whenever `INCOMING_HOOK_URL` is set or `CACHED_COMMIT_REF == COMMIT_REF`.
- Manual "Trigger deploy", the first build and cache-cleared builds always build.
- Any git error (shallow clone, missing commit) builds, so it fails safe.

**Tests run against real commits:**

| Push | Result |
|---|---|
| docs-only (`d78034c`, `5d131d4`) | SKIP |
| mobile-only (`e17f234`) | SKIP |
| `build_site.py` change (`4ec8f24`) | BUILD |
| app + mobile change (`fea72c4`) | BUILD |
| hook on a docs-only range | BUILD |
| same commit | BUILD |
| empty cache | BUILD |
| unknown commit | BUILD |

**What a session must know.** A push of only docs, mobile or claude files does NOT change loadboot.com. That is
intended. If something under those folders ever has to reach the site, make the build read it and add it here
(take it out of the exclude list in `netlify-ignore.sh`).

**Live check.** This file is itself a docs-only push. Its deploy must show **Skipped** in Netlify → Deploys, and
`https://loadboot.com/app/env-config.js` must keep `buildId` `adc5a8eb5ec3`.
