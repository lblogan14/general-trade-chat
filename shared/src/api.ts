import { z } from "zod";
import { recommendationRunSchema } from "./recommendation.js";
import { scopeSchema } from "./scope.js";

/**
 * POST /api/runs — trigger a swarm run on demand. `scope` is optional: when
 * omitted, the backend builds the scope from the saved preference pool.
 */
export const triggerRunInputSchema = z.object({
  scope: scopeSchema.optional(),
});
export type TriggerRunInput = z.infer<typeof triggerRunInputSchema>;

/** GET /api/runs — paginated list of recent runs. */
export const listRunsResponseSchema = z.object({
  runs: z.array(recommendationRunSchema),
});
export type ListRunsResponse = z.infer<typeof listRunsResponseSchema>;

/** Shape returned by GET /api/health. */
export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  agentMode: z.enum(["stub", "live"]),
  version: z.string(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
