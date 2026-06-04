import { z } from "zod";

/**
 * User feedback on a recommendation. This is the human side of the feedback
 * loop: persisted, then RAG-injected as "lessons" into future runs alongside
 * the realized market outcome.
 */
export const feedbackRatingSchema = z.enum(["up", "down"]);
export type FeedbackRating = z.infer<typeof feedbackRatingSchema>;

/** Payload the frontend POSTs when a user reacts to a recommendation. */
export const feedbackInputSchema = z.object({
  runId: z.string().uuid(),
  symbol: z.string().min(1),
  rating: feedbackRatingSchema,
  comment: z.string().max(2000).optional(),
});
export type FeedbackInput = z.infer<typeof feedbackInputSchema>;

/** Persisted feedback record returned by the API. */
export const feedbackSchema = feedbackInputSchema.extend({
  id: z.string().uuid(),
  createdAt: z.string().datetime(),
});
export type Feedback = z.infer<typeof feedbackSchema>;
