const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const num = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export const money = (n: number) => inr.format(Math.round(n));
export const count = (n: number) => num.format(Math.round(n));
export const plural = (n: number, one: string, many = one + "s") =>
  `${count(n)} ${n === 1 ? one : many}`;

export const isoDay = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export const parseDay = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (date: Date, n: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + n);
  return next;
};

export const shortDate = (d: Date | number) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export const clock = (t: number) =>
  new Date(t).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

export const uid = () => Math.random().toString(36).slice(2, 10);
