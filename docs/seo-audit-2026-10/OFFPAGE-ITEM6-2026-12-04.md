# Phase 3 item 6 — authority / off-page (4 Dec 2026)

Drafts only. The owner sends every pitch and fills every form himself (CLAUDE.md §4). Nothing here has been sent or submitted.

## 0. Stop first: the weekly report cannot be pitched as "LoadBoot data" as it stands

Checked on 4 Dec, read-only, on prod `rwscphuhpjoudvljvmdk`:

| Fact | Evidence |
|---|---|
| Every number in the weekly reports is **DAT's** national average spot rate, copied from trade press | `app_private.rate_history.source` for the week-45 snapshot (as_of 2026-11-06): "DAT national average spot rate incl. fuel, Oct 24–30, 2026, published Nov 4 — via TheTrucker.com". Earlier weeks: "DAT Trendlines national averages…" and "…via AJOT". |
| The live page does not name DAT | `freight-market-report-week-45-2026.html` calls them "national benchmark figures" and says they are "not a proprietary rate index built from our own transaction history". The word DAT does not appear. |
| The "weekly" report stopped after week 45 | Last `rate_history` row is 2026-11-06. `rate_benchmarks` already has a 2026-11-27 DAT row, so the input exists, but nothing moved it into `rate_history`. Weeks 46–48 have no report. The site still says "Published weekly". |
| Week 45 shows no movement at all | Every row reads `n/c`, because the week-43 rows were recorded under two different source strings. |
| LoadBoot's own marketplace cannot replace it | `public.loads` has 36 rows in total, so an own rate index would be built on almost no data. |
| The reports get almost no search traffic | GSC 90 d to 12-02: all report and deep-dive pages together ≈ 390 impressions and 0 clicks. The hub `freight-market-reports.html` has 13 impressions. |

Why this blocks the plan as written: a trucking editor recognises DAT's weekly numbers on sight. TheTrucker.com is the exact outlet we copy them from. A pitch that calls them LoadBoot's data would be caught, and it would cost the domain credibility with the very sites whose links we want. Whether publishing DAT's figures for eight equipment types every week, without naming DAT, is allowed under DAT's terms is a question I cannot answer. That is a legal and owner decision, not an SEO one.

### Options (owner decides)

| | What | Pitchable? |
|---|---|---|
| **A (recommended)** | Name the source on every report and hub ("DAT national average spot rate, as reported by TheTrucker.com, week of …", with a link). Restart the weekly feed (rate_benchmarks → rate_history). Then pitch **the analysis layer**, which is LoadBoot's own: what the national average leaves a one-truck carrier, the deadhead arithmetic, and LoadBoot's published fixed accessorial terms. | Yes, as commentary on public data, credited. |
| B | Leave the reports as they are and pitch only what LoadBoot owns: the fixed accessorial terms and the dispatcher-fee / cost-per-mile guides. No rate numbers in any pitch. | Yes, but a smaller story. |
| C | Pause data pitches. Do directories only (§3) until A ships. | — |

Before **any** pitch uses the margin table, `_BREAKEVEN = 1.90` (`market_reports_module.py`, "a working all-in operating cost") needs a cited source. An editor will ask where $1.90 comes from, and today the page gives no source. I have not checked what a published cost-per-mile study says for 2026, so I am not proposing a replacement figure here.

The drafts in §2 are written for **option A** and assume the attribution fix is live. Under B, delete every rate figure and keep the accessorial and deadhead parts.

## 1. Targets (categories; the owner picks names and finds contacts)

