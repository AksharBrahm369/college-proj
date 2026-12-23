"use client";

import { useState } from "react";
import { count } from "@/lib/format";
import { useStore } from "@/lib/store";
import { Dialog, Field } from "./ui";

export type MovementRequest = { type: "in" | "out"; productId?: string };

export function MovementDialog({ request, onClose }: { request: MovementRequest; onClose: () => void }) {
  const { state, recordSale, receiveStock } = useStore();
  const [productId, setProductId] = useState(request.productId ?? state.products[0]?.id ?? "");
  const [qty, setQty] = useState("");
  const product = state.products.find((p) => p.id === productId);
  const n = Number(qty);
  const selling = request.type === "out";
  const tooMany = selling && product !== undefined && n > product.stock;
  const valid = product !== undefined && Number.isInteger(n) && n > 0 && !tooMany;

  return (
    <Dialog title={selling ? "Record a sale" : "Receive stock"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          if (selling) recordSale(productId, n);
          else receiveStock(productId, n);
          onClose();
        }}
      >
        <Field label="Product">
          <select className="field" value={productId} onChange={(e) => setProductId(e.target.value)}>
            {state.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({count(p.stock)} in stock)
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Quantity"
          hint={
            tooMany
              ? `Only ${count(product.stock)} in stock. Receive stock first or enter a smaller number.`
              : undefined
          }
        >
          <input
            className="field" type="number" min={1} step={1} autoFocus required
            value={qty} onChange={(e) => setQty(e.target.value)}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-main" disabled={!valid}>
            {selling ? "Record sale" : "Add to stock"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
