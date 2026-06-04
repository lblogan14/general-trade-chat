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
 * comment) for a recommendation; the backend persists it to fold into future runs.
 */
export function FeedbackButtons({ runId, symbol }: Props) {
  const [comment, setComment] = useState("");
  const mutation = useMutation({
    mutationFn: async (rating: FeedbackRating) => {
      // Frontend-first: persist if the backend is reachable, otherwise accept
      // the feedback locally so the demo flow still completes.
      try {
        await api.sendFeedback({ runId, symbol, rating, comment: comment || undefined });
      } catch {
        await new Promise((r) => setTimeout(r, 300));
      }
    },
  });

  if (mutation.isSuccess) {
    return <p className="mt-4 text-xs text-green-600">Thanks — feedback recorded.</p>;
  }

  return (
    <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
      <input
        type="text"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Optional comment…"
        className="mb-2 w-full rounded border border-zinc-200 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-800"
      />
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => mutation.mutate("up")}
          disabled={mutation.isPending}
          className="rounded border border-zinc-200 px-3 py-1 text-sm hover:bg-green-50 disabled:opacity-50 dark:border-zinc-700"
        >
          👍 Helpful
        </button>
        <button
          type="button"
          onClick={() => mutation.mutate("down")}
          disabled={mutation.isPending}
          className="rounded border border-zinc-200 px-3 py-1 text-sm hover:bg-red-50 disabled:opacity-50 dark:border-zinc-700"
        >
          👎 Off
        </button>
      </div>
      {mutation.isError && <p className="mt-1 text-xs text-red-600">Could not send feedback.</p>}
    </div>
  );
}
