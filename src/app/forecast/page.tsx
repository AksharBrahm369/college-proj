"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ForecastChart } from "@/components/ForecastChart";
import { count, plural } from "@/lib/format";
import { useStore } from "@/lib/store";

export default function ForecastPage() {
  return <Suspense><ForecastView /></Suspense>;
}

function ForecastView() {
  const { state, analyses } = useStore();
  const params = useSearchParams();
  const [id, setId] = useState(params.get("p") ?? analyses[0]?.product.id);
  const a = analyses.find((x) => x.product.id === id) ?? analyses[0];
  if (!a) return <p>Add a product to see its forecast.</p>;

  const f = a.forecast;
  const next14 = f.daily.slice(0, 14).reduce((s, x) => s + x, 0);
  const whatIf = state.whatIf[a.product.id];
  const hasPast = next14 > 0;
  const emptyDays = a.product.history.slice(-35).filter((h) => h.out).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="max-w-2xl">
          {hasPast ? `Expect to sell ${count(next14)} in the next 14 days` : "No sales history or estimate yet"}
        </h1>
        <label className="w-full sm:w-72">
          <span className="mb-1 block font-medium">Product</span>
          <select className="field" value={a.product.id} onChange={(e) => setId(e.target.value)}>
            {state.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>

      {f.surge && (
        <p className="rounded-xl bg-amber-soft px-5 py-4 text-amber-ink">
          <strong>Sudden jump: {f.surge.ratio.toFixed(1)}× the usual sales.</strong> It may be a one-off, so the forecast
          is raised to {f.surge.applied.toFixed(1)}× rather than the full amount.
        </p>
      )}
      {whatIf && (
        <p className="rounded-xl bg-amber-soft px-5 py-4 text-amber-ink">
          This forecast includes your what-if of {whatIf}% extra demand.
        </p>
      )}

      <section className="panel p-5">
        <h2>{a.product.name}: units per day</h2>
        <div className="mt-2 flex flex-wrap gap-x-6 text-base text-soft">
          <span className="flex items-center gap-2"><i className="h-0.5 w-5 bg-leaf" /> Sold</span>
          <span className="flex items-center gap-2"><i className="w-5 border-t-2 border-dashed border-rust" /> Expected</span>
          <span className="flex items-center gap-2"><i className="h-3 w-5 bg-rust/15" /> Likely range</span>
        </div>
        <ForecastChart analysis={a} today={state.day} />
        {emptyDays > 0 && (
          <p className="text-soft">
            {plural(emptyDays, "day")} with an empty shelf {emptyDays === 1 ? "is" : "are"} ignored, because low sales then do not mean low demand.
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel p-5">
          <h2>How the quantity is worked out</h2>
          <dl className="mt-3">
            {[
              [`Expected sales over ${plural(a.coverDays, "day")}`, count(a.demand)],
              ["Safety stock for busier days", `+ ${count(a.target - a.demand)}`],
              ["Already in stock", `− ${count(a.product.stock)}`],
              ["On the way", `− ${count(a.onOrder)}`],
              [`Needed, in packs of ${a.product.pack}`, count(a.needPacks * a.product.pack)],
            ].map(([k, v], i) => (
              <div key={k} className={`flex justify-between gap-4 border-t border-line py-2.5 ${i === 4 ? "font-bold" : ""}`}>
                <dt>{k}</dt><dd className="whitespace-nowrap">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-soft">
            {plural(a.coverDays, "day")} = {a.product.leadDays} for delivery + 7 until the next buying round.
          </p>
        </section>
        <section className="panel p-5">
          <h2>Which method was most accurate</h2>
          <p className="mt-1 text-soft">Each method predicted 14 past days without seeing them. The closest one is used.</p>
          {f.errors.length === 0 ? (
            <p className="mt-3">
              Needs 28 days of sales to compare methods.{" "}
              {f.method === "Your estimate" ? "Your own estimate is used until there is a week of sales." : "A simple average is used until then."}
            </p>
          ) : (
            <table className="mt-3 w-full">
              <thead><tr><th className="th pl-0">Method</th><th className="th pr-0 text-right">Average miss per day</th></tr></thead>
              <tbody>
                {f.errors.map((e) => (
                  <tr key={e.method} className={e.method === f.method ? "font-bold" : ""}>
                    <td className="td pl-0">{e.method}{e.method === f.method && " (used)"}</td>
                    <td className="td pr-0 text-right">{e.error.toFixed(2)} units</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
