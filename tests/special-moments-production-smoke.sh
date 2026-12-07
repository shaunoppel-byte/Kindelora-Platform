#!/usr/bin/env bash
set -euo pipefail
base="https://kindelora.pages.dev"
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
# Pages deployment may lag the main push. Bounded polling keeps exact version gates.
ready=false
for attempt in 1 2 3 4 5 6; do
  if curl --fail --silent --show-error --location --max-time 15 "$base/special-moments.html" -o "$dir/page" &&
     curl --fail --silent --show-error --location --max-time 15 "$base/my-kindelora.html" -o "$dir/profile" &&
     grep -Fq 'Special Moments' "$dir/page" &&
     grep -Fq 'moment-card-preview' "$dir/page" &&
     grep -Fq 'special-moments-kindness-card.js?v=6' "$dir/page" &&
     grep -Fq 'special-moments.js?v=16' "$dir/page" &&
     grep -Fq 'special-moments-calendar.js?v=2' "$dir/page" &&
     grep -Fq 'my-kindelora.js?v=4' "$dir/profile" &&
     grep -Fq 'Explore kindness cards' "$dir/profile" &&
     grep -Fq 'Automatic KINDELORA reminders are not yet available' "$dir/profile"; then
    ready=true
    break
  fi
  if [ "$attempt" -lt 6 ]; then sleep 10; fi
done
test "$ready" = true || { echo 'Expected production member-page versions and copy not deployed'; exit 1; }
for file in special-moments.js special-moments-kindness-card.js special-moments-calendar.js; do
  curl --fail --silent --show-error --location --max-time 25 --retry 2 "$base/$file" -o "$dir/$file"
done
grep -Fq 'function resetPrivate' "$dir/special-moments.js" || { echo 'Private session lifecycle protection not deployed'; exit 1; }
grep -Fq 'moment-share-status' "$dir/special-moments.js" || { echo 'Production per-card feedback not deployed'; exit 1; }
grep -Fq 'const PREMIUM_ASSETS=' "$dir/special-moments-kindness-card.js" || { echo 'Premium card artwork mapping missing'; exit 1; }
grep -Fq 'const prepared=new Map()' "$dir/special-moments-kindness-card.js" || { echo 'Production share preloading not deployed'; exit 1; }
curl --fail --silent --show-error --location --max-time 25 --retry 2 "$base/assets/file_00000000bbe8820eb12d4d9ba94ae770.png" -o "$dir/card.png"
test "$(wc -c < "$dir/card.png")" -gt 10000 || { echo 'Premium image appears empty or truncated'; exit 1; }
# A CDN can return a branded HTML error with HTTP 200; verify actual PNG bytes.
actual_signature="$(od -An -tx1 -N8 "$dir/card.png" | tr -d ' \\n')"
test "$actual_signature" = '89504e470d0a1a0a' || { echo 'Premium artwork response is not a PNG image'; exit 1; }
for asset in file_000000006a9c820e97e73deecb044c16.png file_00000000f0e4820e8f4eda3d9338ece2.png; do
  curl --fail --silent --show-error --location --max-time 25 --retry 2 "$base/assets/$asset" -o "$dir/$asset"
  test "$(wc -c < "$dir/$asset")" -gt 10000 || { echo "Premium card $asset appears truncated"; exit 1; }
  signature="$(od -An -tx1 -N8 "$dir/$asset" | tr -d ' \\n')"
  test "$signature" = '89504e470d0a1a0a' || { echo "Premium card $asset is not a PNG"; exit 1; }
done
grep -Fq 'Explore kindness cards' "$dir/profile" || { echo 'Profile card journey copy not deployed'; exit 1; }
grep -Fq 'Automatic KINDELORA reminders are not yet available' "$dir/profile" || { echo 'Profile reminder disclosure missing'; exit 1; }
grep -Fq 'RRULE:FREQ=YEARLY' "$dir/special-moments-calendar.js" || { echo 'Recurring calendar export missing'; exit 1; }
grep -Fq 'BEGIN:VALARM' "$dir/special-moments-calendar.js" || { echo 'Optional calendar alarm missing'; exit 1; }
printf 'PASS: public page, profile navigation, calendar script, preview styling, JS versions, share preloading and premium artwork reachable\n'
printf 'NOTE: Does not test authenticated member data, native share sheet or WhatsApp delivery.\n'
