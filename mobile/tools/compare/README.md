# Web ↔ native comparison tools

How each native screen is checked against the web portal (used for part 1, 2 Dec 2026).

- `web.mjs <auth|dash> <off|on>` — runs the REAL web carrier portal from disk in Playwright
  (360 px phone), with canned server answers (the `RPC` table), no login needed. `steps.mjs`
  takes screenshots into `ref/` and dumps computed CSS (`ref/css-*.txt`); `STEPS=./steps2.mjs`
  measures pills, cards, buttons and the `--lbc-x-*` roles. `off` = light, `on` = dark.
- `nat.mjs <auth|dash> <off|on>` — the same canned answers against the native app's browser
  preview (`CI=1 npx expo start --web --port 8081` in `mobile/`; restart it after every file
  change; copy `tools/compare/trip-map.stub.tsx` over `src/app/trip-map.tsx` while it runs — MapLibre has
  no web build — and put the real file back before committing; `node nat.mjs tripmap off` drives the stub's
  docs / POD / emergency hand-offs to My Loads). Screenshots go to `nat/`.
- Load Board: `STEPS=./steps3.mjs node web.mjs loads <off|on>` then `node nat.mjs loads <off|on>`
  (Requests tab, Available tab with filters open, the Details sheet).
- Post your truck: `STEPS=./steps4.mjs node web.mjs post <off|on> '#tab/loads'` then `node nat.mjs post <off|on>`
  (quick post, full form, backhaul, edit, and one post through to the toast).
- My Loads: `STEPS=./steps5.mjs node web.mjs trips <off|on> '#trips'` then `node nat.mjs trips <off|on>`
  (list, a card with its panels open, POD + rating, and every popup).
- Fleet forms: `STEPS=./steps6.mjs node web.mjs fleet <off|on> '#fleet'` then `node nat.mjs fleet <off|on>`
  (Add driver, Add truck, the Hotshot + Frozen + Liftgate variant, a refused save).
- Fleet page: `STEPS=./steps7.mjs node web.mjs fleetpage <off|on> '#fleet'` then `node nat.mjs fleetpage <off|on>`
  (the page, invite, invite-ready, manage access, driver documents, log service, ELD steps).
