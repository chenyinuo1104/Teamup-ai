/**
 * Missing credentials are an operator error, not a user error: the deployed app
 * must say so plainly instead of quietly falling back to demo data.
 */
const MISSING_CONFIG_MESSAGE =
  "无法连接真实数据库：未配置 Supabase 连接信息（NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY）。请联系管理员检查部署环境变量后重新部署。";

export function hasSupabaseConfig(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim(),
  );
}

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !publishableKey) {
    throw new Error(MISSING_CONFIG_MESSAGE);
  }

  return { url, publishableKey };
}

export { MISSING_CONFIG_MESSAGE };
