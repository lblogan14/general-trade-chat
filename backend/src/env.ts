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

loadDotenv();

const booleanFromString = z.enum(["true", "false"]).transform((v) => v === "true");

const envSchema = z.object({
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
    ),

  DATABASE_URL: z.string().default("postgresql://gtas:gtas@localhost:5432/gtas"),

  AGENT_MODE: z.enum(["stub", "live"]).default("stub"),
  LLM_PROVIDER: z.enum(["gemini", "openai", "anthropic"]).default("gemini"),

  GOOGLE_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-2.5-pro"),
  GEMINI_FAST_MODEL: z.string().default("gemini-2.5-flash"),
  ENABLE_GOOGLE_SEARCH: booleanFromString.default("true"),

  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),

  ALPHA_VANTAGE_API_KEY: z.string().optional(),
  FINNHUB_API_KEY: z.string().optional(),

  SCHEDULER_ENABLED: booleanFromString.default("false"),
  SWARM_CRON: z.string().default("30 13 * * 1-5"),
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
