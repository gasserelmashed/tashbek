#!/usr/bin/env bash
# Installs the debug app on the running emulator, opens it and keeps screenshots and the screen's
# text in screens/. Fails if the site's content never shows up inside the app.
set -euo pipefail
mkdir -p screens
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell monkey -p com.tashbek.app -c android.intent.category.LAUNCHER 1 >/dev/null
found=""
for i in $(seq 1 30); do
  sleep 4
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || continue
  adb pull /sdcard/ui.xml screens/android-home.xml >/dev/null 2>&1 || continue
  if grep -q -E 'تشبيك|Tashbek' screens/android-home.xml && grep -q -i -E 'login|دخول|حساب|signup' screens/android-home.xml; then found=1; break; fi
done
adb exec-out screencap -p > screens/android-home.png
adb shell pidof com.tashbek.app >/dev/null || { echo "app is not running"; exit 1; }
[ -n "$found" ] || { echo "site content did not appear in the app"; exit 1; }
# Offline screen: airplane mode, relaunch, expect the local page.
adb shell cmd connectivity airplane-mode enable || true
adb shell am force-stop com.tashbek.app
adb shell monkey -p com.tashbek.app -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 8
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml screens/android-offline.xml >/dev/null 2>&1 || true
adb exec-out screencap -p > screens/android-offline.png
adb shell cmd connectivity airplane-mode disable || true
grep -q 'مفيش اتصال' screens/android-offline.xml || echo "warning: offline screen text not found"
echo "android smoke ok"
# Sign in inside the app with each temporary account (only when the test password is provided).
if [ -n "${TEST_PASSWORD:-}" ]; then
  adb shell am force-stop com.tashbek.app
  adb shell monkey -p com.tashbek.app -c android.intent.category.LAUNCHER 1 >/dev/null
  sleep 12
  node scripts/android-roles.mjs
fi
