# Phase 3 SEO plan — 3 Dec 2026

Built from live data pulled on 3 Dec 2026, no guessed keywords: Search Console 90 d (09-02→12-01, 2,198 queries,
3,049 query×page rows, 190 pages), GA4 90 d, and first-party `app_private.web_sessions` 90 d (bots and internal
traffic excluded). Companion files: `BASELINE.md` (Sep 24), `KEYWORD-PLAN.md` (the Phase 2 rules still apply),
`LEDGER.md` (per-page record; today's rows are at the bottom).

## 0. Data access (what a session can read now)

| Source | How | Status |
|---|---|---|
| Search Console | `harness/seo-pull-json.sh '{"source":"gsc","dimensions":["query","page"],"days":90,"rowLimit":25000}'` | **live**. v14 adds `startDate`/`endDate`, `startRow`, `rowLimit` ≤ 25,000, `searchType`, filters. The old `seo-pull.sh` still works. |
| GA4 | `harness/seo-pull-json.sh '{"source":"ga4","days":90,"report":{…runReport body…}}'` | **live** (same Google service account, `analytics.readonly`, runReport only) |
| Bing Webmaster | `harness/seo-pull-json.sh '{"source":"bing","method":"GetQueryStats"}'` | **waits on the owner**: Supabase prod → Edge Functions → Secrets → add `BING_WMT_KEY` (Bing Webmaster → Settings → API access). It answers `no_key` until then. |
| First-party sessions and conversions | Supabase MCP, read-only SQL on `app_private.web_sessions` | live |
| Keyword volume and backlinks | none: there is no paid tool. Search Console impressions stand in for demand. | — |

The `seo-pull` edge function is v14 on prod and its source is now in the repo at `supabase/functions/seo-pull/index.ts`.

## 1. Progress since September (SEO work stopped after 6 Oct)

| | Sep 1–28 | Nov 3 – Dec 1 |
|---|---|---|
| Google clicks (28 d) | ~131 | **344** |
| Impressions | ~14,200 | **36,213** |
| Non-brand clicks | ~73 | **~278**. The Phase 2 target was 250, so it has been met. |
| Weekly clicks | 33 | 80–90 |

What the 25 Sep page sessions did. Re-checked today; the planned 23 Oct re-check never ran.

| Page | Sep clicks/impr/pos | Nov clicks/impr/pos | Verdict |
|---|---|---|---|
| dry-van-freight-rates | 8 / 886 / 11.9 | **51 / 4,209 / 6.4** | worked: lock |
| reefer-freight-rates | 2 / 221 / 9.8 | **49 / 2,932 / 6.0** | worked: lock |
| step-deck-freight-rates | 9 / 299 / 7.2 | **24 / 1,109 / 3.9** | worked: lock |
| hotshot-freight-rates | 8 / 839 / 8.6 | 13 / 1,450 / 4.6 | worked |
| conestoga-freight-rates | 2 / 91 / 8.9 | 13 / 455 / 5.2 | worked |
| power-only-freight-rates | 3 / 470 / 6.6 | 9 / 392 / 3.9 | worked |
| market-rates | 19 / 4,593 / 16.9 | 27 / 4,141 / 11.5 | better, still cannibalising |
| power-only-dispatch | 0 / 102 / 68.9 | 1 / 158 / 49.2 | slow climb |
| dry-van-dispatch | 0 / 172 / 43.0 | 0 / 252 / 39.7 | flat: needs authority |
| **detention-pay-policy** | 0 / 434 / 13.8 | 0 / 315 / 22.3 | **past the revert line** (impr −27 %, pos +8.5) |
| **freight-broker-software-cost** | 0 / 167 / 22.3 | 0 / 291 / 51.4 | **past the revert line** (pos +29) |
| **freight-agent-vs-freight-broker** | 0 / 136 / 13.3 | 1 / 35 / 35.5 | **past the revert line** (impr −74 %) |
| how-much-does-a-truck-dispatcher-cost | 1 / 490 / 12.5 | 1 / 423 / 17.6 | borderline (pos +5.1) |

## 2. Where each part of the site stands (28 d to 12-01, against Sep 1–28)

| Segment | Sep clicks / impr / pos | Now | Read |
|---|---|---|---|
| Rate pages (hubs + market-rates) | 60 / 9,913 / 13.3 | **207 / 20,671 / 11.4** | 60 % of all clicks. The engine. |
| Accessorial definitions (TONU, layover, lumper, FCFS, detention) | 9 / 3,093 / 14.2 | 2 / 3,595 / 14.8 | Visible but not clicked. "tonu meaning" alone: 598 impr at 9.7, 0 clicks. |
| **Carrier money pages** (dispatch services) | 4 / 1,065 / 30.6 | 19 / 2,466 / 27.2 | Page 3. Content was rewritten in Sep; what is missing is authority (links). |
| Carrier guides / blog | 18 / 2,778 / 14.1 | 29 / 3,851 / 21.9 | **No new article since 28 Sep.** The Tuesday routine's log in `ARTICLES.md` is empty. |
| **Broker side** | 0 / 725 / 15.3 | 10 / 2,124 / 30.2 | More impressions, deeper position. Two Sep edits made it worse. |
| **Shipper side** | 6 / 422 / 16.9 | 4 / 1,452 / 22.1 | Thin pages, rising impressions, no clicks. |
| Weekly reports | 2 / 1,426 / 7.1 | 7 / 1,025 / 6.4 | Fine. |
| Brand ("loadboot") | 60 / 396 / 4.3 | 59 / 541 / 8.7 | Position 1.0 for "loadboot". Healthy. |

**Head terms are deeper than the page averages suggest.** A page's average is pulled up by long question-style queries
(AI Mode / AI Overview fan-out) that rank at 4–9. The money phrases themselves rank at:
"dry van rates per mile" 24.8 · "flatbed freight rates" 24.1 · "truckload freight rates" 36.9 · "flatbed dispatch services"
23.5 · "dry van dispatch services" 38.6 · "ai dispatcher" 52.3 · "where do brokers bid on freight" 37.4.

### Why LoadBoot is not on page 1 for the phrases that matter (each line has its evidence)

1. **Cannibalisation.** `market-rates.html` takes the equipment queries away from the equipment hubs: flatbed 1,165 impressions on
   market-rates against 945 on the flatbed hub; "power only trucking rates" 134 impressions at 21.2 on market-rates; every box truck
   per-mile query lands on market-rates. Before today, market-rates had **no link** to the flatbed hub, and the flatbed hub did
   not contain the phrase "flatbed rates per mile" once.
2. **Authority.** The domain is about six months old and has almost no external links. The dispatch pages were rewritten
   to 1,500+ words in September and moved only 43 → 40 and 69 → 49. Content alone has run out of road for them.
3. **Snippets that do not answer.** The definition pages had 130–390-character keyword-list titles and descriptions. At
   position 9–13 they earned 0 clicks from 4,400 impressions.
4. **SEO traffic does not convert.** Google sent 1,871 organic sessions in 90 d and 12 converted (0.6 %). `market-rates.html`,
   the biggest organic landing page (569 sessions), converted **0**. GA4 has **no key events** configured, so GA4 shows 0
   conversions for every channel.
5. **No new content for nine weeks**, and every Phase 2 re-check (due 16–23 Oct) was skipped.

### Other things the data shows

- **ChatGPT sends 779 sessions per 90 d**, but 518 of them land on `careers.html` (people looking for dispatcher jobs). AI
  visibility for *carrier buying* questions is small. Gemini and Copilot are near zero.
- **Bing + Yahoo + DuckDuckGo = 836 organic sessions vs Google 1,302** (GA4). Bing data matters, hence the Bing key.
- Old `/page` (no `.html`) URLs still appear in GSC; they 301 correctly and will drop out. Nothing to do.

## 3. Focus keywords: one owner page per cluster (GSC 90 d, impr @ pos)

Every other page that uses one of these phrases links to its owner page with that phrase as the anchor text.

**Rate pages (the engine)**
| Owner | Focus keywords |
|---|---|
| dry-van-freight-rates | dry van rates per mile 136 @ 24.8 · dry van rates 112 @ 28.9 · current dry van rates 106 @ 14.4 (on market-rates) · average dry van rate per mile 96 @ 15.7 |
| reefer-freight-rates | reefer full truckload rate 154 @ 36.3 · reefer rates 96 @ 21.6 · reefer freight rates per mile 67 @ 14.8 · refrigerated freight rates 66 @ 27.0 |
| flatbed-freight-rates | flatbed cost per mile 217 @ 29.2 · flatbed freight rates 188 @ 24.1 · current flatbed rates per mile 175 @ 20.9 · average flatbed rate per mile 112 @ 30.0 |
| power-only-freight-rates | power only trucking rates 134 @ 21.2 (on market-rates) · power only rates per mile 35 @ 5.9 |
| box-truck-freight-rates | box truck rate per mile 35 @ 20.9 · average box truck rate per mile 32 @ 32.7 (all on market-rates today) |
| hotshot-freight-rates | hotshot rates per mile 2026 141 @ 7.4 (on the week-31 report) · hot shot trucking rates per mile |
| truckload-freight-rates | truckload freight rates 344 @ 36.9 · full truckload rates 183 @ 36.4 · how much is a full truck load 53 @ 22.5 |
| spot-market-freight-rates | spot market freight rates 184 @ 41.3 · trucking spot rates 125 @ 41.0 |
| market-rates | current freight rates per mile 241 @ 18.3 · current freight rates 107 @ 25.1 · trucking rates 101 @ 22.5. This is the index page; it should *lose* the equipment queries to the hubs. |

**Definitions (traffic + topical authority, then hand off to dispatch)**
tonu meaning 598 @ 9.7 · fcfs meaning in trucking 325 @ 9.4 · layover pay (≈ 1,100 impr across 8 phrasings @ 9–31) ·
lumper fee meaning ≈ 1,000 @ 26 · how much is detention pay.

**Carrier money pages (revenue)**
| Owner | Focus keywords |
|---|---|
| flatbed-dispatch | flatbed dispatch services 255 @ 23.5 · flatbed dispatch 88 @ 32.1 · flat bed dispatcher 58 @ 25.1 |
| dry-van-dispatch | dry van dispatch services 233 @ 38.6 · dry van dispatcher 135 @ 15.2 · dry van dispatch 112 @ 27.8 |
| power-only-dispatch | power only dispatch services 86 @ 73.9 · power only dispatcher 61 @ 26.6 |
| hotshot-dispatch | hot shot dispatch services 71 @ 75.9 |
| ai-dispatch-for-owner-operators | ai dispatcher 159 @ 52.3 · ai for owner operators 87 @ 24.6 · ai truck dispatcher 73 @ 32.2 |
| truck-dispatcher-vs-dispatch-software | tms dispatch software 104 @ 62.7 · tms dispatch cost 32 @ 14.5 |
| how-much-does-a-truck-dispatcher-cost | how much do truck dispatchers charge / make per load · dispatch fee |

**Broker side**
where do brokers bid on freight 192 @ 37.4 / how do brokers find freight 64 @ 50.7 (owner: where-freight-brokers-get-loads) ·
freight broker software cost 253 @ 59.0 (freight-broker-software-cost: revert first) · how can freight brokers find carriers
faster 49 @ 5.3 (how-new-freight-brokers-find-carriers) · freight broker vs agent 46 @ 24.1 (freight-agent-vs-freight-broker:
revert first) · how freight brokers find shippers 42 @ 43.7.

**Shipper side**
food and beverage shipping 104 @ 14.7 · freight protection 83 @ 21.4 · partial truckload (carriers) ≈ 100 @ 26–32
(full-truckload-vs-ltl) · conestoga freight shipping / quote ≈ 90 @ 17–29 · ftl shipping cost 31 @ 73.6.

## 4. The plan, in order of return

| # | Work | Why first | When |
|---|---|---|---|
| 1 | **Batch 1, shipped today:** flatbed hub (queue #1) and the four definition snippets. Details in the ledger. | Biggest pools of 0-click impressions; same recipe that took dry van from 8 to 51 clicks | done 3 Dec, re-check **31 Dec** |
| 2 | **Revert the three Sep edits past the revert line** (detention, freight-broker-software-cost, freight-agent-vs-freight-broker) to their pre-25-Sep titles and descriptions | The ledger's own rule; cheap; recovers lost positions | next session |
| 3 | **Finish de-cannibalising market-rates:** power-only and box-truck sentences linking their hubs with the exact per-mile phrases; the hubs gain "current / average X rate per mile" FAQs like flatbed got today | 1,500+ impressions sitting on the wrong page | next session (only after 2) |
| 4 | **Conversion bridge on the rate pages:** under the three numbers, one block: "Want loads above this rate? Your dispatcher books to your floor, flat 5 %" + "Get this rate every Monday" (the existing newsletter opt-in). Mark the real sign-up and lead events as GA4 key events. | 569 market-rates sessions → 0 conversions | week 2 |
| 5 | **Restart the weekly article** (`ARTICLES.md` routine), aimed only at GSC gaps: partial truckload / LTL vs FTL cost; how much is a full truckload; TMS dispatch software vs dispatcher; AI dispatcher for owner operators (comparison) | Blog has been dead since 28 Sep; these clusters have impressions and no owner page | weekly from week 2 |
| 6 | **Authority (off-page). This is the only thing that moves dispatch pages from 30 to 10.** Pitch the weekly market report as citeable data (trucking newsletters, r/Truckers, owner-operator podcasts, association blogs); free directory and profile listings (Trustpilot already exists; add Crunchbase, G2/Capterra for the carrier software, Google Business Profile). | Content has been done for the dispatch pages; links are what is missing | every week, owner + Claude-drafted pitches |
| 7 | **Broker side:** once the reverts read, rebuild `where-freight-brokers-get-loads` around "where do brokers bid on freight / find freight" (192 + 64 impr) | Largest broker cluster | week 3–4 |
| 8 | **Shipper side:** deepen `food-and-beverage-freight-shipping` (14.7) and `full-truckload-vs-ltl` (partial truckload ≈ 100 impr), each with a shipper CTA | Closest to page 1; shipper sign-ups are the scarce side of the marketplace | week 4–6 |
| 9 | Dispatch pages: flatbed-dispatch (queue #21) gets the dry-van-dispatch treatment; then hotshot and power only | After links start landing | week 5+ |

Rules carried over from Phase 2: one page per session where the change is a test; never re-edit a page inside 28 days;
a page whose clicks grow week over week is **locked**; revert line = impressions −15 % or position +5 at the 28-day read.
**Amended 3 Dec 2026 (after item 2):** the revert line counts only *relative to same-age unedited control pages*, and never on a window that overlaps a confirmed Google ranking update (status.search.google.com). Item 2 ended with no revert for that reason; see LEDGER.

## 5. Owner actions (Claude cannot do these for you)

1. **Bing key:** Bing Webmaster Tools → Settings → API access → copy the key. Then Supabase dashboard (project
   `quickfreights-portal`) → Edge Functions → Secrets → add `BING_WMT_KEY` and paste it there. Type it yourself; never put it in chat.
2. **GA4 key events:** GA4 → Admin → Events → mark `form_submit` as a key event, plus the sign-up event once it is sent (today
   only `form_start` / `form_submit` / `click` exist). Without this GA4 cannot attribute revenue to SEO.
3. **Backlinks:** approve the outreach list and pitch drafts (item 6) when they are ready. Sending stays in your hands.
