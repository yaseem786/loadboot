# Dispatcher portal — where the native differs from the web

The owner's rule: web and native end up the same. Each line here is a native difference the web is to copy later
(or, where marked, a difference that only exists because a phone is not a browser).

| Screen | What differs | Kind |
|--------|--------------|------|
| 0.4 Sign-in | The desktop brand panel (`AGENT_BRAND`) is not drawn; the phone web hides it too. | phone only |
| 0.4 Sign-in | "All portals" opens the app's Launch page (web: `/app/?choose=1`). | phone only |
| 0.2 URL capture | `?ref=` / `?join=` / `?ack=` have no URL in the app; the track comes only from the chooser, and no `ref` is sent at sign-up. | phone only (until app links) |
| 0.7 Confirm card | Third tick line says "Open the link on this phone and it brings you straight back." (same as the native carrier card). | native wording |
| 0.4-0.6 | "All portals", "‹ Change track" and the country rows are at least 44 px tall. | finish |
| 0.12 Portal hold | "Access restored? Reload" checks the hold again in place (an app has no page reload). | phone only |
| 0.12-0.14 | The emoji in the chip and buttons (⚠ 💬 ✉ 📞💬 📞) are line icons; the emoji are dropped from the words. | finish |
| 0.13 Phone gate | "Later" lasts until the app is closed (web: sessionStorage, until the tab closes). | phone only |
| 0.13 Phone gate | The number is re-checked when typing ends or the country code changes (web: the field's change event). | phone only |
| 0.13 / 0.15 | The country code is a 44 px row that opens a Sheet with the same list, "Country code" first (web: a select). | finish |
| 1.3 Navigation | Always opens on Dashboard; no `#tab` in an address, so no deep link to a tab yet. | phone only (until app links) |
| 1.4 Shell | No desktop sidebar or side rail; name, email and Sign out are in the drawer, as on the phone web. | phone only |
| 1.6 Bell | The list opens as a Sheet titled "Notifications" (web: a dropdown under the bell). Rows are at least 44 px. | finish |
| 1.7 Drawer | The three numbers sit in one row of equal tiles, each at least 44 px. | finish |
| 1.8 Settings | Card titles use a navy line-icon tile; the emoji in titles, the status pill and "⬇" are dropped. Signed PDFs open in the phone's print / save-as-PDF page (web: a printable tab). | finish |
| 1.8 Settings | Tax form PDF: business name, citizenship, classification and date of birth show "—" here; the web fills them from the open Verification Center form (`window.__agw`) when that page was visited first. | phone only |
| 1.9 Theme | One theme setting for the whole app (`lb_theme`); the web keeps a separate one for the agent portal (`lb_theme_agent`). | phone only |
| 1.3 / 1.5 | Referral pages (Referral, My Referrals, Earnings, Payouts, Verification) show a "use the website for now" card; owner decision pending. | not built (out of scope) |
| 2.1 Dashboard | If `dispatcher_my_status` fails, a "Could not load your dispatcher profile" card with Try again shows (web: the blank application form). Pull down to refresh on every status page. | finish |
| 2.1 Dashboard | Loading is a skeleton (web: "Loading…" text). | finish |
| 2.2 Application | A missing required field also shows a warning toast, opens its section and scrolls to it (web: inline line + scroll + focus). | finish |
| 2.2 / 2.4 Uploads | A "Take photo" button sits beside "Choose file" for the CV and the ID (camera). | phone only |
| 2.2 Application | Checkboxes are 44 px rows; the three `<details>` sections are 48 px collapsible rows. | finish |
| 2.4 ID card | Once past the application with no ID on file, the card folds to one line "Government ID still needed — tap to upload" (web folds it only on narrow screens; a phone is always narrow). | phone only |
| 2.5 Cards | Emoji in card titles, pills and banners are line icons in tinted tiles; the words are unchanged. | finish |
| 2.6a Skills test | Paste is detected as one change of 25+ characters (an app has no paste event), and the copy/paste menu is hidden on written answers. | phone only |
| 2.6a Skills test | "Away" is counted when the app goes to the background (web: tab hidden / window blur). | phone only |
| 2.6a Skills test | The submit confirm is a Sheet (web: a centred dialog). The score ring is drawn as a circle stroke (web: conic gradient). | finish |
| 2.6a Skills test | No "leave site?" prompt: answers are flushed when the screen closes or the app goes to the background. | phone only |
| 2.8 Choose carrier | The fleet book, the choose confirm and "Withdraw this choice?" are Sheets (web: overlays). Fleet book rows stack label over value. | finish |
| 2.8 Choose carrier | The two tabs are a segmented control at the top of the page. | finish |
| 2.x / 3 | Dark mode: the web's `var(--lbc-x-role, literal)` fallbacks are filled in on the phone (`useAx`), so text and borders never go blank in dark. | finish |
| 3.2 Status card | The "Your dispatcher status" card folds to its header above the workspace (web does this under 900 px only). | phone only |
| 3.2 Workspace | The open tab is kept while the app runs (web: sessionStorage). | phone only |
| 3.3 Load | A failed refresh keeps what is on screen and shows a red toast; the error card shows only when nothing was loaded yet (web: the whole body becomes the error). | finish |
| 3.6 Links | `openWorkspaceLink(path)` takes the same `#dashboard/<tab>/<target>` paths (for push taps); nothing in the app sends them yet. "Log a booking for this truck" uses `bookings/new/<truck id>`. | phone only |
| 3.10 Chrome | The header, bottom bar, drawer and More sheet are the web's phone versions; there is no desktop tab row. | phone only |
| 3.14-3.19 Trucks | The truck spec accordion shows "· N to ask" in its header and holds guide 3 (web: guide 3 sits above the grid, outside the fold). | finish |
| 3.14 Work sheet | A cell being filled in takes the full row; the catalog's answers are tap chips under the input (web: a `<datalist>`). | finish |
| 3.14 Work sheet | Saving a cell updates the sheet in place and re-reads the feed 4 s later, as the web does. | same |
| 3.16 Prefs | "Owner note" is printed once (web prints it twice). Owner to confirm. | finish |
| 3.18 Phone numbers | A tap never opens the phone's own dialer (contact rule): it says to call from the LoadBoot phone; a long press copies. The web's `tel:` link goes to the LoadBoot softphone, which the app does not have yet. | not built yet (dialer) |
| 3.19 Availability | "Empty from" and "Must be home by" use the phone's day and time pickers, read as US Eastern; the field shows " ET". | finish |
| 3.4 Tabs 5 | Board, Packet and My KPIs show a "use the website for now" card until section 5 lands (Bookings, Brokers, Money, Messages are built). | not built yet |
| 3.9 / 3.14 | The ✓ and ⏳ in the availability boxes are line icons; the words are unchanged. | finish |
| 4.1 / 4.6 / 4.7 | Bookings, broker book and commission ledger are cards (web: table rows); every column is still shown, label over value. | phone only |
| 4.2 Booking sheet | The action buttons sit in pairs or full width (web: one wrapping button row). Same buttons, same order, same rules. | finish |
| 4.2 Booking sheet | The trip panel repaints in place after an action; the sheet stays open (same as web). Its Refresh is a 44 px icon button labelled "Refresh trip". | finish |
| 4.2 / 4.5 RC file | The file input is a field with "Choose file" and "Take photo" (camera; hidden on web preview). | phone only |
| 4.2 Copy message | If the clipboard fails, the "Dispatch message" sheet shows the text (same as web). Copy also gives a light haptic. | finish |
| 4.5 Log a booking | Broker name suggestions are tap chips under the field (web: a `<datalist>`); a tap also fills the rep, phone and email like the web blur does. | finish |
| 4.5 Estimate | "Estimate" geocodes both "City, ST" first, so it fills the miles. On the web this button never works (it passes the raw text to `roadMiles`). Owner to confirm the fix stays. | owner decision |
| 4.5 RC reader | The ⚠ / ✓ marks in the RC result box are line icons; the warnings toast keeps the web text as written. | finish |
| 4.8 Messages | The tab badge clears on the next feed load; the thread picker drops the (n) as soon as the thread has loaded. | same |
| 4.8 Messages | Full screen is the carrier app's full-screen chat (close, initials, "You · the carrier · LoadBoot"). | phone only |
| 5.1 Board | "Loading the board…" / "Loading…" are skeletons. | same data, no spinner text |
| 5.1 Board | Emoji in the board lines (👁 ➜ ⚠ 🔔 ⏳ ✓ 🚩 ◐ ● ⏸ 🔒) are line icons in front of the same words. | finish |
| 5.1 Board | The Delete posting button is a 44 px icon button (×) with the label "Delete posting". | touch target |
| 5.1 Post a load | The broker company list (`datalist`) is a row of up to 5 matching broker chips under the field. | phone has no datalist |
| 5.1 Post a load / truck | Date inputs are a native date picker (YYYY-MM-DD, Eastern as on the web). | phone |
| 5.1 Post a load | Estimate, auto-miles on leaving origin/destination and auto-deadhead work (they never work on the web: `roadMiles` gets strings). Same owner decision as the 4.x Estimate fix. | owner decision |
| 5.1 Post a load | Hazmat and Factoring OK are 44 px check rows; carrier and requirement toggles are 44 px chips with a tick. | touch target |
| 5.1 Board | The confirm for Request to book / Withdraw / Delete opens over whichever sheet is open (details or matches), as the web's stacked modal. | same |
| 5.2 KPIs | The tile tooltip text shows as a small line under the label. | phone has no hover |
| 5.3 Packet | The card icon is the clipboard line icon (the web uses a paperclip, not in the icon set). | icon set |
| 0.1 Splash | No "Agent Portal" splash page: the app's own start screen, then the portal skeleton. The 20 s watchdog card shows over the skeleton (title "Agent Portal"), and "Try again" re-runs the start-up reads (web: reloads the page). | phone only |
| 1.11 Tour | Progress is kept in the app (AsyncStorage, same key `lb_tour.agent.v1`). The "?" panel has no Live chat row (the agent web has none either); "Contact support ›" opens Settings as on the web. | same |
| 1.11 Tour | Every agent with the dispatcher track gets the dispatcher flow; the web's "both" flow (referral stops) and the referral-only flow are not built. | not built (out of scope) |
| 1.11 Tour | "Your dispatch workspace" points at the workspace bottom bar (the web's tip already says so on a phone); "Your numbers" at the Today tiles. | phone only |
| 1.12 Theme | The top bar keeps the shared cp.ts opacity (0.96 vs the web's 0.92); cp.ts is the carrier theme, so it is not changed for this portal. | shared theme |
| 1.12 Theme | Dark mode has no blue and orange radial glows behind the page; a plain navy page. | phone only |
| 0.5 Tracks | The dispatcher and "both" track icons take their colours from the theme link / ok tokens, as the web's CSS vars do. | same |
| 0.12 / 0.14 | Emoji on the hold page and in phone verify (📞💬, 💬, 📞) are line icons (phone, chat). | no emoji |
| 5.4 Fill | Cell tooltips (Carrier / LoadBoot lock, "Suggested · pending") show when the pill is tapped and as the accessibility hint; phones have no hover. | phone only |
| 2.9 Workspace | A tab that throws while drawing shows the "Workspace unavailable" card for that tab only; changing tab tries again. | native extra |
| 4.9 Chat | The Messages tab uses the app's shared ThreadChat (the carrier's chat). Its 🌐 / 🕓 marks stay as they are, because the shared component is not changed from this portal. | shared component |

| 3.2 / 4.10 Realtime | Built in lib/agent-live.ts (supabase-js Realtime, no new package): same channel, presence and hint types; the Messages chat reports a sent message through a new optional `onSent` prop on the shared ThreadChat (carrier use unchanged). | same |
| 5.5 Mail | One composer at a time ("Finish or close a draft first" still shows; a send waiting on Undo counts as open). No Minimise / Full screen; Send sits in the composer header. | phone only |
| 5.5 Mail | "Sending…" + "Undo" is an inline bar (toasts here cannot hold a button), on the thread or at the top of the tab. | phone only |
| 5.5 Mail | HTML mail renders in a WebView with JavaScript off, the web's content policy and images blocked until "Show images"; links open in the system browser (http(s)/mailto/tel). The mail sits on a white card in both themes; height is estimated (max 62% of the screen, scrolls inside) plus an "Open full screen" reader. | native |
| 5.5 Mail | Row hover actions are a long-press sheet (with "Select"); checkboxes show in selection mode with "Clear selection". Insert link is a sheet with an error line for a bad link (the web ignores it silently); send without a subject asks in a sheet. Attachments open the share sheet. No drag-and-drop or arrow keys. The account card shows above the folders. | phone only |
| 5.5 Mail | The mailbox stays mounted (hidden) while other tabs are open, like the web's one persistent instance. | same |
| 5.6 Dialer | Voice runs the web's own Telnyx SDK inside a hidden WebView; every screen is native. Speaker cannot be switched from the WebView (the button shows a note). No "Active in another tab" and no title flashing. | native |
| 5.6 Dialer | A call while the app is in the background relies on the WebView staying alive plus a local notification; no CallKit / ConnectionService. Call alerts use the app's push registration (not yet checked that the server's dialer alerts reach app tokens). The mic picker shows only when the WebView lists microphones. | phone only, to verify on a device |
| 5.6 Dialer | App wording for the mic-blocked message, the push note, the headset tip, the guide ("in the app") and composer placeholders; terms acceptance sends `p_device` = "LoadBoot native · <os> <version>". Long-press Reply/Copy instead of swipe / double-click; no WhatsApp Full screen / Shrink. WhatsApp voice notes go as m4a. | phone only |
| 5.6 Dialer | A phone number tap (Tel) calls through the LoadBoot line when the dialer is on; otherwise the same note as before (never the personal phone). Sign out during a live call says "Finish the current call first." | same rule |
| 1.11 Tour | The "both" tour flow stays out: its stops point at the referral pages, which are outside the dispatcher track. | not built (out of scope) |
| 5.6 Dialer / 5.5 Mail | Native-only safety net: on any non-production build (staging, dev build) calls, texts, WhatsApp and email go out only to the contacts in EXPO_PUBLIC_LB_TEST_CONTACTS (empty = everything blocked). Production builds unchanged. | native only (owner, 13 Dec) |

_15 Dec 2026: branch merged to main (main 11335cd folded in). Native runtime android 5b36f202, ios aa4766d7; Beta needs the new APK built from main._
