import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

/**
 * Load the repo-root `.env` (if present) using Node's built-in loader — no
 * dotenv dependency. Walks up from this file to find the workspace root.
 */
function loadDotenv(): void {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const candidate = resolve(dir, ".env");
    if (existsSync(candidate)) {
      process.loadEnvFile(candidate);
      return;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
}

// Skip the .env file under test so the suite is deterministic (stub mode) and
// independent of a developer's local live-mode configuration.
if (process.env.NODE_ENV !== "test") {
  loadDotenv();
}

// Accept the common truthy/falsy spellings so `SCHEDULER_ENABLED=1` or `=TRUE`
// doesn't abort startup with an opaque validation error.
const booleanFromString = z
  .string()
  .transform((v) => v.trim().toLowerCase())
  .pipe(z.enum(["true", "false", "1", "0", "yes", "no"]))
  .transform((v) => v === "true" || v === "1" || v === "yes");

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

    BACKEND_PORT: z.coerce.number().int().positive().default(3001),
    CORS_ORIGINS: z
      .string()
      .default("http://localhost:5173")
      .transform((s) =>
        s
          .split(",")
          .map((o) => o.trim())
          .filter(Boolean),
      )
      .refine((origins) => origins.length > 0, {
        message: "CORS_ORIGINS must list at least one origin",
      }),

    DATABASE_URL: z.string().default("postgresql://gtas:gtas@localhost:5432/gtas"),

    AGENT_MODE: z.enum(["stub", "live"]).default("stub"),
    LLM_PROVIDER: z.enum(["gemini", "openai", "anthropic"]).default("gemini"),

    GOOGLE_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.string().default("gemini-2.5-pro"),
    GEMINI_FAST_MODEL: z.string().default("gemini-2.5-flash"),
    ENABLE_GOOGLE_SEARCH: booleanFromString.default("true"),

    OPENAI_API_KEY: z.string().optional(),
    OPENAI_MODEL: z.string().default("gpt-5"),
    OPENAI_FAST_MODEL: z.string().default("gpt-5-mini"),
    ANTHROPIC_API_KEY: z.string().optional(),
    ANTHROPIC_MODEL: z.string().default("claude-opus-4-8"),
    ANTHROPIC_FAST_MODEL: z.string().default("claude-haiku-4-5-20251001"),

    ALPHA_VANTAGE_API_KEY: z.string().optional(),
    FINNHUB_API_KEY: z.string().optional(),

    SCHEDULER_ENABLED: booleanFromString.default("false"),
    SWARM_CRON: z.string().default("30 13 * * 1-5"),

    /** One-off scope override for headless runs (a JSON-encoded Scope). */
    GTAS_SCOPE_JSON: z.string().optional(),
  })
  .superRefine((cfg, ctx) => {
    // In live mode, fail fast at startup if the active provider's key is missing,
    // rather than per-request much later.
    if (cfg.AGENT_MODE !== "live") return;
    const required: Record<typeof cfg.LLM_PROVIDER, string | undefined> = {
      gemini: cfg.GOOGLE_API_KEY,
      openai: cfg.OPENAI_API_KEY,
      anthropic: cfg.ANTHROPIC_API_KEY,
    };
    if (!required[cfg.LLM_PROVIDER]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `AGENT_MODE=live with LLM_PROVIDER=${cfg.LLM_PROVIDER} requires the matching API key`,
        path: ["AGENT_MODE"],
      });
    }
  });

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("❌ Invalid environment configuration:");
  console.error(JSON.stringify(parsed.error.flatten().fieldErrors, null, 2));
  throw new Error("Invalid environment configuration");
}

export const env = parsed.data;
export type Env = typeof env;

/** True when no real LLM calls should be made. */
export const isStubMode = env.AGENT_MODE === "stub";
