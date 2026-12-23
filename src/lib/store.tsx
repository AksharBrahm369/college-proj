"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from "react";
import { addDays, count, isoDay, money, uid } from "./format";
import { analyse, buildPlan, diffPlans, planQuantities, type Analysis, type Plan } from "./planner";
import { seedState } from "./seed";
import type { AppState, Order, OrderLine, Product, Strategy } from "./types";

type Toast = { id: string; text: string; revised: number };

type Store = {
  state: AppState;
  analyses: Analysis[];
  plan: Plan;
  toast: Toast | null;
  offline: boolean;
  setBudget: (n: number) => void;
  setStrategy: (s: Strategy) => void;
  setWhatIf: (productId: string, pct: number) => void;
  clearWhatIf: () => void;
  recordSale: (productId: string, qty: number) => void;
  receiveStock: (productId: string, qty: number, note?: string) => void;
  saveProduct: (p: Product) => void;
  removeProduct: (id: string) => void;
  importSales: (rows: { date: string; sku: string; qty: number }[]) => number;
  placeOrders: () => void;
  receiveOrder: (id: string) => void;
  cancelOrder: (id: string) => void;
  startNewBudget: () => void;
  reset: () => void;
};

const Ctx = createContext<Store | null>(null);

export function useStore() {
  const store = useContext(Ctx);
  if (!store) throw new Error("useStore must be used inside StoreProvider");
  return store;
}

/** A new calendar day has started: move yesterday's sales into the history. */
function rollOver(state: AppState): AppState {
  const today = isoDay(new Date());
  if (state.day >= today) return state;
  const shopWasOpen = state.products.some((p) => p.soldToday > 0);
  return {
    ...state,
    day: today,
    products: state.products.map((p) => ({
      ...p,
      history: shopWasOpen
        ? [
            ...p.history,
            p.stock <= 0 ? { d: state.day, q: p.soldToday, out: true } : { d: state.day, q: p.soldToday },
          ].slice(-365)
        : p.history,
      soldToday: 0,
    })),
  };
}

type Step = (s: AppState) => AppState;
type Saved = { rev: number; state: AppState | null; readonly?: boolean };

const API = "/api/shop";
const LOCAL_KEY = "stockpilot-shop-v2";

function readLocal(): AppState | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppState;
    return parsed?.version === 2 ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocal(s: AppState) {
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(s));
  } catch {
    // ignore storage quota or private-mode errors
  }
}

