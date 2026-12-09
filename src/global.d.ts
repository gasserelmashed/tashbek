import type ar from "../messages/ar.json";

declare module "next-intl" {
  interface AppConfig {
    Locale: string;
    Messages: typeof ar;
  }
}
