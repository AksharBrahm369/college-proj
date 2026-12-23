/**
 * DEMAND FORECASTING
 *
 * 1. Learn the weekly rhythm (e.g. Sundays sell 30% more) and remove it.
 * 2. Try three simple methods on the last 14 days the shop already lived
 *    through, and keep whichever one was closest to the truth (backtesting).
 *    Days when the shelf was empty are left out: no stock is not no demand.
 * 3. Check the last 3 days and today for a sudden jump. If there is one,
 *    raise the forecast instead of waiting weeks for the average to catch up.
 */
import { addDays, isoDay, parseDay } from "./format";
import type { DaySale, Product } from "./types";

type Tested = "Steady average" | "Recent days count more" | "Follows the trend";

export type Method = Tested | "Your estimate";

export type Forecast = {
  daily: number[]; // expected units per day, starting tomorrow
  sigma: number; // typical daily error, in units
  method: Method;
  errors: { method: Method; error: number }[]; // average units wrong per day
  surge: { ratio: number; applied: number } | null;
  usual: number; // normal units per day before any surge
};

export const HORIZON = 45;
const TEST_DAYS = 14;
const TRUST_IN_SURGE = 0.6; // a jump may be a one-off, so only 60% is carried forward

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function weekdayFactors(history: DaySale[]) {
  const overall = mean(history.map((h) => h.q));
  const factors = Array(7).fill(1) as number[];
  if (history.length < 21 || overall === 0) return factors;
  for (let w = 0; w < 7; w++) {
    const days = history.filter((h) => parseDay(h.d).getDay() === w);
    if (days.length) factors[w] = Math.max(0.2, mean(days.map((h) => h.q)) / overall);
  }
  return factors;
}

/** Each method takes past values and returns the expected value k days ahead. */
const METHODS: Record<Tested, (xs: number[]) => (k: number) => number> = {
  "Steady average": (xs) => {
    const level = mean(xs.slice(-28));
    return () => level;
  },
  "Recent days count more": (xs) => {
    let level = mean(xs.slice(0, 7));
    for (const x of xs) level = 0.2 * x + 0.8 * level;
    return () => level;
  },
  "Follows the trend": (xs) => {
    // Best-fit straight line through the last 42 days, flattening out over time.
    const ys = xs.slice(-42);
    const n = ys.length;
    const mx = (n - 1) / 2;
    const my = mean(ys);
    let top = 0;
    let bottom = 0;
    ys.forEach((y, i) => {
      top += (i - mx) * (y - my);
      bottom += (i - mx) ** 2;
    });
    const slope = bottom ? top / bottom : 0;
    const last = my + slope * (n - 1 - mx);
    return (k) => {
      const damped = (0.95 * (1 - 0.95 ** k)) / 0.05;
      return Math.max(0, last + slope * damped);
    };
  },
};

function fit(history: DaySale[]) {
  const factors = weekdayFactors(history);
  const flat = history.map((h) => h.q / factors[parseDay(h.d).getDay()]);
  const names = Object.keys(METHODS) as Tested[];

  let errors: { method: Tested; error: number }[] = [];
  if (flat.length >= TEST_DAYS * 2) {
    const train = flat.slice(0, -TEST_DAYS);
    const test = history.slice(-TEST_DAYS);
    errors = names.map((method) => {
      const predict = METHODS[method](train);
      const misses = test.map((h, i) =>
        Math.abs(h.q - predict(i + 1) * factors[parseDay(h.d).getDay()]),
      );
      return { method, error: mean(misses) };
    });
  }
  const best = [...errors].sort((a, b) => a.error - b.error)[0]?.method ?? "Steady average";
  const predict = METHODS[best](flat);

  const recent = flat.slice(-28);
  const centre = mean(recent);
  const sigma = Math.sqrt(mean(recent.map((x) => (x - centre) ** 2)));

  return { factors, predict, method: best, errors, sigma };
}

export function forecast(product: Product, today: string, whatIfPct = 0): Forecast {
  const { soldToday, guess } = product;
  const start = parseDay(today);
  // Skip low days caused by an empty shelf. Busy days that emptied it still count.
  const inStock = mean(product.history.filter((h) => !h.out).map((h) => h.q));
  const history = product.history.filter((h) => !h.out || h.q > inStock);

  // New product: use the owner's estimate until there is a week of sales.
  if (history.length < 7 && guess) {
    const perDay = guess * (1 + whatIfPct / 100);
    return {
      daily: Array(HORIZON).fill(perDay), sigma: Math.sqrt(perDay), method: "Your estimate",
      errors: [], surge: null, usual: guess,
    };
  }

  // What would we have expected for the last 3 days and today, had nothing changed?
  const past = history.length >= 24 ? history.slice(0, -3) : history;
  const base = fit(past);
  const expectedOn = (iso: string, k: number) =>
    base.predict(k) * base.factors[parseDay(iso).getDay()];

  const isJump = (actual: number, expected: number, days: number) =>
    expected > 0 &&
    actual / expected >= 1.4 &&
    actual - expected >= 2.5 * Math.max(base.sigma, 1) * Math.sqrt(days);

  let ratio = 0;
  if (history.length >= 24) {
    const last3 = history.slice(-3);
    const actual = last3.reduce((s, h) => s + h.q, 0);
    const expected = last3.reduce((s, h, i) => s + expectedOn(h.d, i + 1), 0);
    if (isJump(actual, expected, 3)) ratio = actual / expected;
  }
  const expectedToday = expectedOn(today, 4);
  if (isJump(soldToday, expectedToday, 1)) ratio = Math.max(ratio, soldToday / expectedToday);

  const surged = ratio > 0;
  const model = surged ? base : fit(history);
  const applied = surged ? Math.min(3, 1 + TRUST_IN_SURGE * (ratio - 1)) : 1;
  const boost = applied * (1 + whatIfPct / 100);
  const offset = surged ? 4 : 1; // the baseline stopped 3 days ago

  const daily = Array.from({ length: HORIZON }, (_, i) => {
    const weekday = parseDay(isoDay(addDays(start, i + 1))).getDay();
    return Math.max(0, model.predict(i + offset) * model.factors[weekday] * boost);
  });

  return {
    daily,
    sigma: model.sigma * boost,
    method: model.method,
    errors: model.errors,
    surge: surged ? { ratio, applied } : null,
    usual: model.predict(offset),
  };
}
