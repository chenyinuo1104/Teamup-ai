import { hasSupabaseConfig } from "@/lib/supabase/config";
import type { ServiceConfig } from "./service";

export type ServiceMode = ServiceConfig["mode"];

/** Key that used to hold the whole service config, mode included. */
export const SERVICE_MODE_STORAGE_KEY = "teamup-service-config";

/**
 * The deployed build is the only place where demo data is forbidden:
 * `next build` / `next start` (and every Vercel deployment) run with
 * NODE_ENV=production, while `next dev` keeps NODE_ENV=development and
 * `npm test` runs with NODE_ENV=test. Next inlines NODE_ENV at build time in
 * both the server and the browser bundle, so this constant cannot differ
 * between the two — which is what keeps the first client render identical to
 * the server render.
 */
export const IS_PRODUCTION_BUILD = process.env.NODE_ENV === "production";

/** Production has exactly one data source: the real Supabase database. */
const PRODUCTION_MODE: ServiceMode = "supabase";

function isServiceMode(value: unknown): value is ServiceMode {
  return value === "mock" || value === "api" || value === "supabase";
}

/**
 * Mode used when no preference is stored. Production ignores the environment
 * on purpose: there is no variable that can bring demo data back.
 * In development `NEXT_PUBLIC_DEFAULT_SERVICE_MODE=mock` opts into Mock, and a
 * missing Supabase credential falls back to Mock so the app still boots.
 */
const BUILD_DEFAULT_MODE: ServiceMode = IS_PRODUCTION_BUILD
  ? PRODUCTION_MODE
  : process.env.NEXT_PUBLIC_DEFAULT_SERVICE_MODE?.trim().toLowerCase() ===
      "mock"
    ? "mock"
    : hasSupabaseConfig()
      ? "supabase"
      : "mock";

export function defaultServiceMode(): ServiceMode {
  return BUILD_DEFAULT_MODE;
}

/**
 * Pure decision shared by the server snapshot and the client snapshot.
 * A production build answers "supabase" unconditionally: not even a malformed
 * or deliberately edited localStorage entry can select demo data.
 */
export function pickServiceMode({
  productionBuild,
  stored,
  fallback,
}: {
  productionBuild: boolean;
  stored: string | null;
  fallback: ServiceMode;
}): ServiceMode {
  if (productionBuild) return PRODUCTION_MODE;
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as { mode?: unknown } | null;
      if (parsed && isServiceMode(parsed.mode)) return parsed.mode;
    } catch {
      // malformed JSON — fall through to the build default
    }
  }
  return fallback;
}

/**
 * Resolve the mode for this page load. In a production build the answer is
 * always "supabase", so a leftover `{"mode":"mock"}` entry, a stale default
 * from `.env`, or a missing Supabase credential can never put the deployed app
 * back on demo data. Development keeps reading the stored preference so the
 * in-app switcher keeps working.
 */
export function resolveServiceMode(stored: string | null): ServiceMode {
  return pickServiceMode({
    productionBuild: IS_PRODUCTION_BUILD,
    stored,
    fallback: BUILD_DEFAULT_MODE,
  });
}

/**
 * Non-mode fields of the stored config (endpoints, responseFormat, mockAI).
 * They only matter for the local API/Mock debugging modes, so production never
 * applies them.
 */
export function readStoredServiceConfig(): Partial<ServiceConfig> {
  if (IS_PRODUCTION_BUILD || typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(SERVICE_MODE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Partial<ServiceConfig>)
      : {};
  } catch {
    return {};
  }
}
