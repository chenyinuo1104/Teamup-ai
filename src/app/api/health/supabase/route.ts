import { getSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return new Response(null, { status: 404 });
  }

  const supabase = await createClient();
  const { url, publishableKey } = getSupabaseConfig();
  await supabase.auth.getSession();

  try {
    const response = await fetch(new URL("/auth/v1/health", url), {
      headers: { apikey: publishableKey },
      cache: "no-store",
    });

    if (!response.ok) {
      return Response.json(
        { status: "error", client: "initialized", project: "unreachable" },
        { status: 503 },
      );
    }
  } catch {
    return Response.json(
      { status: "error", client: "initialized", project: "unreachable" },
      { status: 503 },
    );
  }

  return Response.json({
    status: "ok",
    client: "initialized",
    project: "reachable",
  });
}