export function StoreProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [offline, setOffline] = useState(false);
  const latest = useRef<AppState | null>(null);
  const rev = useRef(0);
  const unsaved = useRef<Step[]>([]);
  const saving = useRef(false);
  const readonly = useRef(false);

  const show = useCallback((s: AppState) => {
    latest.current = s;
    writeLocal(s);
    setState(s);
  }, []);

  /** Send unsaved work to the server. If another window saved first, redo our steps on top of its version. */
  const save = useCallback(async () => {
    if (saving.current) return;
    if (readonly.current) {
      if (latest.current) writeLocal(latest.current);
      unsaved.current.length = 0;
      setOffline(false);
      return;
    }
    saving.current = true;
    try {
      while (unsaved.current.length && latest.current) {
        const steps = unsaved.current.length;
        const res = await fetch(API, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rev: rev.current, state: latest.current }),
        });
        if (res.status === 409) {
          const theirs = (await res.json()) as Saved;
          rev.current = theirs.rev;
          show(unsaved.current.reduce((s, step) => step(s), theirs.state ?? seedState()));
          continue;
        }
        if (!res.ok) throw new Error(`Save failed: ${res.status}`);
        const saved = (await res.json()) as Saved;
        rev.current = saved.rev;
        unsaved.current.splice(0, steps);
        if (saved.readonly) {
          readonly.current = true;
          unsaved.current.length = 0;
          break;
        }
      }
      setOffline(false);
    } catch {
      setOffline(true); // kept in memory, and tried again by the timer below
    } finally {
      saving.current = false;
    }
  }, [show]);

  const apply = useCallback(
    (step: Step) => {
      if (!latest.current) return;
      const next = step(latest.current);
      if (next === latest.current) return;
      show(next);
      unsaved.current.push(step);
      void save();
    },
    [save, show],
  );

  useEffect(() => {
    let stopped = false;
    const sync = async () => {
      if (stopped || saving.current || readonly.current) return;
      if (unsaved.current.length) return save();
      try {
        const res = await fetch(latest.current ? `${API}?rev=${rev.current}` : API, { cache: "no-store" });
        if (!res.ok) throw new Error(`Load failed: ${res.status}`);
        setOffline(false);
        // Ignore the answer if something was changed here while we were asking.
        if (stopped || unsaved.current.length || saving.current) return;
        if (res.status !== 204) {
          const saved = (await res.json()) as Saved;
          if (unsaved.current.length || saving.current) return;
          rev.current = saved.rev;
          if (saved.state?.version === 2) show(saved.state);
          else {
            latest.current = readLocal() ?? seedState();
            apply((s) => ({ ...s }));
          }
        }
        apply(rollOver);
      } catch {
        setOffline(true);
      }
    };
    void sync();
    const timer = setInterval(() => {
      if (!document.hidden || unsaved.current.length) void sync();
    }, 3000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [apply, save, show]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  /**
   * Every change goes through here. We compare the buying plan before and after,
   * and log what was revised and why. `kind` groups rapid repeats, such as
   * dragging the budget, into a single entry.
   */
  const change = useCallback(
    (fn: Step, log?: { kind: string; title: string }, message?: string) => {
      const at = Date.now();
      let revised = 0;
      apply((prev) => {
        const next = fn(prev);
        if (!log || next === prev) return next;
        const last = prev.revisions[0];
        const merge = last && last.kind === log.kind && at - last.at < 4000;
        const before = merge ? last.before : planQuantities(prev);
        const changes = diffPlans(before, planQuantities(next));
        revised = changes.length;
        const rest = merge ? prev.revisions.slice(1) : prev.revisions;
        return {
          ...next,
          revisions: changes.length
            ? [{ id: uid(), at, kind: log.kind, title: log.title, before, changes }, ...rest].slice(0, 30)
            : rest,
        };
      });
      if (message) setToast({ id: uid(), text: message, revised });
    },
    [apply],
  );

  const analyses = useMemo(() => (state ? analyse(state) : []), [state]);
  const plan = useMemo(
    () => (state ? buildPlan(analyses, state.budget - state.spent, state.strategy) : null),
    [state, analyses],
  );

  const actions = useMemo(() => {
    const nameOf = (id: string) => latest.current?.products.find((p) => p.id === id)?.name ?? "Item";
    const patch = (s: AppState, id: string, fn: (p: Product) => Product): AppState => ({
      ...s,
      products: s.products.map((p) => (p.id === id ? fn(p) : p)),
    });

    return {
      setBudget: (n: number) => {
        const budget = Math.max(latest.current?.spent ?? 0, Math.round(n) || 0);
        change((s) => ({ ...s, budget }), { kind: "budget", title: `Budget changed to ${money(budget)}` });
      },
      setStrategy: (strategy: Strategy) =>
        change((s) => ({ ...s, strategy }), {
          kind: "strategy",
          title: strategy === "profit" ? "Goal changed to most profit" : "Goal changed to fewest empty shelves",
        }),
      setWhatIf: (id: string, pct: number) =>
        change(
          (s) => {
            const whatIf = { ...s.whatIf };
            if (pct) whatIf[id] = pct;
            else delete whatIf[id];
            return { ...s, whatIf };
          },
          {
            kind: `whatif-${id}`,
            title: pct ? `What if ${nameOf(id)} sells ${pct}% more` : `What-if removed for ${nameOf(id)}`,
          },
        ),
      clearWhatIf: () =>
        change((s) => ({ ...s, whatIf: {} }), { kind: "whatif-clear", title: "What-ifs cleared" }),
      recordSale: (id: string, qty: number) =>
        change(
          (s) => ({
            ...patch(s, id, (p) => ({ ...p, stock: Math.max(0, p.stock - qty), soldToday: p.soldToday + qty })),
            movements: [
              { id: uid(), at: Date.now(), type: "out" as const, productId: id, qty, note: "Sold" },
              ...s.movements,
            ].slice(0, 1000),
          }),
          { kind: `sale-${id}`, title: `${count(qty)} ${nameOf(id)} sold` },
          `Recorded ${count(qty)} sold: ${nameOf(id)}.`,
        ),
      receiveStock: (id: string, qty: number, note = "Stock received") =>
        change(
          (s) => ({
            ...patch(s, id, (p) => ({ ...p, stock: p.stock + qty })),
            movements: [
              { id: uid(), at: Date.now(), type: "in" as const, productId: id, qty, note },
              ...s.movements,
            ].slice(0, 1000),
          }),
          { kind: `in-${id}`, title: `${count(qty)} ${nameOf(id)} received` },
          `Added ${count(qty)} to stock: ${nameOf(id)}.`,
        ),
      saveProduct: (product: Product) =>
        change(
          (s) => ({
            ...s,
            products: s.products.some((p) => p.id === product.id)
              ? s.products.map((p) => (p.id === product.id ? product : p))
              : [product, ...s.products],
            movements: (() => {
              const old = s.products.find((p) => p.id === product.id)?.stock ?? 0;
              const diff = product.stock - old;
              if (!diff) return s.movements;
              const known = s.products.some((p) => p.id === product.id);
              return [
                {
                  id: uid(), at: Date.now(), type: diff > 0 ? ("in" as const) : ("out" as const),
                  productId: product.id, qty: Math.abs(diff), note: known ? "Stock count corrected" : "Opening stock",
                },
                ...s.movements,
              ].slice(0, 1000);
            })(),
          }),
          { kind: "product", title: `${product.name} details updated` },
          `Saved ${product.name}.`,
        ),
      removeProduct: (id: string) => {
        const name = nameOf(id);
        change(
          (s) => ({
            ...s,
            products: s.products.filter((p) => p.id !== id),
            movements: s.movements.filter((m) => m.productId !== id),
            whatIf: Object.fromEntries(Object.entries(s.whatIf).filter(([k]) => k !== id)),
          }),
          { kind: "product", title: `${name} removed` },
          `Removed ${name}.`,
        );
      },
      importSales: (rows: { date: string; sku: string; qty: number }[]) => {
        const bySku = new Map<string, Map<string, number>>();
        for (const r of rows) {
          const days = bySku.get(r.sku.toUpperCase()) ?? new Map<string, number>();
          days.set(r.date, (days.get(r.date) ?? 0) + r.qty);
          bySku.set(r.sku.toUpperCase(), days);
        }
        const matched = latest.current?.products.filter((p) => bySku.has(p.sku.toUpperCase())).length ?? 0;
        if (matched)
          change(
            (s) => ({
              ...s,
              products: s.products.map((p) => {
                const days = bySku.get(p.sku.toUpperCase());
                if (!days) return p;
                const history = [...days]
                  .filter(([d]) => d < s.day)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([d, q]) => ({ d, q }));
                return { ...p, history };
              }),
            }),
            { kind: "import", title: "Sales history imported" },
            `Imported sales history for ${matched} ${matched === 1 ? "product" : "products"}.`,
          );
        return matched;
      },
      placeOrders: () => {
        const now = Date.now();
        let placed = { orders: 0, spend: 0 };
        change((s) => {
          const { lines, spend } = buildPlan(analyse(s), s.budget - s.spent, s.strategy);
          const bySupplier = new Map<string, { lines: OrderLine[]; lead: number }>();
          for (const l of lines) {
            if (!l.qty) continue;
            const p = l.analysis.product;
            const group = bySupplier.get(p.supplier) ?? { lines: [], lead: 0 };
            group.lines.push({ productId: p.id, qty: l.qty, cost: l.cost });
            group.lead = Math.max(group.lead, p.leadDays);
            bySupplier.set(p.supplier, group);
          }
          const orders: Order[] = [...bySupplier].map(([supplier, g]) => ({
            id: uid(), supplier, placedAt: now, dueAt: addDays(new Date(now), g.lead).getTime(),
            lines: g.lines, status: "on the way", cycle: s.cycle,
          }));
          placed = { orders: orders.length, spend };
          return { ...s, orders: [...orders, ...s.orders], spent: s.spent + spend };
        });
        setToast({
          id: uid(), revised: 0,
          text: `Created ${placed.orders} purchase ${placed.orders === 1 ? "order" : "orders"} for ${money(placed.spend)}.`,
        });
      },
      cancelOrder: (id: string) =>
        change(
          (s) => {
            const order = s.orders.find((o) => o.id === id);
            if (order?.status !== "on the way") return s;
            const refund = order.cycle === s.cycle ? order.lines.reduce((t, l) => t + l.cost, 0) : 0;
            return {
              ...s,
              spent: Math.max(0, s.spent - refund),
              orders: s.orders.map((o) => (o.id === id ? { ...o, status: "cancelled" as const } : o)),
            };
          },
          { kind: `cancel-${id}`, title: "Order cancelled" },
          "Order cancelled. Its cost is back in the budget.",
        ),
      receiveOrder: (id: string) =>
        change(
          (s) => {
            const order = s.orders.find((o) => o.id === id);
            if (order?.status !== "on the way") return s;
            const qty = new Map(order.lines.map((l) => [l.productId, l.qty]));
            const now = Date.now();
            return {
              ...s,
              orders: s.orders.map((o) => (o.id === id ? { ...o, status: "received" as const } : o)),
              products: s.products.map((p) => ({ ...p, stock: p.stock + (qty.get(p.id) ?? 0) })),
              movements: [
                ...order.lines.map((l) => ({
                  id: uid(), at: now, type: "in" as const, productId: l.productId, qty: l.qty,
                  note: `Delivery from ${order.supplier}`,
                })),
                ...s.movements,
              ].slice(0, 1000),
            };
          },
          undefined,
          "Delivery added to stock.",
        ),
      startNewBudget: () =>
        change(
          (s) => ({ ...s, spent: 0, cycle: s.cycle + 1 }),
          { kind: "budget-new", title: "New budget started" },
          "New budget started.",
        ),
      reset: () => change(() => seedState(), undefined, "Sample shop restored."),
    };
  }, [change]);

  if (!state || !plan)
    return offline ? (
      <p className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        The StockPilot server is not answering. Check that its black window is still open. Trying again…
      </p>
    ) : (
      <>{fallback}</>
    );
  return <Ctx.Provider value={{ state, analyses, plan, toast, offline, ...actions }}>{children}</Ctx.Provider>;
}
