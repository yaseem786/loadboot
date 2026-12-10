# Weekly premium article — rules + log

Owner decision, 25 Sep 2026: **one premium article every week**, topic picked from live data, purpose = organic
traffic without ads. Run by the cloud Routine "LoadBoot weekly premium article" (Tuesday). This file is the
Routine's rulebook — change the rules here, not in the Routine prompt. It overrides KEYWORD-PLAN §3's
"new pages only at ≥ 100 impressions" for articles only; everything else in the plan and the LEDGER stands.

**Routine OFF since 6 Dec 2026 (owner decision).** The Routine `trig_01ByuwALW39uk2Jd35kHrdPi` has no repository
attached, so its runs cannot push: the 1 Dec run wrote a cost-per-mile article (branch
`claude/weekly-article-cost-per-mile-20261201`), hit "not in this session's authorized repository set", and the work
died with its container. Since then the weekly article is written by a normal session that has the repo, and it is
merged and pushed to `main` (owner's standing rule), not left on a PR branch. Re-enable the Routine only after the
repo is attached to it with push access, and change its step 7 to "merge to main" at the same time.

## 1. Data (pull fresh every run — never copy numbers from this file)

- **GSC:** `docs/seo-audit-2026-10/harness/seo-pull.sh 90 query,page 1000`, `… 28 query 1000`, `… 28 page 1000`
  (`SEO_PULL_TOKEN` is in the environment). Save to files and analyse with python — never print raw JSON.
- **Site analytics (first-party, what CC shows):** prod `rwscphuhpjoudvljvmdk`, read-only SQL on
  `app_private.web_sessions` — organic landings, pageviews and `converted` per landing page, 90 d, bots and
  internal excluded. GA4 (`ga4-insights`) is staff-gated and not reachable from a Routine; say so, don't guess it.
- Snapshot on 25 Sep 2026 for orientation only: organic traffic is almost all rate intent (`market-rates` 504
  organic sessions / 90 d at 1.1 pageviews, 0 conversions; homepage 135 with 5 conversions). Articles should
  catch rate/money intent **and** hand the reader to dispatch / sign-up.

## 2. Picking the topic (in this order)

1. **Exclusion set.** Every URL in the LEDGER queue, every page with a LEDGER row in the last 28 days, and the
   page that already ranks best for a query. A query whose best page is in this set is **owned** — do not
   write an article that targets it (it would cannibalise a page under measurement: e.g. "layover pay",
   "detention pay", "lumper fee" belong to the policy pages #9/#11/#12). Log it under §5 "for page sessions".
2. **Data-picked (preferred).** A query cluster (shared stem/intent) with ≥ 30 impressions / 90 d, best
   position > 20 or no page matching its intent, and **no existing page on the topic** (grep `build_site.py`
   slugs, titles and H1s, and the built sitemap). Question queries (how/what/can/do/is) count double.
3. **Demand next to what converts.** Supporting articles for landing pages that convert or carry organic
   traffic (per `web_sessions`), answering the next question that reader has, with a link into that page.
4. **Seed backlog (§4)** only if 1–3 give nothing. Say plainly in the log and report that the topic is
   **seed, not data-picked**.

Score survivors by: realistic impressions × LoadBoot fit (owner-operator/carrier dispatch sign-up >
broker > shipper > agent) × no overlap. Pick one. Never two articles on one cluster.

## 3. The article (quality bar — premium or nothing)

- `rich_article()` in `build_site.py`, same pattern as the best existing ones (read `truckload-freight-rates`
  and `how-much-does-a-truck-dispatcher-cost` first). Add its date to `PUB_DATES` (today's real date).
- 1,800–2,800 words, 7–9 TOC sections, **definition-first answer ≤ 45 words** under the H1, 5–7 FAQs (on-page
  + FAQPage schema via `faq_block`), 2–3 `svc_banner()` CTAs to the page that converts for that reader.
- **Design (owner, 4 Dec 2026): premium, like the earlier articles.** Use the article design blocks, not plain paragraphs and lists: a `statrow` of 3 `statcard`s under the lead, `<table class="cmp">` for every table, `callout cl-info / cl-tip / cl-warn`, one `pull` quote and `art-steps` for any how-to sequence (markup: see `how-much-does-a-truck-dispatcher-cost` or `partial-truckload-shipping`). Check it with a screenshot before you publish.
- **Keywords:** the H2s carry the cluster's real query phrasings from the pull (e.g. "partial truckload rates", "partial load trucking"), and every query with ≥ 10 impressions appears naturally in the copy at least once. No stuffing.
- Title ≤ 60 chars with the primary query phrasing; description ≤ 155 chars that carries the click. **No market
  rate figure in a title** (LoadBoot's own prices are fine: flat 5 %, $250 TONU, $60/hr detention).
- Numbers only from: `app_private.rate_benchmarks` / `fuel_prices` (read-only, state the as-of date), the
  repo's market reports, or official sources (FMCSA, IRS, DOT, EIA) fetched this run and cited with a
  `rel="nofollow"` link. **No invented statistics, customers, testimonials or results.** Unsure = leave out.
- Worked examples with real arithmetic (cost per mile, net per load, fees) — that is what makes it premium.
- Links: ≥ 4 in-content links out to relevant LoadBoot pages; ≥ 2 inbound links added through `RELATED`
  grids of related pages. **Do not edit titles, descriptions or body copy of any other page** — the LEDGER owns them.
- Contact rule (CLAUDE.md §7): no `253-7575` anywhere.
- Quality gate before commit: one adversarial read by an Opus subagent (facts, fluff, thin sections,
  cannibalisation); fix what it finds. `python3 build_site.py` must print BUILD OK; verify the built page's
  title, description, H1, JSON-LD (Article + FAQPage + BreadcrumbList), word count, links, and that
  `sitemap.xml` lists it with `<lastmod>`.

## 4. Seed backlog (GUESS until a pull validates it — owner may edit)

- trucking rates by state / freight rates by lane (market-rates query shapes; must not duplicate the hub)
- load board for owner operators
- how to calculate cost per mile for a truck (feeds `cost-per-mile-calculator`, 27 organic sessions / 90 d)
- how owner-operators find their first loads after the new-authority waiting period (check overlap with
  `how-to-get-loads-with-new-authority` first)

## 6. Feed LoadBoot Weekly (set 26 Sep 2026, `bl_comm_0448`)

After the article is published, add it to the weekly email's content pool as DRAFTS — the owner approves them in
CC → Newsletter → Content pool before the engine may pick them. Never insert as `approved`. One SQL statement on
prod (`rwscphuhpjoudvljvmdk`):

```sql
insert into app_private.weekly_content (kind, title, body, url, status, source, note) values
  ('article',      '<article title>', '<one-paragraph blurb, ≤ 220 chars, what the reader gets>', '/<slug>.html', 'draft', 'routine', 'Routine <date>'),
  ('tip_carrier',  null, '<one actionable tip drawn from the article, 1–2 sentences>',            null,           'draft', 'routine', 'Routine <date>'),
  ('tip_carrier',  null, '<a second tip>',                                                        null,           'draft', 'routine', 'Routine <date>'),
  ('compliance',   null, '<one compliance reminder with the real date/rule, only if the article has one>', null,  'draft', 'routine', 'Routine <date>');
```

Rules: tips are one idea the reader can act on this week, no marketing voice, no numbers you did not verify in
§1; `url` is site-relative; skip the compliance row when the article is not about a rule or a date. Log the
inserted count in the §5 row. Docs: `claude/WEEKLY-0448.md`.

## 5. Log (append one row per run; fill re-check results on later runs)

Every run also re-pulls each earlier article at +28 d and +56 d and fills its result column. An article with
0 impressions at +56 d → flag it for URL Inspection in the report.

| Date | URL | Cluster + why (data-picked / seed) | BEFORE: cluster impr / best pos / owner (90 d) | Links in (RELATED) | Re-check +28 d | Re-check +56 d |
|---|---|---|---|---|---|---|
| 2026-12-04 | partial-truckload-shipping.html | Partial truckload / partial loads (shipper + carrier intent). **Data-picked**, owner's Phase 3 item 5 list. Of the four listed topics it was the only one whose head queries have no page matching their intent: they land on the FTL-vs-LTL cards page at page 3. | 90 d (09-03→12-02) ≈ 350 impr, and the 28 d pull is identical, so the whole cluster appeared in the last 28 days. partial truckload carriers 61 @ 26 · partial truckload 38 @ 31 · partial truckload shipping 25 @ 25 · partial truck load 16 @ 35 · partial loads 14 @ 31 · partial load trucking 13 @ 41 · partial load carrier 10 @ 43 · partial truckload logistics 9 @ 21 · ptl shipping 8. Owner before: full-truckload-vs-ltl (28 d: `.html` 1 / 151 / 36.2, `/x` form 0 / 346 / 25.9). | RELATED on full-truckload-vs-ltl, box-truck-dispatch, hotshot-dispatch; blog index | 2027-01-01 (read with the Dec core-update rule, see LEDGER) | 2027-01-29 |
| 2026-12-06 | how-to-get-loads-from-shippers.html | Carrier-side direct-shipper cluster (how to get loads / freight from shippers, carriers who pay on time, how to find freight shippers, where shippers post loads). **Data-picked.** The handoff's candidate "cost per mile" (1 Dec Routine) was checked first and **not** picked: of ≈ 593 impr / 90 d with "cost per mile", 266 are calculator queries owned by `cost-per-mile-calculator` (the page matching their intent), 228 are "flatbed cost per mile" owned by market-rates (batch-1 flatbed test), ≈ 60 are full-truckload cost (excluded cluster); only ≈ 50 are informational, and "average trucking cost per mile" needs figures (ATRI) outside the §3 source list. The shipper cluster had no carrier-side page: every query landed on the two broker pages. Fit: carriers/owner-operators (top of the §2 fit order). | 90 d (09-05→12-04) 261 impr / 1 click; 28 d (11-06→12-04) 205 impr / 0 clicks, so ~80 % of it is from the last 28 days. how to get loads from shippers 75 @ 35.2 (28 d 60 @ 34.9) · how do carriers find shippers who pay on time? 62 @ 6.1 (+ review 5, reddit 4) · how to find freight shippers 22 @ 48.1 · find shippers 19 @ 50.1 · how to get freight from shippers 14 @ 42.0 · where do shippers post their loads 27 @ 17.6 (90 d only) · how to find direct shippers 5 @ 38 · how to find shippers as a carrier 5 @ 51 · how to get direct shipper contracts 4 @ 24. Owners before: where-freight-brokers-get-loads (how to get loads from shippers 58 @ 33.3, where do shippers post 25 @ 15.8, get freight 9 @ 35.3) and how-freight-brokers-find-shippers (pay-on-time 46 @ 6–8, freight shippers 22, find shippers 19). Both are unedited **controls** for the broker-cluster re-check: expect these queries to move off them, worth roughly 20–25 impr / 28 d on each, and read the controls with that in mind. | RELATED on load-board, book-truck-loads; blog index | 28 d after the December core update ends (still rolling out on 6 Dec) | 2027-01-31 |

**For page sessions (owned clusters seen by the article run, not written):**

- 2026-12-04 (item 5 pull, GSC 90 d to 12-02), the other three listed topics are **owned, so no article**:
  "how much is a full truckload" 53 @ 22.5 and the full-truckload-cost cluster (≈ 190 impr) → `truckload-freight-rates.html` (queue #25, measure only).
  TMS cluster ≈ 560 impr (tms dispatch software 104 @ 63, tms software for dispatchers 66 @ 79, tms dispatch cost 32 @ 15) → `truck-dispatcher-vs-dispatch-software.html` (448 @ 60). Much of it is software-buyer intent (dispatch companies shopping for a TMS); a page session should decide whether the page serves it. **Taken by a page session on 7 Dec 2026** (LEDGER, Phase 3): the page does not serve the dispatch-company TMS intent (LoadBoot sells no TMS to dispatch companies); it now answers the owner-operator cost queries. Keep the whole TMS cluster out of weekly articles.
  AI dispatcher cluster ≈ 570 impr (ai dispatcher 159 @ 52, ai for owner operators 87 @ 25, ai truck dispatcher 73 @ 32) → `ai-dispatch-for-owner-operators.html` (548 @ 39). A comparison article would compete with it; it needs a page session and links. **Taken by a page session on 9 Dec 2026** (LEDGER, Phase 3): new title with "AI dispatcher", a definition + published-price section `#what-is-an-ai-dispatcher`, two FAQs. Keep it out of the weekly-article pool until its re-check.
  Published on 4 Dec. Confirmed live: the page, the blog card, all three RELATED links and the sitemap entry. IndexNow returned 200 for the article plus the 4 pages that link to it. LoadBoot Weekly: 3 drafts were added to the content pool (1 article, 2 tip_carrier). There is no compliance row, because the article covers no rule or date.
  Same day (4 Dec), before Google had crawled it, the article got the premium design blocks the dispatcher-cost article uses: a statrow, `cmp` tables, info/tip/warn callouts, a pull quote and art-steps. The pricing H2 became "How partial truckload rates are priced" and the carrier H2 "Partial load trucking: how carriers find and book partial loads". The phrases "partial load carriers" and "PTL shipping" were worked into the body copy. Facts and figures did not change.
  Quality gate for this run: the draft was written by a `sonnet` subagent. The adversarial read was done by the main session, which did not write the draft, not by a separate Opus subagent. It fixed six things: the carrier example used the shipper-side rate (now carrier-paid), two unsourced claims ("number-one reason", "search results are mostly brokers"), the wheel-well line, the calculator description, and the article missing from the blog index.
- 2026-12-06 (direct-shipper run, GSC 90 d to 12-04), seen and **not** written, for page sessions:
  QuickBooks software cluster ≈ 312 impr (trucking software that integrates with quickbooks 104 @ 80, trucking software quickbooks 86 @ 91, freight broker software quickbooks 61 @ 85, tms integration with quickbooks 36 @ 91) → `integrations.html`, which is on the topic but ranks on page 8–9. LoadBoot's two-way QuickBooks Online sync is live, so the page could serve it; that is a page edit, not an article. **Taken by a page session on 6 Dec 2026** (LEDGER, Phase 3): the cluster is now owned by `integrations.html`; the same check found the paid pull-back never verified, so "two-way" was dropped from the copy.
  Trucking authority packages ≈ 164 impr (trucking authority packages 88 @ 48, … package 31 @ 44, intrastate 13, interstate 10) → `authority-dot-setup.html` (service page, owns the intent).
  NOA cluster ≈ 213 impr @ 22–83 → `factoring-noa.html` (owns it).
  Published 6 Dec. Live check passed: the page, the blog card, both RELATED links and the sitemap entry. IndexNow returned 200 for the article, blog, load-board and book-truck-loads. LoadBoot Weekly: 4 drafts (1 article, 2 tip_carrier, 1 compliance on 49 CFR 371.2).
  Quality gate for this run: written in the main session; the adversarial read was done by a separate Opus subagent. Its fixes: the lead cut to 45 words; the 5% fee shown on line-haul only (the benchmark is all-in); LoadBoot's own $1M/$100K insurance bar added beside the 387.9 floor; broker credit risk corrected, with the $75,000 broker bond (49 CFR 387.307); the Carmack callout widened to every interstate load; the benchmark framed as what carriers are paid, with the shipper-side estimate as negotiating room; one unsupported 'most common' claim softened. Facts: 49 CFR 371.2, 49 CFR 387.9 ($750,000) and 49 U.S.C. 14706 read on Cornell LII on 6 Dec (eCFR redirected the fetch).
- 2026-09-25 (setup pull): "layover pay" cluster ≈ 620 impr / 90 d at pos 32–48 → `layover-policy.html` (#9,
  window 19 Oct). "how much is detention pay" → `detention-pay-policy.html` (#11). "lumper fee(s)/receipt" →
  `lumper-policy.html` (#12). "full truckload rates", "freight lane rates", "current freight rates" →
  `market-rates.html` (#2) / `truckload-freight-rates.html`.
