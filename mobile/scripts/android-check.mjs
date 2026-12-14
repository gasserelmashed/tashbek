// Looks inside the app's WebView on the emulator (debug build) and checks what it shows.
// node scripts/android-check.mjs online   -> the live site loaded inside the app
// node scripts/android-check.mjs offline  -> the app's own offline screen
// Prints only public facts (address, title, a yes/no per check).
import { _android as android } from "playwright-core";

const mode = process.argv[2] || "online";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [device] = await android.devices();
if (!device) throw new Error("no emulator found");

let page;
for (const end = Date.now() + 150_000; !page && Date.now() < end; ) {
  try {
    page = await (await device.webView({ pkg: "com.tashbek.app" }, { timeout: 20_000 })).page();
  } catch (e) {
    console.log("waiting for the app's WebView:", String(e.message).split("\n")[0]);
    await sleep(5_000);
  }
}
if (!page) { console.log("FAIL: the app's WebView never became available"); process.exit(1); }

const want = mode === "offline" ? /مفيش اتصال|No connection/ : /تشبيك|Tashbek/;
let text = "";
for (const end = Date.now() + 120_000; Date.now() < end; await sleep(3_000)) {
  text = await page.evaluate(() => document.body?.innerText ?? "").catch(() => "");
  if (want.test(text) && (mode === "offline" || /login|دخول|signup|سجّل|سجل/i.test(text + page.url()))) break;
}
const url = new URL(page.url());
const info = await page.evaluate(() => ({
  title: document.title,
  app: navigator.userAgent.includes("TashbekApp"),
  bridge: Boolean(window.Capacitor?.isNativePlatform?.()),
  dataApp: document.documentElement.dataset.app ?? null,
})).catch((e) => ({ error: String(e.message) }));
console.log(`${mode}: at ${url.protocol}//${url.host}${url.pathname}`, JSON.stringify(info));
const ok = want.test(text) && (mode === "offline" ? true : url.host === "tashbek.vercel.app" && info.app && info.bridge);
console.log(ok ? `PASS ${mode}` : `FAIL ${mode}: expected text not found (${text.length} characters on screen)`);
await device.close().catch(() => {});
process.exit(ok ? 0 : 1);
