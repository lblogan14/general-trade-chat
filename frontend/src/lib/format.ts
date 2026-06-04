import type { Action, Recommendation } from "@gtas/shared";

/** Tailwind classes for each action's badge. */
const ACTION_STYLES: Record<Action, string> = {
  buy: "bg-green-600 text-white",
  accumulate: "bg-green-500/80 text-white",
  hold: "bg-zinc-400 text-white",
  reduce: "bg-orange-500 text-white",
  sell: "bg-red-600 text-white",
  short: "bg-red-700 text-white",
};

export function actionStyle(action: Action): string {
  return ACTION_STYLES[action];
}

/** Conviction (0..1) → integer percent for display. */
export function convictionPercent(conviction: number): number {
  return Math.round(Math.max(0, Math.min(1, conviction)) * 100);
}

const AGREEMENT_LABELS: Record<Recommendation["agentAgreement"], string> = {
  unanimous: "Unanimous",
  majority: "Majority",
  split: "Split",
  contested: "Contested",
};

export function agreementLabel(agreement: Recommendation["agentAgreement"]): string {
  return AGREEMENT_LABELS[agreement];
}
