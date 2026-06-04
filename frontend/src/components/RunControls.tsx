import { defaultScope } from "@gtas/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";

/**
 * Triggers a swarm run on demand using the default scope. A fuller UI would
 * expose a scope editor (symbols / asset classes / strategies / horizon).
 */
export function RunControls() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => api.triggerRun({ scope: defaultScope }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["runs"] }),
  });

  return (
    <button
      type="button"
      onClick={() => mutation.mutate()}
      disabled={mutation.isPending}
      className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
    >
      {mutation.isPending ? "Running swarm…" : "Run swarm now"}
    </button>
  );
}
