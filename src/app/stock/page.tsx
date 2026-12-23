"use client";

import { useRef, useState } from "react";
import { MovementDialog, type MovementRequest } from "@/components/MovementDialog";
import { ProductDialog } from "@/components/ProductDialog";
import { StatusTag, statusLabel } from "@/components/ui";
import { count, money } from "@/lib/format";
import type { Status } from "@/lib/planner";
import { useStore } from "@/lib/store";
import type { Product } from "@/lib/types";

const ORDER: Status[] = ["out", "urgent", "low", "ok", "excess"];

/** Accepts 2026-12-01 and the 01-12-2026 or 01/12/2026 that Excel likes to save. */
const toIso = (text = "") => {
  const m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(text);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : text;
};

export default function StockPage() {
  const { state, analyses, importSales } = useStore();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status | "all">("all");
  const [moving, setMoving] = useState<MovementRequest | null>(null);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [problem, setProblem] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const q = query.trim().toLowerCase();
  const rows = analyses
    .filter((a) => status === "all" || a.status === status)
    .filter((a) => [a.product.name, a.product.sku, a.product.category, a.product.supplier].some((t) => t.toLowerCase().includes(q)))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.daysLeft - b.daysLeft);

  const readFile = async (f: File) => {
    const rows = (await f.text())
      .replace(/^\ufeff/, "")
      .split(/\r?\n/)
      .map((line) => line.split(",").map((c) => c.trim().replace(/^"|"$/g, "")))
      .map(([date, sku, qty]) => ({ date: toIso(date), sku, qty: qty ? Number(qty) : NaN }))
      .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.sku && r.qty >= 0);
    if (!rows.length)
      return setProblem("No sales found in that file. Use three columns: date (2026-12-01), product code, quantity.");
    setProblem(importSales(rows) ? "" : "None of the product codes in that file match your products.");
  };

  const exportSales = () => {
    const lines = state.products.flatMap((p) => p.history.map((h) => `${h.d},${p.sku},${h.q}`));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["date,code,quantity\n" + lines.join("\n")], { type: "text/csv" }));
    a.download = `sales-${state.day}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1>Stock</h1>
        <div className="flex flex-wrap gap-2">
          <input
            ref={file} type="file" accept=".csv,text/csv" className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void readFile(f);
              e.target.value = "";
            }}
          />
          <button className="btn" onClick={() => file.current?.click()}>Import sales</button>
          <button className="btn" onClick={exportSales}>Export sales</button>
          <button className="btn" onClick={() => setEditing("new")}>Add product</button>
          <button className="btn btn-main" onClick={() => setMoving({ type: "out" })}>Record a sale</button>
        </div>
      </div>
      {problem && <p role="alert" className="rounded-lg bg-chilli-soft px-4 py-3 text-chilli">{problem}</p>}

      <section className="panel overflow-hidden">
        <div className="flex flex-wrap gap-3 p-4">
          <input
            type="search" className="field max-w-xs" placeholder="Search name, code or supplier"
            aria-label="Search products" value={query} onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="field max-w-52" aria-label="Filter by status" value={status}
            onChange={(e) => setStatus(e.target.value as Status | "all")}
          >
            <option value="all">All statuses</option>
            {ORDER.map((s) => (
              <option key={s} value={s}>{statusLabel(s)} ({analyses.filter((a) => a.status === s).length})</option>
            ))}
          </select>
        </div>
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[60rem]">
            <thead>
              <tr>
                <th className="th pl-5">Product</th>
                <th className="th">Status</th>
                <th className="th text-right">In stock</th>
                <th className="th text-right">On the way</th>
                <th className="th text-right">Reorder at</th>
                <th className="th text-right">Days left</th>
                <th className="th text-right">Cost / price</th>
                <th className="th pr-5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.product.id}>
                  <td className="td pl-5">
                    <div className="font-semibold">{a.product.name}</div>
                    <div className="text-base text-soft">
                      {a.product.sku}, {a.product.supplier}{a.product.mustHave && ", must-have"}
                    </div>
                  </td>
                  <td className="td"><StatusTag status={a.status} /></td>
                  <td className="td text-right text-xl font-bold">{count(a.product.stock)}</td>
                  <td className="td text-right">{a.onOrder ? count(a.onOrder) : "–"}</td>
                  <td className="td text-right">{count(a.reorderPoint)}</td>
                  <td className="td text-right">{a.daysLeft >= 45 ? "45+" : a.daysLeft}</td>
                  <td className="td text-right whitespace-nowrap">{money(a.product.cost)} / {money(a.product.price)}</td>
                  <td className="td pr-5">
                    <div className="flex justify-end gap-1.5">
                      <button className="btn btn-small" aria-label={`Sell ${a.product.name}`} onClick={() => setMoving({ type: "out", productId: a.product.id })}>Sell</button>
                      <button className="btn btn-small" aria-label={`Receive ${a.product.name}`} onClick={() => setMoving({ type: "in", productId: a.product.id })}>Receive</button>
                      <button className="btn btn-small" aria-label={`Edit ${a.product.name}`} onClick={() => setEditing(a.product)}>Edit</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="border-t border-line px-5 py-8">No products match. Clear the search or choose another status.</p>}
        </div>
      </section>

      {moving && <MovementDialog request={moving} onClose={() => setMoving(null)} />}
      {editing && <ProductDialog product={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
