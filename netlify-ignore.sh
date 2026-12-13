#!/usr/bin/env bash
# Netlify "ignore" check (4 Dec 2026). Exit 0 = SKIP this build, anything else = BUILD.
# Why: every push to main was a full production build; the Netlify plan ran out on 4 Dec (~00:45 UTC,
# usage_exceeded) and the whole site was down. Pushes that only touch docs/, mobile/ or claude/ change
# nothing in site/ (verified 4 Dec: a build without those three folders is byte-identical apart from the
# build-id stamp), so they no longer build.
# ALWAYS build when:
#  - a build hook fired it (CC Market data "Publish -> rebuild site", the weekly diesel/rates refresh):
#    same commit, new data, so a git diff would wrongly say "nothing changed";
#  - it is a manual "Trigger deploy", the first build, or a cache-cleared build (no usable CACHED_COMMIT_REF);
#  - git cannot compare the two commits for any reason (shallow clone, missing ref) - fail safe = build.
# 10 Dec 2026: migrations/ and supabase/ added to the skipped folders. build_site.py reads no file from either
# (they go to Supabase, not to Netlify), yet 23 of the 62 building commits of 5-10 Dec touched nothing else, at
# 15 credits a production deploy. The build does read live data from prod (site facts, market rates, load
# opportunities, announcements): after a database-only change that the public site shows, rebuild with the
# CC "Publish -> rebuild site" hook or a manual "Trigger deploy" - both always build.
# 13 Dec 2026 (owner: small portal changes were eating credits): a push whose newest commit message carries
# [no-deploy] is skipped whatever it touches. The native dev app and Beta need the code on main, and every
# native change is also made in app/** (owner rule), so those pushes used to build each time. The skipped work
# is not lost: CACHED_COMMIT_REF stays at the last built commit, so the next push WITHOUT the marker (or a
# manual "Trigger deploy") builds everything collected since. Hooks and manual deploys still always build.
[ -n "$INCOMING_HOOK_URL" ] && exit 1
[ -z "$CACHED_COMMIT_REF" ] && exit 1
[ "$CACHED_COMMIT_REF" = "$COMMIT_REF" ] && exit 1
git log -1 --format=%B "$COMMIT_REF" 2>/dev/null | grep -qF "[no-deploy]" && exit 0
git diff --quiet "$CACHED_COMMIT_REF" "$COMMIT_REF" -- . ':(exclude)docs' ':(exclude)mobile' ':(exclude)claude' ':(exclude)migrations' ':(exclude)supabase' && exit 0
exit 1
