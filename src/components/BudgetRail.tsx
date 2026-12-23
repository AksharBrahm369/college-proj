"use client";

import { useEffect, useState } from "react";
import { money, plural } from "@/lib/format";
import { useStore } from "@/lib/store";

/**
 * One bar for the whole decision. Solid green is what the budget buys, hatched
 * is what the shop needs but cannot afford yet. The yellow handle is the budget.
 */
export function BudgetRail() {
  const { state, plan, setBudget } = useStore();
  const [draft, setDraft] = useState(String(state.budget));
  useEffect(() => setDraft(String(state.budget)), [state.budget]);

  const everything = state.spent + plan.needCost;
  const scale = Math.max(10000, Math.ceil((everything * 1.12) / 5000) * 5000, state.budget);
  const width = (n: number) => `${(n / scale) * 100}%`;
  const funded = plan.lines.filter((l) => l.cost > 0);
  const short = plan.needCost - plan.spend;
  const left = plan.available - plan.spend;

  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <label>
          <span className="block font-medium">Purchase budget</span>
          <span className="flex items-center gap-1 text-3xl font-bold">
            ₹
            <input
              type="number" min={state.spent} step={500} value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => setBudget(Number(draft))}
              onKeyDown={(e) => e.key === "Enter" && setBudget(Number(draft))}
              className="w-40 rounded-lg border border-[#9db3ab] bg-white px-2 py-1"
            />
          </span>
        </label>
        <div className="flex gap-2">
          <button className="btn" onClick={() => setBudget(state.budget - 5000)}>Cut ₹5,000</button>
          <button className="btn" onClick={() => setBudget(state.budget + 5000)}>Add ₹5,000</button>
        </div>
        <p className="ml-auto max-w-md text-soft" aria-live="polite">
          {plan.needCost === 0
            ? "Every shelf is covered. Nothing to buy right now."
            : short > 0
              ? `Covering everything would take ${money(everything)}. This budget leaves ${money(short)} of it unbought.`
              : `This budget covers everything, with ${money(left)} to spare.`}
        </p>
      </div>

      <div className="relative mt-6 h-16">
        <div className="flex h-full overflow-hidden rounded-lg border border-line bg-floor">
          {state.spent > 0 && (
            <div
              className="segment flex items-center overflow-hidden border-r-2 border-white bg-pine px-2 text-base font-medium whitespace-nowrap text-white"
              style={{ width: width(state.spent) }} title={`Already ordered: ${money(state.spent)}`}
            >
              Ordered
            </div>
          )}
          {funded.map((l) => (
            <div
              key={l.analysis.product.id}
              className="segment flex items-center overflow-hidden border-r-2 border-white bg-leaf text-base font-medium whitespace-nowrap text-white"
              style={{ width: width(l.cost) }}
              title={`${l.analysis.product.name}: ${l.qty} for ${money(l.cost)}`}
            >
              {l.cost / scale > 0.075 && (
                <span className="truncate px-2">{l.analysis.product.name.split(" ").slice(0, 2).join(" ")}</span>
              )}
            </div>
          ))}
          <div className="segment" style={{ width: width(Math.max(0, left)) }} />
          <div className="segment unfunded" style={{ width: width(short) }} title={`Not affordable yet: ${money(short)}`} />
        </div>
        <input
          type="range" className="rail-input" aria-label="Purchase budget"
          min={0} max={scale} step={500} value={state.budget} aria-valuetext={money(state.budget)}
          onChange={(e) => setBudget(Number(e.target.value))}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-base text-soft">
        <span className="flex items-center gap-2">
          <i className="size-3.5 rounded-sm bg-leaf" /> Buying: {money(plan.spend)} on {plural(funded.length, "product")}
        </span>
        <span className="flex items-center gap-2">
          <i className="unfunded size-3.5 rounded-sm border border-line" /> Needed, not affordable: {money(short)}
        </span>
        <span className="flex items-center gap-2">
          <i className="h-3.5 w-2 rounded-sm border border-pine bg-turmeric" /> Drag to change the budget
        </span>
      </div>
    </div>
  );
}
