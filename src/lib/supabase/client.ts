import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";

// Browser-only singleton. Every @supabase/ssr browser client owns a GoTrue
// instance that shares one storage key, so creating one per call logged
// "Multiple GoTrueClient instances detected" and started extra auto-refresh
// timers. Env vars are inlined at build time, so one instance per page load is
// enough. The server client in ./server.ts stays per-request on purpose.
let browserClient: SupabaseClient | null = null;

export function createClient() {
  if (browserClient) return browserClient;

  const { url, publishableKey } = getSupabaseConfig();
  browserClient = createBrowserClient(url, publishableKey);
  return browserClient;
}
