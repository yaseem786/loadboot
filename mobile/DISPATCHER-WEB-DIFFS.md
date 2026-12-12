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
