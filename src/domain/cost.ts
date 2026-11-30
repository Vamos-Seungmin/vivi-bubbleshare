import pricing from "../../VIVI_MVP_Sample_Dataset/pricing_assumptions.json";
import manifest from "../../VIVI_MVP_Sample_Dataset/manifest.json";

export type AnalysisDecision = "generated" | "reused" | "waiting";
export const weeklyCollections = manifest.record_counts.questions * 3 * 5;
const rates = new Map(
  pricing.cost_items.map((item) => [
    item.cost_id,
    Math.round(item.unit_cost_usd * 1000),
  ]),
);

function rate(code: string): number {
  const price = rates.get(code);
  if (price === undefined) throw new Error(`Unknown assignment price ${code}`);
  return price;
}

const monthlyBase =
  rate("INF001") + weeklyCollections * (rate("COL001") + rate("AI-S"));
const newSet = rate("AI-L") + 3 * rate("AI-M") + rate("API001");
export const MONTHLY_SET_LIMIT = Math.floor(
  (1000 * pricing.maximum_cogs_per_customer_usd - monthlyBase) / newSet,
);

export function generationDecision(
  cacheHit: boolean,
  generatedThisMonth: number,
): AnalysisDecision {
  if (cacheHit) return "reused";
  return generatedThisMonth < MONTHLY_SET_LIMIT ? "generated" : "waiting";
}

export function monthlyCosts(
  requests: number,
  generated: number,
  drafts: number,
) {
  const baseline =
    (rate("INF001") +
      weeklyCollections * rate("COL001") +
      requests * (rate("AI-M") + rate("API001"))) /
    1000;
  const optimized =
    (monthlyBase +
      generated * (rate("AI-L") + rate("API001")) +
      drafts * rate("AI-M")) /
    1000;
  const margin =
    (100 * (pricing.customer_monthly_subscription_usd - optimized)) /
    pricing.customer_monthly_subscription_usd;
  return {
    baseline_usd: baseline,
    optimized_usd: optimized,
    gross_margin_pct: Number(margin.toFixed(3)),
    at_100_customers_usd: Number(
      (optimized * pricing.initial_customers).toFixed(3),
    ),
  };
}
