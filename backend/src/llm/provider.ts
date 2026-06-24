import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { env } from "../env.js";

/**
 * Swappable LLM provider layer.
 *
 * Agents and the synthesis node never import a provider SDK directly — they call
 * `getChatModel(tier)` and get back a LangChain `BaseChatModel`. Switching
 * providers is a config change (LLM_PROVIDER), not a code change.
 *
 * `tier` lets callers pick a cheap/fast model for routine per-agent analysis and
 * a stronger model for the synthesis step (the deep/quick split that keeps cost
 * down without sacrificing the final reasoning quality).
 */
export type ModelTier = "fast" | "deep";

/** Options every provider understands. */
export interface ChatModelOptions {
  tier?: ModelTier;
  temperature?: number;
}

export function getChatModel(opts: ChatModelOptions = {}): Promise<BaseChatModel> {
  const { tier = "fast", temperature = 0.2 } = opts;
  switch (env.LLM_PROVIDER) {
    case "gemini":
      return createGemini(tier, temperature);
    case "openai":
      return createOpenAI(tier, temperature);
    case "anthropic":
      return createAnthropic(tier, temperature);
    default: {
      const exhaustive: never = env.LLM_PROVIDER;
      throw new Error(`Unsupported LLM provider: ${String(exhaustive)}`);
    }
  }
}

async function createGemini(tier: ModelTier, temperature: number): Promise<BaseChatModel> {
  const { ChatGoogleGenerativeAI } = await import("@langchain/google-genai");
  if (!env.GOOGLE_API_KEY) {
    throw new Error("GOOGLE_API_KEY is required when LLM_PROVIDER=gemini and AGENT_MODE=live");
  }
  return new ChatGoogleGenerativeAI({
    apiKey: env.GOOGLE_API_KEY,
    model: tier === "deep" ? env.GEMINI_MODEL : env.GEMINI_FAST_MODEL,
    temperature,
  }) as unknown as BaseChatModel;
}

/**
 * `@langchain/openai` and `@langchain/anthropic` are OPTIONAL — they are not
 * installed by default. The specifier is held in a variable so TypeScript treats
 * the import as dynamic (`any`) and does not fail typecheck when the package is
 * absent. Install the package and the provider works with no other code change.
 */
async function loadOptional(pkg: string): Promise<Record<string, unknown>> {
  try {
    return (await import(pkg)) as Record<string, unknown>;
  } catch {
    throw new Error(
      `LLM_PROVIDER requires "${pkg}", which is not installed. Run: pnpm --filter @gtas/backend add ${pkg}`,
    );
  }
}

async function createOpenAI(tier: ModelTier, temperature: number): Promise<BaseChatModel> {
  const mod = await loadOptional("@langchain/openai");
  const ChatOpenAI = mod.ChatOpenAI as new (cfg: unknown) => BaseChatModel;
  return new ChatOpenAI({
    apiKey: env.OPENAI_API_KEY,
    model: tier === "deep" ? env.OPENAI_MODEL : env.OPENAI_FAST_MODEL,
    temperature,
  });
}

async function createAnthropic(tier: ModelTier, temperature: number): Promise<BaseChatModel> {
  const mod = await loadOptional("@langchain/anthropic");
  const ChatAnthropic = mod.ChatAnthropic as new (cfg: unknown) => BaseChatModel;
  return new ChatAnthropic({
    apiKey: env.ANTHROPIC_API_KEY,
    model: tier === "deep" ? env.ANTHROPIC_MODEL : env.ANTHROPIC_FAST_MODEL,
    temperature,
  });
}
