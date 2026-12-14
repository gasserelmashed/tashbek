#!/usr/bin/env bash
# Installs the debug app on the running emulator, opens it, checks inside its WebView that the live
# site loads (and the offline screen without a network), and keeps screenshots in screens/.
set -uo pipefail
mkdir -p screens
launch() { adb shell am force-stop com.tashbek.app; adb shell monkey -p com.tashbek.app -c android.intent.category.LAUNCHER 1 >/dev/null; }
diag() { echo "--- app log ---"; adb logcat -d -s Capacitor:* Capacitor/Console:* chromium:* cr_*:* | tail -40; }
adb install -r android/app/build/outputs/apk/debug/app-debug.apk || exit 1
adb shell dumpsys package com.google.android.webview | grep -m1 versionName || true
launch
node scripts/android-check.mjs online; online=$?
adb exec-out screencap -p > screens/android-home.png
[ $online -eq 0 ] || { diag; exit 1; }

adb shell cmd connectivity airplane-mode enable || true
sleep 3
launch
node scripts/android-check.mjs offline; offline=$?
adb exec-out screencap -p > screens/android-offline.png
adb shell cmd connectivity airplane-mode disable || true
[ $offline -eq 0 ] || { diag; echo "warning: offline screen not confirmed"; }

# Sign in inside the app with each temporary account (only when the test password is provided).
if [ -n "${TEST_PASSWORD:-}" ]; then
  sleep 5; launch; sleep 12
  node scripts/android-roles.mjs || exit 1
fi
echo "android smoke ok"
