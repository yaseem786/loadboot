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
