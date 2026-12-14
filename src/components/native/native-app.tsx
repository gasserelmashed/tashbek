"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";
import { appPath } from "@/lib/push/link";

// Runs only inside the Tashbek iOS/Android app (a Capacitor shell that loads this site). In a normal
// browser window.Capacitor is missing and this renders and does nothing.
//
// * Links to tashbek.vercel.app opened from email, WhatsApp... open the right page in the app.
// * Push notifications (when NEXT_PUBLIC_PUSH_ENABLED=1): after sign-in the app asks once, saves the
//   device so in-app notifications also arrive as pushes, and a tap opens the notification's page.
//   After sign-out the device is removed so the next person on the phone doesn't get them.

type Listener = { remove: () => Promise<void> };
type PermissionState = "prompt" | "prompt-with-rationale" | "granted" | "denied";
type CapacitorGlobal = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins: {
    App?: {
      addListener: (e: "appUrlOpen", cb: (ev: { url: string }) => void) => Promise<Listener>;
      getLaunchUrl?: () => Promise<{ url?: string } | undefined>;
    };
    PushNotifications?: {
      checkPermissions: () => Promise<{ receive: PermissionState }>;
      requestPermissions: () => Promise<{ receive: PermissionState }>;
      register: () => Promise<void>;
      addListener: (e: string, cb: (ev: never) => void) => Promise<Listener>;
    };
  };
};

const TOKEN_KEY = "tashbek.push.token";
const ASKED_KEY = "tashbek.push.asked";
const PUSH_ENABLED = process.env.NEXT_PUBLIC_PUSH_ENABLED === "1";

function capacitor(): CapacitorGlobal | null {
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  return cap?.isNativePlatform?.() ? cap : null;
}

// The language the person is reading in, for the push text.
const currentLocale = () => (window.location.pathname.split("/")[1] === "en" ? "en" : "ar");

export function NativeApp() {
  const router = useRouter();
  const pathname = usePathname();

  // Listeners, once per app launch.
  useEffect(() => {
    const cap = capacitor();
    if (!cap) return;
    document.documentElement.dataset.app = cap.getPlatform?.() ?? "native";
    const open = (target: string | undefined) => {
      const path = target ? appPath(target, window.location.origin) : null;
      if (path) router.push(path);
    };
    const handles: Promise<Listener>[] = [];
    if (cap.Plugins.App) {
      handles.push(cap.Plugins.App.addListener("appUrlOpen", (ev) => open(ev.url)));
      // A link that started the app: the listener above was not there yet.
      cap.Plugins.App.getLaunchUrl?.().then((launch) => {
        const path = launch?.url ? appPath(launch.url, window.location.origin) : null;
        if (path && path !== `${window.location.pathname}${window.location.search}${window.location.hash}`) open(launch!.url);
      }).catch(() => {});
    }
    const push = cap.Plugins.PushNotifications;
    if (PUSH_ENABLED && push) {
      handles.push(push.addListener("registration", (async (ev: { value: string }) => {
        const platform = cap.getPlatform?.() === "ios" ? "ios" : "android";
        const { error } = await browserClient().rpc("register_push_device", { p_token: ev.value, p_platform: platform, p_locale: currentLocale() });
        if (!error) localStorage.setItem(TOKEN_KEY, ev.value);
      }) as (ev: never) => void));
      handles.push(push.addListener("pushNotificationActionPerformed", ((ev: { notification: { data?: { link?: string } } }) => {
        open(ev.notification.data?.link);
      }) as (ev: never) => void));
    }
    return () => { handles.forEach((h) => h.then((l) => l.remove()).catch(() => {})); };
  }, [router]);

  // On every page: register the device for whoever is signed in, or drop it after sign-out.
  useEffect(() => {
    const cap = capacitor();
    const push = cap?.Plugins.PushNotifications;
    if (!PUSH_ENABLED || !push) return;
    let cancelled = false;
    (async () => {
      const supabase = browserClient();
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      const saved = localStorage.getItem(TOKEN_KEY);
      if (!data.session) {
        if (saved) {
          await supabase.rpc("unregister_push_device", { p_token: saved });
          localStorage.removeItem(TOKEN_KEY);
        }
        return;
      }
      let { receive } = await push.checkPermissions();
      if ((receive === "prompt" || receive === "prompt-with-rationale") && !localStorage.getItem(ASKED_KEY)) {
        localStorage.setItem(ASKED_KEY, "1");
        ({ receive } = await push.requestPermissions());
      }
      // register() hands back the current token through the "registration" listener, which also
      // moves the device to this account if someone else used the phone before.
      if (receive === "granted") await push.register();
    })().catch(() => {});
    return () => { cancelled = true; };
  }, [pathname]);

  return null;
}
