// Signs in to the real app on the emulator with one temporary account of each type and opens that
// account's pages inside the app's WebView (driven by Playwright over adb; debug builds only).
// Prints only pass/fail per page: these logs are public, so no page content or screenshots.
// Needs TEST_PASSWORD (shared by the temporary claude-apptest-*@tashbek-test.invalid accounts).
import { _android as android } from "playwright-core";

const PW = process.env.TEST_PASSWORD;
if (!PW) { console.log("TEST_PASSWORD not set, skipping sign-in checks"); process.exit(0); }

const accounts = {
  operator: { home: "/admin", pages: ["/admin", "/admin/companies", "/admin/opportunities", "/admin/organizations", "/admin/investors", "/admin/talent", "/admin/matches", "/notifications", "/settings/account"] },
  company: { home: "/dashboard", pages: ["/dashboard", "/matches", "/saved", "/settings/company", "/settings/company/investors", "/settings/company/roles", "/settings/notifications", "/talents", "/notifications", "/settings/account"] },
  founder: { home: "/onboarding", pages: ["/onboarding", "/notifications", "/settings/account"] },
  org: { home: "/org", pages: ["/org", "/org/team", "/org/opportunities/new", "/notifications", "/settings/account"] },
  investor: { home: "/investor", pages: ["/investor", "/investor/profile", "/notifications", "/settings/account"] },
  talent: { home: "/talent", pages: ["/talent", "/talent/profile", "/roles", "/notifications", "/settings/account"] },
};

const [device] = await android.devices();
if (!device) throw new Error("no emulator found");
const webview = await device.webView({ pkg: "com.tashbek.app" });
const page = await webview.page();
const context = page.context();
const origin = new URL(page.url()).origin;
console.log("app WebView at", origin, "user agent has TashbekApp:", (await page.evaluate(() => navigator.userAgent)).includes("TashbekApp"));
console.log("bridge present:", await page.evaluate(() => Boolean(window.Capacitor?.isNativePlatform?.())));

let failures = 0;
const fail = (m) => { failures++; console.log("FAIL", m); };
const isBroken = () => page.evaluate(() => /Application error|Internal Server Error|This page couldn.t load/i.test(document.body.innerText));

for (const [type, spec] of Object.entries(accounts)) {
  await context.clearCookies();
  await page.goto(`${origin}/ar/login`, { waitUntil: "domcontentloaded" });
  await page.locator('input[type="email"]').first().fill(`claude-apptest-${type}@tashbek-test.invalid`);
  await page.locator('input[type="password"]').first().fill(PW);
  await page.locator('form button[type="submit"]').first().click();
  try {
    await page.waitForURL((u) => u.pathname === `/ar${spec.home}`, { timeout: 30_000 });
  } catch {
    fail(`${type}: after sign-in landed on ${new URL(page.url()).pathname}, expected /ar${spec.home}`);
    continue;
  }
  let ok = 0;
  for (const p of spec.pages) {
    const res = await page.goto(`${origin}/ar${p}`, { waitUntil: "domcontentloaded" });
    const path = new URL(page.url()).pathname;
    if (!res || res.status() !== 200 || path !== `/ar${p}` || (await isBroken())) fail(`${type} ${p}: status ${res?.status()} at ${path}`);
    else ok++;
  }
  if (type !== "operator") {
    await page.goto(`${origin}/ar/admin`, { waitUntil: "domcontentloaded" });
    if (new URL(page.url()).pathname.startsWith("/ar/admin")) fail(`${type} could open /admin`);
  }
  console.log(`${type}: signed in inside the app, landed on ${spec.home}, ${ok}/${spec.pages.length} pages open`);
}
await context.clearCookies();
await device.close().catch(() => {});
console.log(failures ? `${failures} failures` : "ALL IN-APP SIGN-IN CHECKS PASSED");
process.exit(failures ? 1 : 0);
