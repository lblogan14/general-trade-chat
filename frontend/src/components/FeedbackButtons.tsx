import type { FeedbackRating } from "@gtas/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";

interface Props {
  runId: string;
  symbol: string;
}

/**
 * The human half of the feedback loop. Sends thumbs up/down (optionally with a
 * comment) for a recommendation; the backend persists it against the (real) run.
 * Errors are surfaced honestly — success is shown only on a real 201, and the
 * buttons stay mounted afterward so a mis-click can be corrected (re-rating
 * overwrites the previous submission).
 */
export function FeedbackButtons({ runId, symbol }: Props) {
  const [comment, setComment] = useState("");
  const mutation = useMutation({
    mutationFn: (rating: FeedbackRating) =>
      api.sendFeedback({ runId, symbol, rating, comment: comment || undefined }),
  });

  // The rating that last submitted successfully (highlighted; re-rating replaces it).
  const submitted = mutation.isSuccess ? mutation.variables : undefined;

  const ratingButton = (rating: FeedbackRating, label: string, hover: string) => {
    const chosen = submitted === rating;
    return (
      <button
        type="button"
        onClick={() => mutation.mutate(rating)}
        disabled={mutation.isPending}
        aria-pressed={chosen}
        className={`rounded-lg border px-3 py-1.5 text-sm transition disabled:opacity-50 ${
          chosen
            ? "border-brand bg-brand/15 text-fg"
            : `border-edge bg-raised/40 text-fg-muted ${hover}`
        }`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="mt-4 border-t border-edge/60 pt-3">
      <input
        type="text"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Optional comment…"
        className="mb-2 w-full rounded-lg border border-edge bg-canvas/60 px-2.5 py-1.5 text-sm text-fg placeholder:text-fg-subtle focus:border-brand/50 focus:outline-none"
      />
      <div className="flex items-center gap-2">
        {ratingButton("up", "👍 Helpful", "hover:border-gain/60 hover:text-gain")}
        {ratingButton("down", "👎 Off", "hover:border-loss/60 hover:text-loss")}
        {submitted && !mutation.isPending && (
          <span className="text-xs text-gain">Recorded — you can change it.</span>
        )}
      </div>
      {mutation.isError && (
        <p className="mt-1 text-xs text-loss">Couldn't save feedback — please try again.</p>
      )}
    </div>
  );
}
