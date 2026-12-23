"use client";

import { useState } from "react";
import { uid } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Product } from "@/lib/types";
import { Dialog, Field } from "./ui";

const blank = {
  name: "", sku: "", category: "", supplier: "", cost: "", price: "", stock: "0", leadDays: "3", pack: "1", guess: "",
};

export function ProductDialog({ product, onClose }: { product?: Product; onClose: () => void }) {
  const { state, saveProduct, removeProduct } = useStore();
  const [f, setF] = useState(
    product
      ? {
          name: product.name, sku: product.sku, category: product.category, supplier: product.supplier,
          cost: String(product.cost), price: String(product.price), stock: String(product.stock),
          leadDays: String(product.leadDays), pack: String(product.pack), guess: product.guess ? String(product.guess) : "",
        }
      : blank,
  );
  const [mustHave, setMustHave] = useState(product?.mustHave ?? false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const set = (key: keyof typeof blank) => (e: { target: { value: string } }) =>
    setF({ ...f, [key]: e.target.value });

  const submit = () => {
    const sku = f.sku.trim().toUpperCase();
    if (state.products.some((p) => p.sku.toUpperCase() === sku && p.id !== product?.id))
      return setError(`Code ${sku} is already used by another product. Enter a different code.`);
    if (Number(f.price) <= Number(f.cost))
      return setError("Selling price must be higher than the cost price.");
    saveProduct({
      id: product?.id ?? uid(),
      name: f.name.trim(), sku, category: f.category.trim(), supplier: f.supplier.trim(),
      cost: Number(f.cost), price: Number(f.price), stock: Number(f.stock),
      leadDays: Number(f.leadDays), pack: Number(f.pack), mustHave,
      guess: Number(f.guess) || undefined,
      history: product?.history ?? [], soldToday: product?.soldToday ?? 0,
    });
    onClose();
  };

  const number = (key: keyof typeof blank, min: number, step: number | "any" = 1) => (
    <input className="field" type="number" min={min} step={step} required value={f[key]} onChange={set(key)} />
  );

  return (
    <Dialog title={product ? "Edit product" : "Add a product"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name"><input className="field" required value={f.name} onChange={set("name")} /></Field>
          <Field label="Product code"><input className="field" required value={f.sku} onChange={set("sku")} /></Field>
          <Field label="Category">
            <input className="field" required list="categories" value={f.category} onChange={set("category")} />
          </Field>
          <Field label="Supplier">
            <input className="field" required list="suppliers" value={f.supplier} onChange={set("supplier")} />
          </Field>
          <Field label="Cost price (₹)">{number("cost", 0.01, "any")}</Field>
          <Field label="Selling price (₹)">{number("price", 0.01, "any")}</Field>
          <Field label="In stock">{number("stock", 0)}</Field>
          <Field label="Delivery time (days)">{number("leadDays", 1)}</Field>
          <Field label="Pack size" hint="The supplier sells in multiples of this.">{number("pack", 1)}</Field>
          {(product?.history.length ?? 0) < 7 && (
            <Field label="Expected sales per day" hint="Your estimate, used until there is a week of sales.">
              {number("guess", 0.1, "any")}
            </Field>
          )}
        </div>
        <datalist id="categories">
          {[...new Set(state.products.map((p) => p.category))].map((c) => <option key={c} value={c} />)}
        </datalist>
        <datalist id="suppliers">
          {[...new Set(state.products.map((p) => p.supplier))].map((c) => <option key={c} value={c} />)}
        </datalist>
        <label className="flex items-start gap-3">
          <input
            type="checkbox" className="mt-1 size-5 accent-leaf"
            checked={mustHave} onChange={(e) => setMustHave(e.target.checked)}
          />
          <span>
            <span className="font-medium">Must-have item</span>
            <span className="block text-base text-soft">Gets a minimum quantity before the rest of the budget is spent.</span>
          </span>
        </label>
        {error && <p role="alert" className="font-medium text-chilli">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {product && (
            <button
              type="button" className="btn mr-auto text-chilli"
              onClick={() => {
                if (!confirming) return setConfirming(true);
                removeProduct(product.id);
                onClose();
              }}
            >
              {confirming ? "Yes, remove it" : "Remove product"}
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-main">Save product</button>
        </div>
      </form>
    </Dialog>
  );
}
