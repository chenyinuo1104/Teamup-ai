import type { ChatMessage } from "./ai-analysis";

/**
 * Minimal DeepSeek Chat Completions client.
 * Server-only: the API key is read from process.env and never logged or returned.
 */

export const DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com";
export const DEFAULT_DEEPSEEK_MODEL = "deepseek-flash";
export const DEEPSEEK_TIMEOUT_MS = 30_000;
export const DEEPSEEK_MAX_OUTPUT_TOKENS = 900;

export interface DeepSeekConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export type DeepSeekConfigResult =
  | { ok: true; value: DeepSeekConfig }
  | { ok: false; message: string };

export function resolveDeepSeekConfig(
  env: Record<string, string | undefined>,
): DeepSeekConfigResult {
  const apiKey = (env.DEEPSEEK_API_KEY ?? "").trim();
  if (!apiKey)
    return {
      ok: false,
      message:
        "服务端未配置 DEEPSEEK_API_KEY，AI 需求分析暂不可用。请在服务端环境变量中配置后重启。",
    };

  const baseUrl = (env.DEEPSEEK_BASE_URL ?? "").trim() || DEFAULT_DEEPSEEK_BASE_URL;
  const model = (env.DEEPSEEK_MODEL ?? "").trim() || DEFAULT_DEEPSEEK_MODEL;

  return {
    ok: true,
    value: {
      apiKey,
      baseUrl: baseUrl.replace(/\/+$/, ""),
      model,
    },
  };
}

export class DeepSeekError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export function buildDeepSeekRequestBody(
  model: string,
  messages: ChatMessage[],
): Record<string, unknown> {
  return {
    model,
    messages,
    stream: false,
    temperature: 0.3,
    max_tokens: DEEPSEEK_MAX_OUTPUT_TOKENS,
    response_format: { type: "json_object" },
    thinking: { type: "disabled" },
  };
}

export function mapDeepSeekHttpError(status: number): DeepSeekError {
  if (status === 401 || status === 403)
    return new DeepSeekError(
      502,
      "AI_AUTH_FAILED",
      "AI 服务鉴权失败，请联系管理员检查 DeepSeek API Key",
    );
  if (status === 402)
    return new DeepSeekError(
      503,
      "AI_INSUFFICIENT_QUOTA",
      "AI 服务余额或额度不足，请联系管理员充值后重试",
    );
  if (status === 429)
    return new DeepSeekError(
      429,
      "AI_RATE_LIMITED",
      "AI 分析请求过于频繁，请稍后重试",
    );
  if (status >= 500)
    return new DeepSeekError(
      502,
      "AI_UPSTREAM_ERROR",
      "AI 服务暂时不可用，请稍后重试",
    );
  return new DeepSeekError(
    502,
    "AI_REQUEST_FAILED",
    `AI 分析失败（HTTP ${status}），请稍后重试`,
  );
}

function readContent(payload: unknown): string {
  const root =
    typeof payload === "object" && payload !== null
      ? (payload as Record<string, unknown>)
      : null;
  const choices = root?.choices;
  if (!Array.isArray(choices) || choices.length === 0)
    throw new DeepSeekError(
      502,
      "AI_EMPTY_RESPONSE",
      "AI 未返回分析结果，请重试",
    );
  const first = choices[0] as Record<string, unknown> | null;
  const message = first?.message as Record<string, unknown> | undefined;
  const content = message?.content;
  if (typeof content !== "string" || !content.trim())
    throw new DeepSeekError(
      502,
      "AI_EMPTY_RESPONSE",
      "AI 未返回分析结果，请重试",
    );
  return content;
}

export async function requestDeepSeekAnalysis(
  config: DeepSeekConfig,
  messages: ChatMessage[],
  options: { fetchImpl?: FetchLike; timeoutMs?: number } = {},
): Promise<string> {
  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? DEEPSEEK_TIMEOUT_MS,
  );

  let response: Response;
  try {
    response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        buildDeepSeekRequestBody(config.model, messages),
      ),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch {
    if (controller.signal.aborted)
      throw new DeepSeekError(
        504,
        "AI_TIMEOUT",
        "AI 分析超时，请稍后重试",
      );
    throw new DeepSeekError(
      502,
      "AI_NETWORK_ERROR",
      "无法连接 AI 服务，请检查网络后重试",
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) throw mapDeepSeekHttpError(response.status);

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new DeepSeekError(
      502,
      "AI_INVALID_RESPONSE",
      "AI 服务返回了无法解析的响应，请重试",
    );
  }

  return readContent(payload);
}
