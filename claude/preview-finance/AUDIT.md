# Finance page — audit of every tab and card (11 Dec 2026)

Design only. No app code was changed. Preview: `index.html` / `preview.png` in this folder.

Sources read: web `app/carrier/app.js` 7493–8387 (`loadFinance`), native `mobile/src/screens/finance.tsx`,
`finance/earnings.tsx`, `finance/money-in.tsx`, `finance/books.tsx`, `mobile/src/lib/finance.ts`.
Web and native have the same tabs and the same cards today. A driver login does not see this page
(web `DM.renderEarnings`, native `DriverEarnings`) — not part of this audit.

## What is wrong today

1. **Two cards sit under every tab.** "Factoring" and "LoadBoot fee invoices" are drawn below whichever tab is
   open, so Payroll, Taxes and the rest all end with the same two long cards. No tab has one clear subject.
2. **"Cash position" answers the wrong question.** It is titled "trucking pays in 30–45 days — watch the gap"
   and shows AWAITING PAYMENT / OVERDUE 30+ DAYS / PAID. But it adds up `gross` from `cc_pocket_invoices`,
   and the `status` there is the status of LoadBoot's own 5% fee invoice (the same rows drive "Pay now").
   So "awaiting payment" really means "loads whose LoadBoot fee you have not paid", not "brokers who have not
   paid you". The real broker money is in the card above it (`pay_due_items` / `pay_my_transfers`).
3. **Cards with no action:** Invoice status (donut), Dispatch fees over time (bars), "Your books, done for you"
   (advert text).
4. **Icons are mixed:** some titles have a line icon, some an emoji, some nothing; native buttons have no icon
   component at all, only emoji typed into the label.
5. **Web builds two cards it never shows** ("Profit & Loss (this month)", "Per-trip P&L") and still calls
   `carrierPnl()` for them on every visit.

## Today → proposed

| Today (tab → card) | Question it answers | Action | Proposed |
|---|---|---|---|
| Earnings → Earnings hub | What did I keep, per trip? | 7d/30d/90d, cost model, add trip line | Keep. Split into "Net profit" and "Trip by trip". |
| Money in → Owed & in flight | Who owes me, when does it land? | Request payment, dispute, I received it, view receipt | Keep. Add the Due → Sent → Received line. |
| Money in → Cash position | (wrong numbers, see 2) | none | **Remove.** The top "Owed to you" number replaces it, from the real receivables. |
| Money in → Invoice status donut | How many fee invoices are paid/due/draft | none | **Remove.** The Fees tab shows the same thing as a list. |
| Money in → Account statement | What is my account with LoadBoot? | CSV, PDF, settlement PDF | **Move to Fees** as the "Statement" button. |
| Costs → Fuel card import | Get fuel purchases in without typing | Import CSV | **Merge into Expenses** as a button. |
| Costs → Expenses | Where is my money going? | Add, delete, change month | Keep. |
| Costs → Dispatch fees over time | How have my fees moved | none | **Merge into Fees** as the small bars on "Due to LoadBoot". |
| Accounting → Your books, done for you | (advert) | none | **Merge into the QuickBooks card** (shown only when not connected). |
| Accounting → QuickBooks Online | Are my books syncing? | Connect, Sync now | Keep. Tab renamed **Books**. |
| Accounting → Accounting export | Give my accountant the files | Export CSVs | Keep. |
| Taxes → Tax centre | What to set aside, what to deduct | none (read-only worksheet) | Keep. |
| Taxes → IFTA state miles | Is my quarter ready to file? | Save state miles, change quarter | Keep. |
| Payroll → Payroll | What do I owe my drivers? | Add, mark paid, delete | Keep. |
| Every tab → Factoring | Where do brokers send my money? | Activate, update remit-to, per-broker switch, release | **Move to Money in only.** Short card; the long forms open in a sheet (web: `openDrawer`). |
| Every tab → LoadBoot fee invoices | What do I owe LoadBoot? | Pay now, PDF, factoring packet, dispute | **Own tab: Fees.** Orange dot on the tab when something is due. |
| Above tabs → "Your books live here too" | (first-visit pointer to 4 tabs) | 4 jump rows, hide | **Remove.** Each tab now states its own purpose under the tab bar. |

## New page shape

- **Page purpose line:** "Your money — earned, coming in, to pay".
- **Three numbers that stay on top:** Net profit (30 days) · Owed to you · You owe LoadBoot. Each opens its tab.
- **Seven slide tabs, each with an icon:** Earnings · Money in · Fees · Costs · Taxes · Payroll · Books.
  Swipe left/right changes tab; the bar slides with it.
- **Every card head:** icon chip + title + one line saying what the card is for.
- **Every button:** a line icon + label (no emoji in labels).

## Found on the way — needs the owner's answer

- The fee-invoice PDF (web `app/shared/ui/printDoc.js:155`, native `mobile/src/lib/finance.ts:152`) has bank
  details typed into the code ("JPMorgan Chase · Acct 7700123456 · Routing 021000021"). The "Pay now" panel
  reads its remit-to from the database (`pay_instructions`) instead. If the two differ, a carrier reading the
  PDF sends money to the wrong place. Not checked: whether that account number is the real one.
