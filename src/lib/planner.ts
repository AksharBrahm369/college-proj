/**
 * BUYING PLAN
 *
 * For each product we work out how much is really needed. Then the budget is
 * spent one supplier pack at a time:
 *   Round 1: must-have items get enough to last until delivery plus 3 days.
 *   Round 2: items that are out, urgent or low. Each time, buy the pack that
 *            protects the most profit per rupee.
 *   Round 3: any money left tops up healthy items for next week.
 * The 1st pack of an empty shelf is worth a lot, the 5th much less, so money
 * naturally moves to where it matters.
 */
import { forecast, type Forecast } from "./forecast";
import type { AppState, Change, Product, Strategy } from "./types";

export const REVIEW_DAYS = 7; // the owner buys about once a week
const MUST_HAVE_EXTRA_DAYS = 3;
const Z = 1.65; // safety stock covers demand 95% of the time

export type Status = "out" | "urgent" | "low" | "ok" | "excess";

const needsOrderNow = (a: Analysis) => a.status !== "ok" && a.status !== "excess";

export type Analysis = {
  product: Product;
  forecast: Forecast;
  onOrder: number;
  daysLeft: number; // until the shelf is empty (stock only)
  safety: number;
  reorderPoint: number;
  coverDays: number; // days this purchase has to last
  demand: number; // expected demand over coverDays
  demandSd: number;
  target: number;
  needPacks: number;
  minPacks: number; // must-have items only: bought before anything else
  status: Status;
};

export type PlanLine = {
  analysis: Analysis;
  qty: number;
  needQty: number;
  cost: number;
  needCost: number;
  profitProtected: number;
  profitStillAtRisk: number;
};

