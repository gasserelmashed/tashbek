# Tashbek mobile app (Android and iOS)

The app is a [Capacitor](https://capacitorjs.com) shell around the live site, https://tashbek.vercel.app.
Every page, form and account type works exactly as on the web, because it *is* the web app, and a
new site deploy updates the app at once with no store review. The native parts are:

- push notifications for every in-app notification (Android through Firebase Cloud Messaging, iOS through APNs),
- app links: a tashbek.vercel.app link opens in the app (Android App Links, iOS universal links),
- app icon, splash screen, status bar colours, and a bilingual offline screen,
- the app's user agent ends with `TashbekApp/1.0`, and `<html data-app>` is set inside the app.

App id: `com.tashbek.app` · name: تشبيك · iPhone only, portrait · Android 8+ (API 26) · iOS 16+.

## Layout

| Path | What it is |
|---|---|
| `capacitor.config.json` | site URL, allowed host, offline page, splash, status bar, push options |
| `www/` | the offline page shown when the site can't be reached |
| `assets/` + `scripts/make-assets.mjs` | source images for icons and splash (`npm run assets` regenerates every size) |
| `android/`, `ios/` | the native projects (commit them) |
| `scripts/android-smoke.sh`, `scripts/ios-smoke.sh` | open the app on an emulator/simulator in CI |
| `../src/components/native/native-app.tsx` | the site-side bridge: links, push registration (does nothing in a normal browser) |
| `../src/lib/push/*`, `../src/lib/jobs/push.ts` | sending pushes from the site's job worker |
| `../supabase/migrations/0018_push_devices.sql` | device tokens table and the trigger that queues a push for each notification |
| `../src/app/.well-known/*` | `assetlinks.json` and `apple-app-site-association` for app links |

## Build

CI (`.github/workflows/mobile.yml`) builds both platforms on every push that touches `mobile/`:
Android debug APK + release AAB, and iOS simulator + device builds (unsigned), then opens the app on
an Android emulator and an iPhone simulator. Download the `tashbek-android` artifact for an APK you
can install on any Android phone.

Locally (Node 24+, Android Studio, Xcode 16+ on a Mac):

```sh
cd mobile
npm ci
npx cap sync
npx cap open android   # or: npx cap open ios
```

After changing `capacitor.config.json`, plugins or `assets/`, run `npx cap sync` again.

## Turning on push notifications

1. Apply `supabase/migrations/0018_push_devices.sql` to the database.
2. **Android:** create a Firebase project, add an Android app with package `com.tashbek.app`, download
   `google-services.json` into `mobile/android/app/` (it is git-ignored; in CI write it from a secret).
   Create a service account key with the "Firebase Cloud Messaging API Admin" role and put the whole
   JSON in the Vercel env var `FCM_SERVICE_ACCOUNT_JSON`.
3. **iOS:** in the Apple Developer account create an APNs auth key (.p8). Set `APNS_KEY_ID`,
   `APNS_TEAM_ID` and `APNS_PRIVATE_KEY` (the .p8 contents) in Vercel. Leave `APNS_ENV` unset for
   App Store/TestFlight builds; set it to `sandbox` only for builds run from Xcode. For App Store
   builds change `aps-environment` in `ios/App/App/App.entitlements` to `production` (Xcode does this
   automatically when it archives with a distribution profile).
4. Set `NEXT_PUBLIC_PUSH_ENABLED=1` in Vercel and redeploy. Until then the app never asks for
   notification permission.

Pushes go out from the site's job worker (`push_notification` jobs), in the device's language, and
open the notification's page when tapped. Dead tokens are removed automatically; a device is removed
when its account signs out or is deleted.

## Turning on app links

- Android: set `ANDROID_CERT_SHA256` in Vercel to the SHA-256 fingerprint of the **app signing key**
  shown in Play Console › Setup › App signing (comma-separate several, e.g. also the upload key).
- iOS: set `APPLE_TEAM_ID` in Vercel, and enable the Associated Domains capability for the app id
  in the Apple Developer account.
- Both files return 404 until their variable is set, so nothing changes before then.

If the site moves to its own domain, update `server.url` and `allowNavigation` in
`capacitor.config.json`, the intent filter host in `AndroidManifest.xml`, the `applinks:` entry in
`App.entitlements`, and rebuild.

## Signing and releasing

**Android**

1. Create an upload key once and keep it safe (losing it means a key reset request to Google):
   `keytool -genkeypair -v -keystore tashbek-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`
2. Either put `keystore.properties` next to `android/app` (`storeFile`, `storePassword`, `keyAlias`,
   `keyPassword`) or set `TASHBEK_KEYSTORE_FILE`, `TASHBEK_KEYSTORE_PASSWORD`, `TASHBEK_KEY_ALIAS`,
   `TASHBEK_KEY_PASSWORD`. Both are git-ignored / secret.
3. `cd android && ./gradlew bundleRelease -PversionCode=2 -PversionName=1.0.1`
4. Upload `app/build/outputs/bundle/release/app-release.aab` to Play Console (internal testing first).
   Every upload needs a higher `versionCode` (CI uses the run number).

**iOS** (no Mac needed: GitHub's macOS runners are free for this public repository)

1. In the Apple Developer account register the app id `com.tashbek.app` with Push Notifications and
   Associated Domains, and create an App Store Connect record for it.
2. Create an App Store Connect API key (Users and Access › Integrations), and add it to the repo's
   Actions secrets with a distribution certificate and provisioning profile (or let fastlane `match`
   manage them).
3. Add an archive + upload step to the `ios` job (`xcodebuild archive` then `xcodebuild -exportArchive`
   with `method app-store-connect`, or `fastlane gym` + `pilot`) and run it. The build lands in
   TestFlight.
4. Or, with a Mac: `npx cap open ios`, pick the team under Signing & Capabilities, Product › Archive,
   then Distribute App.

## Store review notes

- **Apple 4.2 (minimum functionality):** Apple rejects apps that are only a website in a frame. This
  app adds push notifications, app links and an offline screen, and the site itself is a signed-in
  product, not marketing pages; say so in the review notes and give a demo account.
- **Account deletion:** available in the app at Settings › Account (`/settings/account`), required by
  both stores.
- **Sign in with Apple** is not required: the site only uses email sign-in.
- **Demo account:** create a fresh account for reviewers before each submission and delete it after.
