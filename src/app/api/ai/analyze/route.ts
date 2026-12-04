import { createClient } from "@/lib/supabase/server";
import {
  buildAnalyzeMessages,
  parseModelAnalysis,
  readAnalyzeInput,
} from "@/features/teamup/services/ai-analysis";
import {
  DeepSeekError,
  requestDeepSeekAnalysis,
  resolveDeepSeekConfig,
} from "@/features/teamup/services/deepseek";

/** The wizard only sends short text fields, so anything larger is abusive. */
const MAX_BODY_BYTES = 8 * 1024;

function fail(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      return fail(401, "UNAUTHENTICATED", "请先登录后再使用 AI 需求分析");
    }
  } catch {
    return fail(500, "AUTH_UNAVAILABLE", "无法验证登录状态，请稍后重试");
  }

  // Never silently degrade to the mock analyser when the key is missing.
  const config = resolveDeepSeekConfig(process.env);
  if (!config.ok)
    return fail(503, "AI_NOT_CONFIGURED", config.message);

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES)
    return fail(413, "BODY_TOO_LARGE", "请求内容过大，请精简招募需求");

  let body: unknown;
  try {
    body = JSON.parse(raw) as unknown;
  } catch {
    return fail(400, "INVALID_JSON", "请求内容格式有误");
  }

  const input = readAnalyzeInput(body);
  if (!input.ok) return fail(400, input.code, input.message);

  try {
    const content = await requestDeepSeekAnalysis(
      config.value,
      buildAnalyzeMessages(input.value),
    );
    const parsed = parseModelAnalysis(content, input.value);
    if (!parsed.ok) return fail(502, parsed.code, parsed.message);
    return Response.json({ analysis: parsed.value });
  } catch (error) {
    if (error instanceof DeepSeekError) {
      // Log only the failure shape — never the prompt, key or user identity.
      console.warn(`[ai/analyze] ${error.code}`);
      return fail(error.status, error.code, error.message);
    }
    console.warn("[ai/analyze] unexpected failure");
    return fail(502, "AI_ANALYSIS_FAILED", "AI 需求分析失败，请稍后重试");
  }
}
