import type { Analysis } from "../types";

/**
 * Decides whether the analysis on screen is a simulated result.
 *
 * The mode alone must never decide this: a real DeepSeek analysis returns
 * `demo: false` even while the app runs against Supabase.
 */
export function analysisIsDemo(
  analysis: Analysis | undefined,
  screenDemo: boolean,
): boolean {
  if (analysis) return analysis.demo;
  return screenDemo;
}