- Finance: `STEPS=./steps8.mjs node web.mjs finance <off|on> '#finance'` then `node nat.mjs finance <off|on>`
  (the three numbers on top, seven sections, an open trip statement, the cost model, factoring, the fuel import,
  the statement, the pay panel opened from the card's Pay button, the factoring packet; the web run ends with desktop shots).
- Documents: `STEPS=./steps9.mjs node web.mjs docs <off|on> '#documents'` then `node nat.mjs docs <off|on>`
  (the page, My uploads, the Submit sheet, W-9 steps 1–2, the agreement, the FMCSA sheet).
- Onboarding: `STEPS=./steps10.mjs node web.mjs onb <off|on> '#onboarding'` then `node nat.mjs onb <off|on>` (each step;
  the web jumps with `lb:onb:jump`, the native run enters through "Fix now →" on the Documents step, goes Back to step 1
  and walks forward with Save & continue, incl. two refused continues and the done card).
- Onboarding entry (no step asked for): `STEPS=./steps38.mjs node web.mjs onb <off|on> '#onboarding'` then `node nat.mjs onbst <off|on>`
  (canned stage in_review → the application status page; `DOCSMIX=1` = one rejected document; `STAGE=pending` → the wizard opens where the
  carrier stopped). The steps10 web walk needs `STAGE=pending` since 13 Dec 2026, or it lands on the status page.
- Smooth loading: `SLOW=1 node nat.mjs smooth <off|on>` (every canned answer waits 0.3–1.5 s like a phone network):
  the first dashboard (placeholders, then the whole page at once) and instant revisits of Account and Dashboard.
- Cold start (no boot spinner): `SLOW=1 node nat.mjs <boot|bootdrv|bootsusp|bootoff> off` — a first visit, then a reload that
  draws from the kept answers; `bootsusp` = driver paused meanwhile (fresh answer → Access paused), `bootoff` = no network on the reload.
- Account: `STEPS=./steps11.mjs node web.mjs acct <off|on> '#account'` then `node nat.mjs acct <off|on>` (enters
  through the drawer head, the page, the dispatch form open, the payout sheet, the auto-pay confirm, a chip jump).
  `NEST=1 node nat.mjs docs off` also lists any button inside a button (a web-only warning).
  `lib.mjs` holds the screenshot/CSS-dump helpers for new step files; `trim.py` / `cut.py` shrink tall screenshots for reading.
- Real staging: `LB_PASS=… node live.mjs <finance|fleet|dash|docs> <off|on>` signs in as `carrier-owner@lb.test` (or
  `LB_EMAIL`) and walks the native preview against the real staging server (requests relayed through curl,
  table writes dropped). Password from the owner only, never written in a file. Screenshots go to `live/`.
- My Profile: `STEPS=./steps16.mjs node web.mjs <prof|profn> <off|on> '#profile'` then `node nat.mjs <prof|profn> <off|on>`
  (approved carrier with canned FMCSA rows — data.transportation.gov is answered from `FMCSA_ROWS` — and each of the 7 tabs; `profn` = no DOT yet).
- Scan to PDF → destinations: `STEPS=./steps27.mjs node web.mjs docs <off|on> '#documents'` then `node nat.mjs scan <off|on>`
  (ready card, "Where does this PDF go?", the Submit dialog with the PDF in it, the trip list and the kind step; the web run
  prints every storage path and upload RPC body). The native run needs `photosToPdf` stubbed for the browser (no expo-print
  there) — put it back before committing.
- Post your availability, premium sheet (17 Dec 2026): `QP=plain|coi STEPS=./steps-qp.mjs node web.mjs premb <off|on> '#loads'` then
  `QP=plain|coi node nat.mjs premb <off|on>` (truck cards with their driver, + Add driver and back, the insurance truck or
  "+ Add another truck" at the end, the posting form's "+ Add another truck"). Screenshots go to `qp/`.
- Native-only checks (no web twin yet): `node nat.mjs tour off` (the guided tour, one screenshot per stop), `node nat.mjs radius off` (radius search), `node nat.mjs dispost off`
  (dispatcher-posted load, stops popup, broker packet), `node nat.mjs draft off` (posting-form draft recovery).
- Safety: `STEPS=./steps19.mjs node web.mjs safe <off|on> '#safety'` then `node nat.mjs safe <off|on>` (the page, the
  report sheet empty and with a kind + need picked).
- Alerts: `STEPS=./steps20.mjs node web.mjs alerts <off|on> '#notifications'` then `node nat.mjs alerts <off|on>` (All, Unread,
  Needs you, a swipe with CDP touch events — a mouse drag does not reach the responder system — Fix it → My Loads, Mark all read).
- Deep links: `node nat.mjs deep <off|on>` (from Alerts: #documents/insurance, #fleet/add-truck, #account/payments).
- Dashboard Notifications card (= the Alerts row): `STEPS=./steps21.mjs node web.mjs alerts <off|on> '#dashboard'` then `node nat.mjs dashn <off|on>`.
- Push taps: `node nat.mjs pushtap <off|on>` (#documents/w9, #account/security, an unknown tab → Alerts, #trips). Needs a temporary
  `__lbPushTap` hook in `src/lib/push.ts` while it runs (see the comment in nat.mjs); take it out before committing.
- Set a new password (0.5): `STEPS=./steps22.mjs node web.mjs auth <off|on> '#access_token=x&type=recovery'` then
  `node nat.mjs <reset|resetbad> <off|on>` (too short, no match, saved → Dashboard; `resetbad` = expired link → Back to sign in).
- Driver invite (0.9): `STEPS=./steps23.mjs node web.mjs <inv|invold|invbad> off 'driver-invite.html?t=ab12cd34ef56ab12cd34ef56ab12cd34&c=c0ffee00c0ffee00'`
  then `node nat.mjs <inv|invold|invbad|invjoin> off` (open invite: form → too short → fast-path join → Open LoadBoot; replaced link =
  sign-in only; invalid link; `invjoin` = signed-in unlinked driver → Join now → joined → driver Today). The page is always dark.
- Driver mode (2.19): `STEPS=./steps24.mjs node web.mjs drv <off|on> '#dashboard'` then `node nat.mjs drv <off|on>` (Today, Me, Earnings,
  Documents, Fleet for a driver with every optional permission; `off` also saves the phone and uploads a CDL through the sheet —
  `RPCLOG=1` prints the calls and the storage path).
- Boot sheets: `STEPS=./steps25.mjs node web.mjs <sms|smserr> <off|on>` then `node nat.mjs <sms|smserr> <off|on>` (the one-time
  SMS opt-in card, then "Yes, text me"; `smserr` = the server refuses it).
- Two-factor check (0.6): `STEPS=./steps26.mjs node web.mjs mfa <off|on>` then `node nat.mjs mfa <off|on>` (the gate, a short code,
  a refused code, then 123456 → the portal; the canned verify hands back an aal2 token).
- Premium pass (7 Dec 2026, native-only, no web twin): `node nat.mjs <prem|premb> <off|on>` (prem = a brand-new carrier with no truck, driver or
  document; premb = an approved one: Dashboard, the lanes sheet, Fleet, Account) and `node nat.mjs unconf off` (sign-in with an
  unconfirmed email → the confirm card → Send again → a fresh sign-up).
- Premium pass on the web (7 Dec 2026): `web.mjs` has the same `prem` / `premr` / `premb` / `unconf` modes as `nat.mjs`, `W=1280` runs it at
  laptop width, and `OUT=<dir>` picks the screenshot folder. Step files: `steps28.mjs` (unconfirmed sign-in with mode `unconf`; two-factor set-up
  with mode `sett` and `'#settings'`), `steps29.mjs` (Account status card, `'#dashboard'`), `steps30.mjs` (Know your number + preference questions,
  `'#dashboard'`), `steps31.mjs` (Fleet, `'#fleet'`), `steps32.mjs` (Account, `'#account'`). Each takes a `PRE=`/`PFX=` file-name prefix (see its first lines).
- Fleet plan + Fleet optimization cards (7 Dec 2026): `STEPS=./steps33.mjs OUT=<dir> PRE=<before|after> node web.mjs <prem|premn|premb> <off|on> '#fleet'`
  then `node nat.mjs <prem|premn|premb> <off|on>` (prem = no truck, premn = a free truck and nothing on the board fits, premb = a plan + 90 days of trips).
- `python3 side.py ref/x.png nat/x.png out.png [scale]` — web left, native right.

Run from a folder where `playwright` resolves (e.g. a scratch folder with
`node_modules` linked to the global install). To check a new screen, add its RPC answers
to the table in `web.mjs` and its selectors/steps to `steps.mjs` / `nat.mjs`.
- Favorite lanes sheet with the onboarding where/lane picker (13 Dec 2026): `STEPS=./steps-lanes.mjs node web.mjs match <off|on> '#account'`
  then `LANES=1 node nat.mjs match <off|on>` (saved picks, exact states, a lane, and the saved body — the canned "Texas" must leave as TX).
- COI certificate-holder popup: `COIMISS=1 STEPS=./steps-coi.mjs node web.mjs onb <off|on> '#onboarding'` then `COI=1 node nat.mjs onb <off|on>`
  (no card on the row; Upload opens the popup; its main button goes on to the file picker).
- Dispatcher workspace (13 Dec 2026): `STEPS=./steps-agws.mjs node web.mjs agws <off|on>` then `node nat.mjs agws <off|on>` — an active,
  verified dispatcher (Dana Reyes, canned `AGWS` answers: two carriers, three trucks, bookings in four states, board, posts, KPIs, packet)
  lands on the workspace; screenshots `agws-landing` then `agws-<tab>` for Today, Trucks, Bookings, Board, Brokers, Money, Messages,
  My KPIs and Packet (bar tabs directly, the rest through More). A tab it cannot find is logged and skipped. All data is made up.
- ELD card states: `ELD=wait|tok|fail STEPS=./steps-eld.mjs node web.mjs fleetpage <off|on> '#fleet'` then `ELD=… node nat.mjs fleetpage <off|on>`
  (a webhook that never received anything, a saved token before its first poll, a failing token).
- Onboarding required blanks (red after a refused Continue): `NEW=1 COIMISS=1 STEPS=./steps-req.mjs node web.mjs onb <off|on> '#onboarding'` then
  `REQ=1 NEW=1 node nat.mjs onb <off|on>` (each step: Continue with the answers empty, which ones turn red, typing clears one).
- Popup forms' required blanks (Add driver, Add truck, the posting form): `STEPS=./steps-req2.mjs node web.mjs fleet <off|on> '#fleet'` and
  `STEPS=./steps-req2.mjs node web.mjs post <off|on> '#tab/loads'`, then `REQ=1 node nat.mjs <fleet|post> <off|on>`.
- Onboarding step 5 (Documents) as a whole: web `NEW=1 COIMISS=1 STEPS=./steps-docstep.mjs node web.mjs onb <off|on> '#onboarding'`, native `DOCSTEP=1 node nat.mjs onb <off|on>`; upload wording + Change replacing a file: `NEW=1 STEPS=./steps-docup.mjs node web.mjs onb off '#onboarding'`.
