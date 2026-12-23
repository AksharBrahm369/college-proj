"use client";

import Link from "next/link";
import { useState } from "react";
import { BudgetRail } from "@/components/BudgetRail";
import { StatusTag } from "@/components/ui";
import { clock, count, money, plural, shortDate } from "@/lib/format";
import { explain } from "@/lib/planner";
import { useStore } from "@/lib/store";

export default function PlanPage() {
  const { state, plan, setStrategy, placeOrders, startNewBudget } = useStore();
  const last = state.revisions[0];
  const recent = new Map((last?.changes ?? []).map((c) => [c.productId, c]));
  const buying = plan.lines.filter((l) => l.qty > 0);
  const testing = Object.keys(state.whatIf).length > 0;

  const download = () => {
    const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
    const rows = buying.map((l) => {
      const p = l.analysis.product;
      return [quote(p.supplier), quote(p.sku), quote(p.name), l.qty, p.cost, l.cost].join(",");
    });
    const blob = new Blob(["\ufeffSupplier,Code,Product,Quantity,Unit cost,Total\n" + rows.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `buying-plan-${state.day}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="space-y-8">
      <h1>What to buy with the money you have</h1>
      <section className="panel p-5 sm:p-6" aria-label="Budget"><BudgetRail /></section>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <section className="panel min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div>
              <h2>Recommended quantities</h2>
              <p className="text-soft">
                Protects {money(plan.profitProtected)} of profit. {money(plan.profitStillAtRisk)} stays at risk.
              </p>
            </div>
            <fieldset className="flex rounded-lg border border-[#9db3ab] p-1">
              <legend className="sr-only">Goal</legend>
              {([["profit", "Most profit"], ["coverage", "Fewest empty shelves"]] as const).map(([value, label]) => (
                <label
                  key={value}
                  className={`cursor-pointer rounded-md px-3 py-1.5 font-medium has-focus-visible:outline-3 has-focus-visible:outline-leaf ${
                    state.strategy === value ? "bg-pine text-white" : ""
                  }`}
                >
                  <input
                    type="radio" name="goal" className="sr-only"
                    checked={state.strategy === value} onChange={() => setStrategy(value)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          </div>
          {plan.lines.length === 0 ? (
            <p className="border-t border-line px-5 py-8">
              Nothing to buy. Stock and deliveries on the way cover the expected demand.
            </p>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[38rem]">
                <thead>
                  <tr className="border-t border-line">
                    <th className="th pl-5">Product</th>
                    <th className="th">Status</th>
                    <th className="th text-right">Buy</th>
                    <th className="th pr-5 text-right">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.lines.map((l) => {
                    const p = l.analysis.product;
                    const c = recent.get(p.id);
                    return (
                      <tr key={p.id} className={l.qty ? "" : "bg-[#f7faf9]"}>
                        <td className="td pl-5">
                          <div className="font-semibold">{p.name}</div>
                          <div className="max-w-[26rem] text-base text-soft">{explain(l)}</div>
                        </td>
                        <td className="td"><StatusTag status={l.analysis.status} /></td>
                        <td className="td text-right whitespace-nowrap">
                          <div className="text-xl font-bold">{count(l.qty)}</div>
                          <div className="text-base text-soft">of {count(l.needQty)} needed</div>
                          {c && c.to === l.qty && (
                            <div className={`text-base font-semibold ${c.to > c.from ? "text-leaf" : "text-chilli"}`}>
                              {c.to > c.from ? "▲ up" : "▼ down"} from {count(c.from)}
                            </div>
                          )}
                        </td>
                        <td className="td pr-5 text-right font-semibold whitespace-nowrap">{money(l.cost)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-4">
            {testing && (
              <p className="mr-auto max-w-xs text-amber-ink">A what-if is active. Clear it before placing real orders.</p>
            )}
            <button className="btn" onClick={download} disabled={!buying.length}>Download CSV</button>
            <button className="btn btn-main" onClick={placeOrders} disabled={!buying.length || testing}>
              Place orders for {money(plan.spend)}
            </button>
          </div>
        </section>

        <aside className="space-y-6">
          {state.spent > 0 && (
            <section className="panel p-5">
              <h2>{money(state.spent)} already ordered</h2>
              <p className="mt-1 text-soft">{money(plan.available)} of this budget is left.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/orders" className="btn btn-small">View orders</Link>
                <button className="btn btn-small" onClick={startNewBudget}>Start a new budget</button>
              </div>
            </section>
          )}
          <WhatIf />
          <section id="revisions" className="panel p-5">
            <h2>Plan revisions</h2>
            {state.revisions.length === 0 && (
              <p className="mt-2 text-soft">Change the budget, record a sale or try a what-if. Each revision is listed here.</p>
            )}
            <ol className="mt-3 max-h-[32rem] space-y-4 overflow-y-auto">
              {state.revisions.slice(0, 12).map((r) => (
                <li key={r.id}>
                  <div className="font-semibold">{r.title}</div>
                  <div className="text-base text-soft">{shortDate(r.at)}, {clock(r.at)}</div>
                  <ul className="mt-1">
                    {r.changes.slice(0, 4).map((c) => (
                      <li key={c.productId} className="flex justify-between gap-3 text-base">
                        <span>{state.products.find((p) => p.id === c.productId)?.name ?? "Removed product"}</span>
                        <span className={`font-semibold whitespace-nowrap ${c.to > c.from ? "text-leaf" : "text-chilli"}`}>
                          {count(c.from)} to {count(c.to)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {r.changes.length > 4 && <div className="text-base text-soft">and {r.changes.length - 4} more</div>}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}

function WhatIf() {
  const { state, setWhatIf, clearWhatIf } = useStore();
  const [id, setId] = useState(state.products[0]?.id ?? "");
  const active = Object.entries(state.whatIf);
  const pct = state.whatIf[id] ?? 0;
  return (
    <section className="panel p-5">
      <h2>What if demand jumps?</h2>
      <p className="mt-1 text-soft">Test a festival rush or a viral product. The plan adjusts as you drag.</p>
      <label className="mt-3 block">
        <span className="sr-only">Product</span>
        <select className="field" value={id} onChange={(e) => setId(e.target.value)}>
          {state.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className="mt-3 block">
        <span className="flex justify-between font-medium"><span>Extra demand</span><span>+{pct}%</span></span>
        <input
          type="range" min={0} max={200} step={10} value={pct} className="mt-1 h-8 w-full accent-leaf"
          onChange={(e) => setWhatIf(id, Number(e.target.value))}
        />
      </label>
      {active.length > 0 && (
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-base text-soft">{plural(active.length, "what-if")} active</span>
          <button className="btn btn-small" onClick={clearWhatIf}>Clear</button>
        </div>
      )}
    </section>
  );
}