export type Plan = {
  lines: PlanLine[];
  available: number;
  spend: number;
  needCost: number;
  profitProtected: number;
  profitStillAtRisk: number;
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Chance that a normal variable is above z. */
function chanceAbove(z: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
  const p =
    d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? p : 1 - p;
}

/** Units of demand we expect to turn away if we hold `units`. */
export function expectedShortage(a: Analysis, units: number) {
  if (a.demandSd < 0.01) return Math.max(0, a.demand - units);
  const z = (units - a.demand) / a.demandSd;
  const density = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
  return Math.max(0, a.demandSd * (density - z * chanceAbove(z)));
}

export function analyse(state: AppState): Analysis[] {
  const onOrder: Record<string, number> = {};
  for (const o of state.orders)
    if (o.status === "on the way")
      for (const l of o.lines) onOrder[l.productId] = (onOrder[l.productId] ?? 0) + l.qty;

  return state.products.map((product) => {
    const f = forecast(product, state.day, state.whatIf[product.id] ?? 0);
    const incoming = onOrder[product.id] ?? 0;
    const lead = Math.min(product.leadDays, 30);

    let left = product.stock;
    let daysLeft = 0;
    while (daysLeft < f.daily.length && left >= f.daily[daysLeft]) left -= f.daily[daysLeft++];
    if (product.stock <= 0) daysLeft = 0;

    const leadDemand = sum(f.daily.slice(0, lead));
    const safety = Math.ceil(Z * f.sigma * Math.sqrt(lead));
    const reorderPoint = Math.ceil(leadDemand + safety);

    const coverDays = lead + REVIEW_DAYS;
    const demand = sum(f.daily.slice(0, coverDays));
    const demandSd = f.sigma * Math.sqrt(coverDays);
    const target = Math.ceil(demand + Z * demandSd);
    const position = product.stock + incoming;
    const needPacks = Math.max(0, Math.ceil((target - position) / product.pack));

    const minimum = sum(f.daily.slice(0, lead + MUST_HAVE_EXTRA_DAYS));
    const minPacks = product.mustHave
      ? Math.min(needPacks, Math.max(0, Math.ceil((minimum - position) / product.pack)))
      : 0;

    let status: Status = "ok";
    if (product.stock <= 0) status = "out";
    else if (daysLeft < lead && position <= reorderPoint) status = "urgent";
    else if (position <= reorderPoint) status = "low";
    else if (daysLeft >= f.daily.length) status = "excess";

    return {
      product, forecast: f, onOrder: incoming, daysLeft, safety, reorderPoint,
      coverDays, demand, demandSd, target, needPacks, minPacks, status,
    };
  });
}

export function buildPlan(analyses: Analysis[], available: number, strategy: Strategy): Plan {
  const packs: Record<string, number> = {};
  let money = Math.max(0, available);

  const worthOfNextPack = (a: Analysis) => {
    const { pack, stock, cost, price, id } = a.product;
    const have = stock + a.onOrder + (packs[id] ?? 0) * pack;
    const unitsSaved = expectedShortage(a, have) - expectedShortage(a, have + pack);
    const worth =
      strategy === "profit"
        ? unitsSaved * Math.max(0, price - cost) // rupees of profit
        : unitsSaved / Math.max(1, a.demand); // share of this product's demand
    return worth / (pack * cost);
  };

  const buyUpTo = (limit: (a: Analysis) => number) => {
    for (;;) {
      let best: Analysis | null = null;
      let bestWorth = 0;
      for (const a of analyses) {
        const packCost = a.product.pack * a.product.cost;
        if ((packs[a.product.id] ?? 0) >= limit(a) || packCost > money) continue;
        const worth = worthOfNextPack(a);
        if (worth > bestWorth) {
          best = a;
          bestWorth = worth;
        }
      }
      if (!best) return;
      packs[best.product.id] = (packs[best.product.id] ?? 0) + 1;
      money -= best.product.pack * best.product.cost;
    }
  };

  buyUpTo((a) => a.minPacks);
  buyUpTo((a) => (needsOrderNow(a) ? a.needPacks : 0));
  buyUpTo((a) => a.needPacks);

  const lines = analyses
    .filter((a) => a.needPacks > 0)
    .map((a): PlanLine => {
      const { pack, cost, price, stock, id } = a.product;
      const qty = (packs[id] ?? 0) * pack;
      const margin = Math.max(0, price - cost);
      const have = stock + a.onOrder;
      const before = expectedShortage(a, have) * margin;
      const after = expectedShortage(a, have + qty) * margin;
      return {
        analysis: a,
        qty,
        needQty: a.needPacks * pack,
        cost: qty * cost,
        needCost: a.needPacks * pack * cost,
        profitProtected: before - after,
        profitStillAtRisk: after,
      };
    })
    .sort((a, b) => b.profitProtected - a.profitProtected || b.needCost - a.needCost);

  return {
    lines,
    available,
    spend: sum(lines.map((l) => l.cost)),
    needCost: sum(lines.map((l) => l.needCost)),
    profitProtected: sum(lines.map((l) => l.profitProtected)),
    profitStillAtRisk: sum(lines.map((l) => l.profitStillAtRisk)),
  };
}

export function planFor(state: AppState) {
  const analyses = analyse(state);
  return {
    analyses,
    plan: buildPlan(analyses, state.budget - state.spent, state.strategy),
  };
}

export const planQuantities = (state: AppState): Record<string, number> =>
  Object.fromEntries(planFor(state).plan.lines.map((l) => [l.analysis.product.id, l.qty]));

export function diffPlans(before: Record<string, number>, after: Record<string, number>): Change[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .map((productId) => ({ productId, from: before[productId] ?? 0, to: after[productId] ?? 0 }))
    .filter((c) => c.from !== c.to)
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from));
}

/** Plain-language reason for a line in the plan. */
export function explain(line: PlanLine): string {
  const { analysis: a, qty, needQty } = line;
  const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);
  const parts: string[] = [];

  if (a.status === "out") parts.push("Shelf is empty");
  else if (a.daysLeft < a.product.leadDays)
    parts.push(`Runs out in ${days(a.daysLeft)}, delivery takes ${days(a.product.leadDays)}`);
  else if (a.daysLeft >= a.forecast.daily.length) parts.push("Plenty on the shelf");
  else parts.push(`${days(a.daysLeft)} of stock left`);

  if (a.forecast.surge)
    parts.push(`selling ${a.forecast.surge.ratio.toFixed(1)}× the usual rate`);

  if (a.product.mustHave && a.minPacks > 0 && qty > 0) parts.push("must-have, so it is covered first");
  if (qty === 0)
    parts.push(needsOrderNow(a) ? "budget went to items that protect more per rupee" : "can wait for the next buying round");
  else if (qty < needQty) parts.push(`budget covers ${Math.round((qty / needQty) * 100)}% of the need`);
  return parts.join("; ") + ".";
}
