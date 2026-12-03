#!/usr/bin/env bash
# seo-pull-json.sh — send any JSON body to the prod `seo-pull` function (v14+, read-only).
#   SEO_PULL_TOKEN=<v4 token> harness/seo-pull-json.sh '<json body>' > out.json
# Examples:
#   '{"source":"gsc","dimensions":["query"],"days":90,"rowLimit":25000}'
#   '{"source":"gsc","dimensions":["page"],"startDate":"2026-09-01","endDate":"2026-09-28","rowLimit":5000}'
#   '{"source":"ga4","days":90,"report":{"dimensions":[{"name":"landingPagePlusQueryString"}],"metrics":[{"name":"sessions"},{"name":"keyEvents"}]}}'
#   '{"source":"bing","method":"GetQueryStats"}'   (needs the BING_WMT_KEY secret on prod)
set -euo pipefail
BODY="${1:?json body}"
: "${SEO_PULL_TOKEN:?SEO_PULL_TOKEN not set (v4 token, see seo_measurement.md)}"
ANON="${LOADBOOT_PROD_ANON_KEY:-sb_publishable_lHr4JKuHCZEkkjaEh7vx3A_ya_XLG4V}"
curl -sS -m 120 -X POST "https://rwscphuhpjoudvljvmdk.supabase.co/functions/v1/seo-pull" \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON" \
  -H "X-SEO-KEY: $SEO_PULL_TOKEN" -H "Content-Type: application/json" -d "$BODY"
