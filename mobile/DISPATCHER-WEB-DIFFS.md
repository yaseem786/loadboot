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
| 0.12 | "Access restored? Reload" reloads the page | Checks the hold again in place (an app has no page reload) |
| 0.12 / 0.13 / 0.14 | Emoji in the chip and buttons (⚠ 💬 ✉ 📞💬 📞) | Line icons in the chip and buttons; the emoji are dropped from the words |
| 0.13 | "Later" is kept in sessionStorage (until the tab closes) | Kept until the app is closed |
| 0.13 | The number is re-checked on the field's change event | Re-checked when typing ends or the country code changes |
| 0.13 | The country code is a select | A 44 px row that opens a Sheet with the same list ("Country code" first) |
