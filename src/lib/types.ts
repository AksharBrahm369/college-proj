// d = YYYY-MM-DD. out = the shelf was empty that day, so sales do not show real demand.
export type DaySale = { d: string; q: number; out?: boolean };

export type Product = {
  id: string;
  name: string;
  sku: string;
  category: string;
  supplier: string;
  cost: number; // what we pay per unit
  price: number; // what we sell it for
  stock: number;
  leadDays: number; // supplier delivery time
  pack: number; // supplier only sells in packs of this size
  history: DaySale[]; // finished days, oldest first
  soldToday: number;
  guess?: number; // owner's estimate of sales per day, used until there is history
  mustHave: boolean; // always gets a minimum before the rest of the budget is spent
};

export type Movement = {
  id: string;
  at: number;
  type: "in" | "out";
  productId: string;
  qty: number;
  note: string;
};

export type OrderLine = { productId: string; qty: number; cost: number };

export type Order = {
  id: string;
  supplier: string;
  placedAt: number;
  dueAt: number;
  lines: OrderLine[];
  status: "on the way" | "received" | "cancelled";
  cycle: number; // which budget paid for it
};

export type Strategy = "profit" | "coverage";

export type Change = { productId: string; from: number; to: number };

export type Revision = {
  id: string;
  at: number;
  kind: string;
  title: string;
  before: Record<string, number>;
  changes: Change[];
};

export type AppState = {
  version: number;
  day: string; // the day soldToday belongs to
  budget: number;
  spent: number;
  cycle: number; // goes up each time a new budget starts
  strategy: Strategy;
  whatIf: Record<string, number>; // productId -> extra demand in percent
  products: Product[];
  movements: Movement[];
  orders: Order[];
  revisions: Revision[];
};
