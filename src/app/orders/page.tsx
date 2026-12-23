"use client";

import Link from "next/link";
import { useState } from "react";
import { count, isoDay, money, shortDate } from "@/lib/format";
import { useStore } from "@/lib/store";

export default function OrdersPage() {
  const { state, receiveOrder, cancelOrder, reset } = useStore();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="space-y-8">
      <h1>Purchase orders</h1>
      {state.orders.length === 0 && (
        <div className="panel p-6">
          <p>No orders yet. Place them from the buying plan and they are grouped here by supplier.</p>
          <Link href="/plan" className="btn btn-main mt-4">Open buying plan</Link>
        </div>
      )}
      <div className="grid items-start gap-6 md:grid-cols-2">
        {state.orders.map((o) => (
          <section key={o.id} className="panel p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2>{o.supplier}</h2>
                <p className="text-soft">
                  {o.status === "received"
                    ? "Received"
                    : o.status === "cancelled"
                      ? "Cancelled"
                      : `Ordered ${shortDate(o.placedAt)}, due ${shortDate(o.dueAt)}`}
                  {o.status === "on the way" && isoDay(new Date(o.dueAt)) < state.day && (
                    <strong className="text-chilli"> (late)</strong>
                  )}
                </p>
              </div>
              <strong className="text-xl">{money(o.lines.reduce((s, l) => s + l.cost, 0))}</strong>
            </div>
            <ul className="mt-3">
              {o.lines.map((l) => (
                <li key={l.productId} className="flex justify-between gap-3 border-t border-line py-2">
                  <span>{state.products.find((p) => p.id === l.productId)?.name ?? "Removed product"}</span>
                  <span className="text-soft">{count(l.qty)} for {money(l.cost)}</span>
                </li>
              ))}
            </ul>
            {o.status === "on the way" && (
              <div className="mt-3 flex gap-2">
                <button className="btn btn-main flex-1" onClick={() => receiveOrder(o.id)}>Mark as received</button>
                <button className="btn" onClick={() => cancelOrder(o.id)}>Cancel order</button>
              </div>
            )}
          </section>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-6 text-soft">
        <p className="mr-auto">StockPilot opens with a sample grocery shop. Everything you change is saved on this computer.</p>
        <button
          className="btn"
          onClick={() => {
            if (confirming) reset();
            setConfirming(!confirming);
          }}
        >
          {confirming ? "Yes, erase my changes" : "Restore sample shop"}
        </button>
      </div>
    </div>
  );
}
