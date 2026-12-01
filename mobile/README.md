# LoadBoot native app (React Native + Expo)

One codebase for Android and iOS. Lives beside the website and the web apps; nothing in
`app/`, `tools/twa/` or `tools/ios/` depends on it, and Netlify publishes only `/site`.

- Expo SDK 58, Expo Router (file-based routes in `src/app/`), TypeScript.
- Test builds use the package `com.loadboot.app.dev` so they install next to the live
  Play app (`com.loadboot.app`). The real package name comes back at release time.
- Backend: **staging by default** (`src/lib/env.ts`). A build talks to production only
  when it is built with `EXPO_PUBLIC_LB_ENV=production`.
- Design tokens: `src/theme/tokens.ts` (mirrors `app/shared/tokens.css` and
  `app/shared/theme.css`). UI kit: `src/components/ui.tsx`.

## Daily use (Windows laptop, Android phone on USB)

```bash
npm install
adb reverse tcp:8081 tcp:8081
npx expo start --dev-client --localhost
```

Then open the "LoadBoot Dev" app on the phone. A new native build is only needed when a
native module or `app.json` changes:

```bash
npx eas-cli@latest build --profile development --platform android
```

## Checks

```bash
npx tsc --noEmit
npx expo lint
npx expo-doctor
```
