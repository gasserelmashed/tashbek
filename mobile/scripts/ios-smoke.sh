#!/usr/bin/env bash
# Boots an iPhone simulator, installs the app, opens it and saves a screenshot in screens/.
set -euo pipefail
app="$1"
mkdir -p screens
udid=$(xcrun simctl list devices available -j | python3 -c '
import json,sys
d=json.load(sys.stdin)["devices"]
for rt,devs in sorted(d.items(), reverse=True):
  if "iOS" not in rt: continue
  for x in devs:
    if x["name"].startswith("iPhone"): print(x["udid"]); sys.exit()')
echo "simulator $udid"
xcrun simctl boot "$udid" || true
xcrun simctl bootstatus "$udid" -b
xcrun simctl install "$udid" "$app"
xcrun simctl launch "$udid" com.tashbek.app
sleep 25
xcrun simctl io "$udid" screenshot screens/ios-home.png
xcrun simctl spawn "$udid" launchctl list | grep -q com.tashbek.app || { echo "app is not running"; exit 1; }
xcrun simctl spawn "$udid" log show --last 2m --style compact --predicate 'process == "App"' 2>/dev/null \
  | grep -iE "Loading app at|tashbek.vercel.app|offline|error" | grep -v -i "password" | tail -15 || true
echo "ios smoke ok"
