#!/usr/bin/env bash
# Send the current JS to "LoadBoot Beta" phones as an over-the-air update (EAS Update, channel "beta").
# Beta talks to PRODUCTION. The app's default server is staging (src/lib/env.ts), so this script builds the
# bundle with EXPO_PUBLIC_LB_ENV=production and REFUSES to upload unless the bundle carries the prod
# project ref and not the staging one. Never run `eas update` for the beta channel by hand.
#
# Only JS/design changes travel this way. A new native package changes the fingerprint runtime version:
# phones on an older APK then simply do not receive the update, and a new APK is needed.
#
# Usage (from mobile/):  tools/ota-beta.sh "what changed"
# Each run is one owner yes, like a push to main.
set -euo pipefail
cd "$(dirname "$0")/.."

MSG="${1:?usage: tools/ota-beta.sh \"what changed\"}"
PROD_REF=rwscphuhpjoudvljvmdk
STAGING_REF=snslhvmkjusozgjelghi
OUT="$(mktemp -d)/dist"

if [ -n "$(git status --porcelain -- . ':!tools/compare')" ]; then
  echo "Uncommitted changes in mobile/ — commit (and push to main) first, so the update matches a commit." >&2
  exit 1
fi
COMMIT="$(git rev-parse --short HEAD)"

export EXPO_PUBLIC_LB_COMMIT="$COMMIT"   # shown under Account, so the phone tells which code it runs
export EXPO_PUBLIC_LB_ENV=production   # same as eas.json prod-apk: also keeps the fingerprint equal to the APK's
npx expo export --platform android --output-dir "$OUT" >/dev/null

HBC="$(ls "$OUT"/_expo/static/js/android/*.hbc)"
if ! grep -q "$PROD_REF" "$HBC" || grep -q "$STAGING_REF" "$HBC"; then
  echo "REFUSED: the bundle does not point at production only. Nothing was uploaded." >&2
  exit 1
fi
echo "Bundle checked: production server only."

EXPO_TOKEN="${EXPO_TOKEN:-dummy}" npx -y eas-cli@latest update \
  --channel beta --platform android --environment production \
  --skip-bundler --input-dir "$OUT" \
  --message "$MSG ($COMMIT)" --non-interactive
