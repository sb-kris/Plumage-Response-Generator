// Token counts as the provider reports them on each reply. These are the
// numbers the provider bills on, so cost worked out from them is the real
// cost of a run, not an estimate.

import { getPricing } from "./pricing";

export interface TokenUsage {
  /** Input tokens billed at the full input rate. */
  inputTokens: number;
  /** Input tokens served from the provider's prompt cache (cheaper). */
  cachedInputTokens: number;
  /** Output tokens, including any thinking / reasoning tokens. */
  outputTokens: number;
  /** Number of billed replies these counts were added up from. */
  calls: number;
}

export const ZERO_USAGE: TokenUsage = {
  inputTokens: 0,
  cachedInputTokens: 0,
  outputTokens: 0,
  calls: 0,
};

export function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    cachedInputTokens: a.cachedInputTokens + b.cachedInputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    calls: a.calls + b.calls,
  };
}

/** USD for these tokens at the model's listed price, or null when Plumage
 *  has no price for the model (an OpenRouter custom id, say). */
export function costOfUsage(modelId: string, u: TokenUsage): number | null {
  const p = getPricing(modelId);
  if (!p) return null;
  const cachedRate = p.cachedInputPerMTokUsd ?? p.inputPerMTokUsd;
  return (
    (u.inputTokens * p.inputPerMTokUsd +
      u.cachedInputTokens * cachedRate +
      u.outputTokens * p.outputPerMTokUsd) /
    1_000_000
  );
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};

/** Anthropic Messages: `usage.input_tokens` excludes cache reads/writes. */
export function usageFromAnthropic(envelope: unknown): TokenUsage | undefined {
  const u = obj(obj(envelope).usage);
  if (!("input_tokens" in u) && !("output_tokens" in u)) return undefined;
  return {
    inputTokens: num(u.input_tokens) + num(u.cache_creation_input_tokens),
    cachedInputTokens: num(u.cache_read_input_tokens),
    outputTokens: num(u.output_tokens),
    calls: 1,
  };
}

/** Chat Completions: `prompt_tokens` includes cached tokens; reasoning
 *  tokens are already inside `completion_tokens`. */
export function usageFromOpenAI(envelope: unknown): TokenUsage | undefined {
  const u = obj(obj(envelope).usage);
  if (!("prompt_tokens" in u) && !("completion_tokens" in u)) return undefined;
  const cached = Math.min(num(obj(u.prompt_tokens_details).cached_tokens), num(u.prompt_tokens));
  return {
    inputTokens: num(u.prompt_tokens) - cached,
    cachedInputTokens: cached,
    outputTokens: num(u.completion_tokens),
    calls: 1,
  };
}

/** Gemini: thinking tokens are reported apart from the answer and billed
 *  as output. */
export function usageFromGemini(envelope: unknown): TokenUsage | undefined {
  const u = obj(obj(envelope).usageMetadata);
  if (!("promptTokenCount" in u) && !("candidatesTokenCount" in u)) return undefined;
  const cached = Math.min(num(u.cachedContentTokenCount), num(u.promptTokenCount));
  return {
    inputTokens: num(u.promptTokenCount) - cached,
    cachedInputTokens: cached,
    outputTokens: num(u.candidatesTokenCount) + num(u.thoughtsTokenCount),
    calls: 1,
  };
}
