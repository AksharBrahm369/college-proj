"use client";

import Link from "next/link";
import { useState } from "react";
import { TrendingUp } from "lucide-react";
import { MovementDialog, type MovementRequest } from "@/components/MovementDialog";
import { StatusTag } from "@/components/ui";
import { count, money, plural } from "@/lib/format";
import { useStore } from "@/lib/store";

export default function Today() {
  const { state, analyses, plan } = useStore();
  const [moving, setMoving] = useState<MovementRequest | null>(null);

  const alerts = analyses
    .filter((a) => a.status === "out" || a.status === "urgent" || a.status === "low")
    .sort((a, b) => a.daysLeft - a.product.leadDays - (b.daysLeft - b.product.leadDays));
  const late = alerts.filter((a) => a.status !== "low").length;
  const surges = analyses.filter((a) => a.forecast.surge);
  const excess = analyses.filter((a) => a.status === "excess");
  const stockValue = state.products.reduce((s, p) => s + p.stock * p.cost, 0);
  const soldToday = state.products.reduce((s, p) => s + p.soldToday * p.price, 0);
  const buying = plan.lines.filter((l) => l.qty > 0).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="max-w-3xl">
          {late > 0
            ? `${plural(late, "product")} will run out before a new delivery can arrive`
            : alerts.length > 0
              ? `${plural(alerts.length, "product")} running low, none critical`
              : "Every shelf is covered"}
        </h1>
        <div className="flex gap-2">
          <button className="btn" onClick={() => setMoving({ type: "in" })}>Receive stock</button>
          <button className="btn btn-main" onClick={() => setMoving({ type: "out" })}>Record a sale</button>
        </div>
      </div>

      {surges.map((a) => (
        <div key={a.product.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-amber-soft px-5 py-4 text-amber-ink">
          <TrendingUp aria-hidden />
          <p className="min-w-0 flex-1 basis-72">
            <strong>{a.product.name} is selling at {a.forecast.surge!.ratio.toFixed(1)}× its usual rate.</strong>{" "}
            The forecast and buying plan already allow for it.
          </p>
          <Link href={`/forecast?p=${a.product.id}`} className="font-semibold underline">View forecast</Link>
        </div>
      ))}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section className="panel overflow-hidden">
          <h2 className="px-5 pt-5 pb-1">Low stock</h2>
          <p className="px-5 pb-4 text-soft">Bar: days of stock left. Line: days the supplier needs to deliver.</p>
          {alerts.length === 0 && <p className="px-5 pb-6">Nothing is low. New alerts appear here as you record sales.</p>}
          <ul>
            {alerts.map((a) => {
              const max = 10;
              const short = a.daysLeft < a.product.leadDays;
              return (
                <li key={a.product.id} className="grid items-center gap-x-4 gap-y-1 border-t border-line px-5 py-3 sm:grid-cols-[12rem_1fr_8.5rem]">
                  <div>
                    <div className="font-semibold">{a.product.name}</div>
                    <div className="text-base text-soft">
                      {count(a.product.stock)} left{a.onOrder > 0 && `, ${count(a.onOrder)} on the way`}
                    </div>
                  </div>
                  <div
                    className="relative h-6 rounded bg-floor" role="img"
                    aria-label={`${plural(a.daysLeft, "day")} of stock left, delivery takes ${plural(a.product.leadDays, "day")}`}
                  >
                    <div
                      className={`h-full rounded ${short ? "bg-chilli" : "bg-turmeric"}`}
                      style={{ width: `${Math.min(100, (Math.max(0.15, a.daysLeft) / max) * 100)}%` }}
                    />
                    <div
                      className="absolute -inset-y-1 w-0.5 bg-ink"
                      style={{ left: `${Math.min(99.5, (a.product.leadDays / max) * 100)}%` }}
                    />
                  </div>
                  <div className="sm:text-right"><StatusTag status={a.status} /></div>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="space-y-6">
          <section className="on-dark rounded-xl bg-pine p-5 text-white">
            <h2>Suggested purchase</h2>
            <p className="mt-2 text-4xl font-bold">{money(plan.spend)}</p>
            <p className="mt-1 text-white/85">
              {plural(buying, "product")} within the {money(plan.available)} you have left to spend. Protects about{" "}
              {money(plan.profitProtected)} of profit.
            </p>
            <Link href="/plan" className="btn btn-main mt-4 w-full">Open buying plan</Link>
          </section>
          <dl className="panel divide-y divide-line px-5">
            {[
              ["Stock value at cost", money(stockValue)],
              ["Sold today", money(soldToday)],
              ["Products tracked", count(state.products.length)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between py-3">
                <dt className="text-soft">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          {excess.length > 0 && (
            <p className="text-soft">
              Too much on the shelf: {excess.map((a) => a.product.name).join(", ")}. Skip buying and consider a discount.
            </p>
          )}
        </aside>
      </div>
      {moving && <MovementDialog request={moving} onClose={() => setMoving(null)} />}
    </div>
  );
}
