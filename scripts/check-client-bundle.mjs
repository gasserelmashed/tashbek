// Build-time guard: fail the build if a server secret leaks into the browser bundle.
// Runs after `next build` and scans every static JS chunk for secret values and names.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// Locally the secrets live in .env.local (Next loads it for the build, but not for this script).
for (const f of [".env.production.local", ".env.local"]) if (existsSync(f)) process.loadEnvFile(f);

const dir = ".next/static";
const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith(".js")) files.push(p);
  }
};
walk(dir);

const secretNames = ["SUPABASE_SERVICE_ROLE_KEY", "CRON_SECRET", "UNSUBSCRIBE_TOKEN_SECRET", "ANTHROPIC_API_KEY", "RESEND_API_KEY", "RESEND_WEBHOOK_SECRET"];
const values = secretNames.map((n) => process.env[n]).filter((v) => v && v.length >= 12);

const leaks = [];
for (const f of files) {
  const text = readFileSync(f, "utf8");
  for (const v of values) if (text.includes(v)) leaks.push(`${f}: contains the value of a server secret`);
  for (const n of secretNames) if (text.includes(n)) leaks.push(`${f}: references ${n}`);
  if (/"role"\s*:\s*"service_role"/.test(text) || text.includes("service_role")) leaks.push(`${f}: mentions service_role`);
}

if (leaks.length) {
  console.error("Server secrets found in the client bundle:\n" + leaks.join("\n"));
  process.exit(1);
}
console.log(`Client bundle check passed (${files.length} files, ${values.length} secret values checked).`);
