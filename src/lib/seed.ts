import { addDays, isoDay } from "./format";
import type { AppState, Movement, Product } from "./types";

// Same random numbers every time, so the demo is repeatable.
function randomiser(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Row = [
  name: string, sku: string, category: string, supplier: string,
  cost: number, price: number, stock: number, leadDays: number, pack: number,
  perDay: number, trend: number, weekend: number, surge?: number,
];

const GRAINS = "Vashi Grain Traders";
const DAILY = "Sahyadri Distributors";
const HOME = "CleanHome Wholesale";

// Customers walk out if these are missing, whatever their margin
const MUST_HAVES = ["DA-201", "GR-102", "GR-103"];

// trend = total growth across the 90 days, weekend = extra weekend sales, surge = jump in last 3 days
const ROWS: Row[] = [
  ["Basmati rice 1 kg", "GR-101", "Staples", GRAINS, 92, 118, 70, 4, 10, 9, 0.1, 0.3],
  ["Toor dal 1 kg", "GR-102", "Staples", GRAINS, 128, 156, 21, 4, 10, 7, 0.05, 0.2],
  ["Wheat flour 5 kg", "GR-103", "Staples", GRAINS, 205, 245, 12, 4, 5, 4, 0, 0.35],
  ["Sugar 1 kg", "GR-104", "Staples", GRAINS, 41, 48, 96, 4, 20, 10, 0, 0.15],
  ["Sunflower oil 1 L", "GR-105", "Staples", GRAINS, 126, 164, 38, 3, 12, 8, 0, 0.2, 2.1],
  ["Milk 500 ml", "DA-201", "Dairy", DAILY, 27, 32, 64, 1, 24, 42, 0.05, 0.1],
  ["Paneer 200 g", "DA-202", "Dairy", DAILY, 72, 95, 9, 2, 6, 5, 0.25, 0.7],
  ["Butter 100 g", "DA-203", "Dairy", DAILY, 50, 60, 44, 2, 10, 5, 0, 0.25],
  ["Instant noodles", "SN-301", "Snacks", DAILY, 11, 15, 90, 3, 48, 26, 0.3, 0.3],
  ["Glucose biscuits", "SN-302", "Snacks", DAILY, 8, 10, 410, 3, 48, 24, 0, 0.1],
  ["Potato chips 90 g", "SN-303", "Snacks", DAILY, 32, 42, 26, 3, 20, 13, 0.1, 0.6],
  ["Cola 750 ml", "BV-401", "Drinks", DAILY, 32, 40, 190, 3, 12, 6, -0.6, 0.5],
  ["Tea powder 250 g", "BV-402", "Drinks", GRAINS, 98, 130, 13, 5, 6, 5, 0.4, 0.1],
  ["Bath soap 100 g", "HM-501", "Home care", HOME, 29, 38, 88, 5, 12, 9, 0, 0.1],
  ["Washing powder 1 kg", "HM-502", "Home care", HOME, 96, 124, 11, 5, 6, 4, 0.1, 0.4],
  ["Toothpaste 150 g", "HM-503", "Home care", HOME, 74, 99, 24, 5, 6, 3.5, 0, 0.05],
];

export function seedState(now = new Date()): AppState {
  const rand = randomiser(2026);
  const DAYS = 90;

  const products = ROWS.map((r, index): Product => {
    const [name, sku, category, supplier, cost, price, stock, leadDays, pack, perDay, trend, weekend, surge] = r;
    const history = Array.from({ length: DAYS }, (_, i) => {
      const date = addDays(now, i - DAYS);
      const isWeekend = date.getDay() === 0 || date.getDay() === 6;
      const growth = 1 + trend * (i / DAYS - 0.5);
      const noise = 1 + (rand() + rand() + rand() - 1.5) * 0.45;
      const jump = surge && i >= DAYS - 3 ? surge : 1;
      const q = Math.round(perDay * growth * (isWeekend ? 1 + weekend : 1) * noise * jump);
      return { d: isoDay(date), q: Math.max(0, q) };
    });
    return {
      id: `p${index + 1}`, name, sku, category, supplier, cost, price, stock, leadDays, pack,
      history, soldToday: 0, mustHave: MUST_HAVES.includes(sku),
    };
  });

  // Weekly deliveries over the last two weeks, so the Movement page has something to show.
  const movements: Movement[] = products
    .flatMap((p, i) =>
      [3 + (i % 5), 10 + (i % 5)].map((ago): Movement => {
        const day = addDays(now, -ago);
        day.setHours(9 + (i % 4), (i * 13) % 60, 0, 0);
        const week = p.history.slice(DAYS - ago - 7, DAYS - ago).reduce((s, h) => s + h.q, 0);
        return {
          id: `d${i}-${ago}`, at: day.getTime(), type: "in", productId: p.id,
          qty: Math.ceil(week / p.pack) * p.pack, note: `Delivery from ${p.supplier}`,
        };
      }),
    )
    .sort((a, b) => b.at - a.at);

  return {
    version: 2,
    day: isoDay(now),
    budget: 40000,
    spent: 0,
    cycle: 1,
    strategy: "profit",
    whatIf: {},
    products,
    movements,
    orders: [],
    revisions: [],
  };
}
