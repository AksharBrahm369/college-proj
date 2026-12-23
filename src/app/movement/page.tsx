"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MovementDialog, type MovementRequest } from "@/components/MovementDialog";
import { addDays, clock, count, isoDay, parseDay, plural, shortDate } from "@/lib/format";
import { useStore } from "@/lib/store";

const DAYS = 14;
const PAGE = 20;

type Row = { id: string; day: string; at?: number; type: "in" | "out"; productId: string; qty: number; note: string };

export default function MovementPage() {
  const { state } = useStore();
  const [productId, setProductId] = useState("all");
  const [type, setType] = useState<"all" | "in" | "out">("all");
  const [limit, setLimit] = useState(PAGE);
  const [moving, setMoving] = useState<MovementRequest | null>(null);

  const today = parseDay(state.day);
  const days = Array.from({ length: DAYS }, (_, i) => isoDay(addDays(today, i - DAYS + 1)));

  // Finished days: sales come from the daily totals. Today: each sale on its own line.
  const recorded: Row[] = state.movements
    .map((m) => ({ ...m, day: isoDay(new Date(m.at)) }))
    .filter((m) => !(m.type === "out" && m.note === "Sold" && m.day !== state.day));
  const dailySales: Row[] = state.products.flatMap((p) =>
    p.history
      .filter((h) => h.d >= days[0] && h.d < state.day && h.q > 0)
      .map((h) => ({ id: `${p.id}-${h.d}`, day: h.d, type: "out" as const, productId: p.id, qty: h.q, note: "Sales for the day" })),
  );
  const rows = [...recorded, ...dailySales]
    .filter((r) => r.day >= days[0] && (productId === "all" || r.productId === productId))
    .sort((a, b) => b.day.localeCompare(a.day) || (b.at ?? 0) - (a.at ?? 0));

  const chart = days.map((day) => {
    const total = (t: "in" | "out") => rows.filter((r) => r.day === day && r.type === t).reduce((s, r) => s + r.qty, 0);
    return { day, in: total("in"), out: total("out") };
  });
  const sum = (t: "in" | "out") => chart.reduce((s, d) => s + d[t], 0);
  const listed = rows.filter((r) => type === "all" || r.type === type);
  const names = new Map(state.products.map((p) => [p.id, p.name]));
  const label = (iso: string) => (iso === state.day ? "Today" : shortDate(parseDay(iso)));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="max-w-2xl">
          {count(sum("in"))} units came in and {count(sum("out"))} went out in {DAYS} days
        </h1>
        <div className="flex gap-2">
          <button className="btn" onClick={() => setMoving({ type: "in" })}>Receive stock</button>
          <button className="btn btn-main" onClick={() => setMoving({ type: "out" })}>Record a sale</button>
        </div>
      </div>

      <section className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-6 text-soft">
            <span className="flex items-center gap-2"><i className="size-3.5 rounded-sm bg-leaf" /> In</span>
            <span className="flex items-center gap-2"><i className="size-3.5 rounded-sm bg-rust" /> Out</span>
          </div>
          <select
            className="field max-w-64" aria-label="Product" value={productId}
            onChange={(e) => {
              setProductId(e.target.value);
              setLimit(PAGE);
            }}
          >
            <option value="all">All products</option>
            {state.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div className="mt-3 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart} barGap={2} margin={{ top: 8, right: 8, bottom: 4, left: -8 }}>
              <CartesianGrid vertical={false} stroke="#dfe8e4" />
              <XAxis
                dataKey="day" tickFormatter={label} minTickGap={16} tickLine={false}
                axisLine={{ stroke: "#9db3ab" }} tick={{ fill: "#4d625b", fontSize: 14 }}
              />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#4d625b", fontSize: 14 }} />
              <Tooltip
                cursor={{ fill: "#eaf0ee" }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as (typeof chart)[number] | undefined;
                  if (!active || !p) return null;
                  return (
                    <div className="rounded-lg border border-line bg-white px-3 py-2 text-base shadow-md">
                      <div className="font-semibold">{label(p.day)}</div>
                      <div>{count(p.in)} in</div>
                      <div>{count(p.out)} out</div>
                    </div>
                  );
                }}
              />
              <Bar dataKey="in" fill="#1b7f5f" maxBarSize={18} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="out" fill="#c2570c" maxBarSize={18} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2>{plural(listed.length, "entry", "entries")}</h2>
          <select
            className="field max-w-48" aria-label="Direction" value={type}
            onChange={(e) => setType(e.target.value as typeof type)}
          >
            <option value="all">In and out</option>
            <option value="in">In only</option>
            <option value="out">Out only</option>
          </select>
        </div>
        <ul>
          {listed.slice(0, limit).map((r) => (
            <li key={r.id} className="flex flex-wrap justify-between gap-x-4 border-t border-line px-5 py-2.5">
              <span>
                <strong className={r.type === "in" ? "text-leaf" : "text-rust"}>
                  {r.type === "in" ? "In" : "Out"} {count(r.qty)}
                </strong>{" "}
                {names.get(r.productId) ?? "Removed product"}
              </span>
              <span className="text-soft">{r.note}, {label(r.day)}{r.at && ` ${clock(r.at)}`}</span>
            </li>
          ))}
        </ul>
        {listed.length > limit && (
          <div className="border-t border-line p-4 text-center">
            <button className="btn" onClick={() => setLimit(limit + 50)}>Show more</button>
          </div>
        )}
      </section>
      {moving && <MovementDialog request={moving} onClose={() => setMoving(null)} />}
    </div>
  );
}