| Channel | Angle | Note |
|---|---|---|
| Trucking newsletters / trade sites (owner-operator readership) | "What this week's national average actually leaves a one-truck carrier" | Do **not** pitch TheTrucker.com with DAT numbers: they are our source. |
| r/Truckers | A useful post with no link (deadhead arithmetic, detention math). The link goes only on the profile. | I could not read the subreddit rules (reddit blocks this session). **Read the rules before posting.** Most trucking subreddits remove self-promotion. |
| Owner-operator podcasts | Guest segment: "Detention, layover and TONU in writing, before the truck moves" | Pitch the person (the founder), not the product. |
| Associations (state trucking associations, owner-operator associations' blogs or magazines) | Guest article: fixed accessorial terms and how a small carrier reads a rate con | Associations rarely link to vendors. Expect a byline link at most. |

Before each send, run `select public.cc_email_can_send('<address>', '<catalog key>')` (CLAUDE.md §6.5). Outreach is not exempt. Contact line: the one sign only, **📞💬 Call or WhatsApp · +1 (815) 365-1168**, never 253-7575 (§7).

## 2. Pitch drafts (option A; do not send until attribution is live)

### 2a. Newsletter / trade editor, email

**Subject:** What $3.07 a mile leaves a one-truck dry van carrier (weekly, free to cite)

Hi {first name},

Every week the national spot averages get reported. What almost nobody prints is what that number leaves a one-truck carrier once operating cost and deadhead come out.

We publish that every week at LoadBoot. One example from the week-45 report, built on DAT's national averages as reported by TheTrucker.com:

- Dry van at $3.07 a mile, against an all-in operating cost of ${cost} a mile, leaves ${margin} a mile, or ${on700} on a 700-mile run.
- Add 140 deadhead miles and the same money is spread over 840 miles, which takes about a sixth off that margin before anything goes wrong at the dock.
- Hotshot at $2.44 leaves the least of any equipment type that week.

Each week's table covers all eight equipment types, with the source named and no week-over-week arrow printed when the underlying method changed. You are welcome to use or chart any of it with a link: {report URL}.

Happy to write a short column on it if that is more useful.

{signature: `dispatch/signatures/hello-signature.html`}

> Fill `{cost}`, `{margin}` and `{on700}` only after the $1.90 figure has a source. Use the latest report, not week 45, once the feed is restarted.

### 2b. r/Truckers, text post (no link in the body)

**Title:** The deadhead math nobody puts on the rate con

Ran the numbers on a 700-mile load paying the same total either way. Load A starts 20 miles from you, load B starts 140 miles away. Load B's per-mile rate looks the same on the board, but you drive 840 miles for it. That is about 17% less per mile actually driven, before fuel on the empty leg.

Rule I use: divide the total pay by loaded plus empty miles, not by loaded miles. A lower-paying load close by often beats a better-paying one far away.

What do you count as acceptable deadhead before you pass?

> Post from the owner's own account, and disclose "I run a dispatch company" if anyone asks. Do not post a link unless the rules allow it.

### 2c. Podcast host, email

**Subject:** Guest idea: detention, layover and TONU in writing before the wheels turn

Hi {host},

I run LoadBoot, a dispatch service and carrier portal for owner-operators. We publish fixed accessorial terms for every load (detention $60 an hour after 2 free hours, layover $250 a day, TONU $250, lumper reimbursed with a receipt) instead of negotiating them load by load.

I'd like to come on and talk through why small carriers lose more money on unpaid dock time than on the line-haul rate, and how to get those terms on the rate con before the truck moves. No pitch for the product; your listeners can use this with any broker.

{signature}

### 2d. Association blog, guest article offer

**Subject:** Guest article for your members: reading the accessorial lines on a rate con

Hi {editor},

I'd like to offer your members a practical 1,200-word piece: what detention, layover, TONU and lumper terms should say on a rate confirmation, the arithmetic of four hours at a dock on a short lane, and what to ask before accepting. It would be original and written for your site, with no product promotion in the body. A one-line author bio with a link is all we would ask for.

{signature}

## 3. Directory listings (exact values; the owner types them)

Values come from the live site and the repo (`terms_module.py`, `about_module.py`, `build_site.py`). **Bold = the owner must supply it; I did not guess it.**

### Shared values

| Field | Value |
|---|---|
| Name | LoadBoot |
| Legal entity | LoadBoot LLC |
| Website | https://loadboot.com |
| Email | hello@loadboot.com |
| Phone / WhatsApp | +1 (815) 365-1168 (never 253-7575) |
| Founder | Muhammad Yaseen |
| LinkedIn | https://www.linkedin.com/company/135138228/ |
| Trustpilot | https://www.trustpilot.com/review/loadboot.com (already exists) |
| Registered address | 30 N Gould St Ste N, Sheridan, WY 82801. This is a registered-agent address, so see GBP below. |
| Founded date | **owner** |
| Employee range | **owner** |
| Logo | `logo-icon.png` (square) and `logo-full.png` (wide), both in the repo root |
| Short description (≤ 160 chars) | Dispatch service and carrier portal for US owner-operators and small fleets. Flat 5% when we book the load. Brokers post loads free. |
| Long description | LoadBoot is a US trucking platform for owner-operators and small fleets. A dedicated dispatcher finds and negotiates loads for a flat 5% of the load when LoadBoot books it. Carriers get one portal for rate confirmations, GPS pickup and delivery proof, documents and settlement statements. Detention, layover, TONU and lumper terms are published and fixed rather than renegotiated per load. Brokers post loads free to FMCSA-verified carriers, and shippers can ship direct. |
| Categories to choose | Logistics · Freight / Trucking · Transportation software (pick the closest each site offers) |

### Per site — what ALREADY exists (checked 4 Dec, after the owner said most were done)

| Site | Status | Evidence | Next |
|---|---|---|---|
| **Crunchbase** | Live since 28 Jul | `docs/seo/OFF-PAGE-PACK-2026-08-28.md`: crunchbase.com/organization/loadboot, verified 28 Aug. A web search on 4 Dec did not return it, and Crunchbase blocks automated fetches. | Owner: open it in a browser and check that the description and logo match the shared values above |
| **Capterra / GetApp / Software Advice** | **Live** | capterra.com/p/10050953/LoadBoot, getapp.com/all-software/a/loadboot, softwareadvice.co.uk/software/558515/LoadBoot (plus capterra.in/.ca/.co.uk/.com.au and getapp.ca/.co.uk). All show **0 reviews**. | Reviews, not a new listing |
| **AlternativeTo** | Live since 29 Jul | OFF-PAGE-PACK, verified 28 Aug | — |
| **Trustpilot** | Live, **0 reviews** | trustpilot.com/review/loadboot.com | Reviews |
| **G2** | **Not found** | Two web searches on 4 Dec returned no LoadBoot page on G2, and g2.com blocks automated fetches. | Owner: search "LoadBoot" on g2.com. If it is missing: sell.g2.com → Create a Profile → request form (free; G2 verifies it in about 3–5 business days, then you claim it) |
| **SaaSHub** | Unknown since Aug | Blocks automated fetches | Owner: check in a browser |
| **Google Business Profile** | **Do not create** with today's facts | Google's guidelines (support.google.com/business/answer/3038177): "If your business rents a physical mailing address but doesn't operate out of that location, also known as a virtual office, that location isn't eligible", and "Service-area businesses can't list a 'virtual' office unless that office is staffed during business hours." The Sheridan WY address is a registered agent's, and LoadBoot serves carriers remotely. | Revisit only if there is a real, staffed US office |

**What is actually missing is reviews, not listings.** Every profile shows 0 reviews. Ask real customers (carriers who have hauled a load through LoadBoot) to leave an honest review on Capterra or Trustpilot. Never write reviews yourself, never pay for them, and never ask staff or friends. Both sites remove those, and fabricated reviews are against FTC rules.

## 4a. Update 4 Dec (later): attribution is LIVE on the report pages

Commit 2aac341: every rate table on the report pages names its source (see LEDGER, 4 Dec, item 6 part 2). One correction to §0: **only dry van, reefer and flatbed are DAT's numbers.** The other five equipment types are LoadBoot estimates derived from them by fixed ratios (`app_private.mkt_derive`). Any pitch that quotes step deck, conestoga, power only, box truck or hotshot must call them LoadBoot estimates, never DAT figures. The §2 drafts can go once the owner has read them against this; the feed restart (weeks 46–48 missing) is still open and waits on the owner.

## 4. What is NOT done here and needs another session

- The attribution fix and the weekly feed restart (option A). That means `market_reports_module.py` copy, the hubs, and whatever job moves `rate_benchmarks` into `rate_history`. Report pages are not tested pages or controls, but the rate hubs **are** under measurement (dry-van, reefer and step-deck are the controls). Touching hub copy breaks the controls. Put the source line on the report pages only, or wait until the re-checks have been read.
- A source for the $1.90 operating cost.
