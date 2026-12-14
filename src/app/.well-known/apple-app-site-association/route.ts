// Tells iOS that tashbek.vercel.app links may open in the Tashbek app (Universal Links).
// Needs APPLE_TEAM_ID (Apple Developer → Membership); APPLE_BUNDLE_ID defaults to com.tashbek.app.
// Without the team ID this answers 404 and links keep opening in the browser.
export function GET() {
  const team = process.env.APPLE_TEAM_ID?.trim();
  if (!team) return new Response("Not found", { status: 404 });
  const appID = `${team}.${process.env.APPLE_BUNDLE_ID?.trim() || "com.tashbek.app"}`;
  // Pages that must stay in the browser: email confirmation and unsubscribe links finish there.
  const components = [
    { "/": "/auth/*", exclude: true },
    { "/": "/api/*", exclude: true },
    { "/": "/ar/*" },
    { "/": "/en/*" },
  ];
  return Response.json(
    { applinks: { details: [{ appIDs: [appID], components }] }, webcredentials: { apps: [appID] } },
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}
