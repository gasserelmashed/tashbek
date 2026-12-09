import { serverClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await serverClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return new Response("unauthorized", { status: 401 });
  const { data, error } = await supabase.rpc("export_my_data");
  if (error) return new Response(error.message, { status: 500 });
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="my-data.json"' },
  });
}
