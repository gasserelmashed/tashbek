// Tells Android that tashbek.vercel.app links may open in the Tashbek app (App Links).
// Needs ANDROID_CERT_SHA256: the SHA-256 fingerprint(s) of the app signing key from Google Play
// Console → Test and release → App integrity, comma-separated. Without it this answers 404.
export function GET() {
  const prints = (process.env.ANDROID_CERT_SHA256 ?? "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!prints.length) return new Response("Not found", { status: 404 });
  return Response.json(
    [{
      relation: ["delegate_permission/common.handle_all_urls", "delegate_permission/common.get_login_creds"],
      target: { namespace: "android_app", package_name: process.env.ANDROID_PACKAGE_NAME?.trim() || "com.tashbek.app", sha256_cert_fingerprints: prints },
    }],
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}
