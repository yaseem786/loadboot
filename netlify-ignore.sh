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
[ -n "$INCOMING_HOOK_URL" ] && exit 1
[ -z "$CACHED_COMMIT_REF" ] && exit 1
[ "$CACHED_COMMIT_REF" = "$COMMIT_REF" ] && exit 1
git diff --quiet "$CACHED_COMMIT_REF" "$COMMIT_REF" -- . ':(exclude)docs' ':(exclude)mobile' ':(exclude)claude' && exit 0
exit 1
