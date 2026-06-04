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
 * Errors are surfaced honestly — success is shown only on a real 201.
 */
export function FeedbackButtons({ runId, symbol }: Props) {
  const [comment, setComment] = useState("");
  const mutation = useMutation({
    mutationFn: (rating: FeedbackRating) =>
      api.sendFeedback({ runId, symbol, rating, comment: comment || undefined }),
  });

  if (mutation.isSuccess) {
    return <p className="mt-4 text-xs text-gain">Thanks — feedback recorded.</p>;
  }

  return (
    <div className="mt-4 border-t border-edge/60 pt-3">
      <input
        type="text"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Optional comment…"
        className="mb-2 w-full rounded-lg border border-edge bg-canvas/60 px-2.5 py-1.5 text-sm text-fg placeholder:text-fg-subtle focus:border-brand/50 focus:outline-none"
      />
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => mutation.mutate("up")}
          disabled={mutation.isPending}
          className="rounded-lg border border-edge bg-raised/40 px-3 py-1.5 text-sm text-fg-muted transition hover:border-gain/60 hover:text-gain disabled:opacity-50"
        >
          👍 Helpful
        </button>
        <button
          type="button"
          onClick={() => mutation.mutate("down")}
          disabled={mutation.isPending}
          className="rounded-lg border border-edge bg-raised/40 px-3 py-1.5 text-sm text-fg-muted transition hover:border-loss/60 hover:text-loss disabled:opacity-50"
        >
          👎 Off
        </button>
      </div>
      {mutation.isError && (
        <p className="mt-1 text-xs text-loss">Couldn't save feedback — please try again.</p>
      )}
    </div>
  );
}
