// What a person taps, per phone maker, so Android stops killing LoadBoot in the background (bl_comm_0632).
//
// Source: dontkillmyapp.com, the maker pages read on 6 Dec 2026 — menu words kept as those pages write them.
// Not guessed. Where a page gives no text path (Samsung Android 13+, MIUI 10-12, OnePlus auto-launch) the step sends
// the person to Android's own battery list instead of inventing a path.
//   - itel and Infinix have no page (404). They are Transsion phones like Tecno, so the Tecno page is used, plus what the
//     owner's itel A60s showed on 6 Dec 2026 (Phone Master → Auto-start, component in LbPushModule.kt CANDIDATES).
//   - Honor has no page (404); older Honor phones run Huawei's EMUI, so the Huawei page is used and the card says so.
//   - Google / any other maker: the AOSP page ("Settings > Apps > Your app > Advanced > Battery").
// `open`: which button the card shows first — 'autostart' = LbPush.openAutoStart() (the maker's own Auto-start screen,
// falls back to App info), 'battery' = LbPush.openBatterySettings() (Android's battery optimisation list), 'app' = App info.
export type OemGuide = { key: string; name: string; open: 'autostart' | 'battery' | 'app'; steps: string[]; note?: string };

const GUIDES: (OemGuide & { match: string[] })[] = [
  {
    key: 'transsion',
    match: ['itel', 'tecno', 'infinix', 'transsion'],
    name: 'itel / Tecno / Infinix',
    open: 'autostart',
    steps: [
      'Phone Master → Toolbox → Auto-start management → allow LoadBoot to run in background.',
      'Settings → Battery Lab → Battery Saving Settings → turn off power saving management for LoadBoot.',
      'Recent apps → tap the 🔒 lock on LoadBoot so it is not cleared.',
    ],
  },
  {
    key: 'xiaomi',
    match: ['xiaomi', 'redmi', 'poco'],
    name: 'Xiaomi / Redmi / POCO',
    open: 'autostart',
    steps: [
      'Settings > Apps > LoadBoot > App permissions > Background autostart → ON. (Older phones: Security app > Permissions > Auto-start.)',
      'Security > Battery > App Battery Saver > LoadBoot > No restriction.',
      'Recent apps → drag LoadBoot down (or long-press it) and tap the padlock.',
    ],
  },
  {
    key: 'samsung',
    match: ['samsung'],
    name: 'Samsung',
    open: 'battery',
    steps: [
      'Settings → Apps → LoadBoot → Battery → Battery optimization → All apps → LoadBoot → Don\'t optimize.',
      'Android 9-10: Phone settings → Device care → Battery → (⁝) → Settings → uncheck LoadBoot in the list.',
      'Android 14: in Recent apps, set LoadBoot to "Keep open".',
    ],
    note: 'Samsung changes these menus between Android versions; the button opens Android\'s own battery list.',
  },
  {
    key: 'oneplus',
    match: ['oneplus'],
    name: 'OnePlus',
    open: 'battery',
    steps: [
      'System settings > Battery > Battery optimization > All apps > LoadBoot > Don\'t optimize.',
      'OnePlus 6 and newer: Battery > Battery optimization > (⋮) > Advanced optimization → turn off Deep optimization and Sleep standby optimization.',
      'Recent apps → long-press LoadBoot → Lock.',
    ],
  },
  {
    key: 'realme',
    match: ['realme'],
    name: 'realme',
    open: 'app',
    steps: [
      'Settings → Battery → Power saving settings → App battery management → LoadBoot.',
      'Turn ON "Allow auto-launch", "Allow foreground activity" and "Allow background activity"; turn OFF "Optimize battery use".',
    ],
  },
  {
    key: 'oppo',
    match: ['oppo'],
    name: 'OPPO',
    open: 'autostart',
    steps: ['App info → Allow Auto Start-up → ON.', 'App info → Battery usage → allow "Run in background".', 'Recent apps → lock LoadBoot.'],
  },
  {
    key: 'vivo',
    match: ['vivo', 'iqoo'],
    name: 'vivo / iQOO',
    open: 'autostart',
    steps: [
      'Settings > More settings > Applications > Autostart → LoadBoot ON.',
      'Settings → Battery → Background power consumption management → allow LoadBoot.',
      'App info → Battery → Battery Optimization → "Not optimized".',
    ],
  },
  {
    key: 'huawei',
    match: ['huawei', 'honor'],
    name: 'Huawei / Honor',
    open: 'autostart',
    steps: [
      'Phone settings > Battery > App launch → LoadBoot → "Manage manually", then turn on all switches.',
      'Search settings for "Battery optimization" → All apps → LoadBoot → Don\'t allow.',
    ],
    note: 'Honor: these are Huawei\'s steps (EMUI); newer Honor menus can differ.',
  },
  {
    key: 'motorola',
    match: ['motorola', 'moto'],
    name: 'Motorola',
    open: 'app',
    steps: [
      'Apps → LoadBoot → App battery usage → Unrestricted.',
      'If you see it: Apps & notifications → LoadBoot → Advanced → Battery → Background restriction → Remove.',
    ],
  },
];

const AOSP: OemGuide = {
  key: 'android',
  name: 'Android',
  open: 'battery',
  steps: [
    'Settings > Apps > LoadBoot > Battery > Battery optimization > All apps > LoadBoot > Not optimized.',
    'Settings > Apps > LoadBoot > Battery: "Background restriction" must be OFF.',
  ],
};

/** The guide for this phone, from Build.MANUFACTURER / BRAND (lower case). */
export function guideFor(maker: string): OemGuide {
  const m = (maker || '').toLowerCase();
  return GUIDES.find((g) => g.match.some((k) => m.includes(k))) || AOSP;
}

/** Steps when Android itself reports LoadBoot as background-restricted (same on every maker). */
export const RESTRICTED_STEPS = [
  'Open LoadBoot\'s App info → Battery.',
  'Turn "Background restriction" off / choose "Unrestricted" (or "Not optimized").',
];
