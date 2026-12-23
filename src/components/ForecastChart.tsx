"use client";

import {
  Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { addDays, count, isoDay, parseDay, shortDate } from "@/lib/format";
import type { Analysis } from "@/lib/planner";

type Point = { day: string; sold?: number; expected?: number; range?: [number, number] };

export function ForecastChart({ analysis, today }: { analysis: Analysis; today: string }) {
  const { product, forecast } = analysis;
  const past: Point[] = product.history.slice(-35).map((h) => ({ day: h.d, sold: h.q }));
  const start = parseDay(today);
  const future: Point[] = forecast.daily.slice(0, 14).map((q, i) => ({
    day: isoDay(addDays(start, i + 1)),
    expected: Math.round(q * 10) / 10,
    range: [Math.max(0, q - 1.65 * forecast.sigma), q + 1.65 * forecast.sigma],
  }));
  const now: Point = { day: today, ...(product.soldToday ? { sold: product.soldToday } : {}) };
  const label = (iso: string) => shortDate(parseDay(iso));

  return (
    <div className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={[...past, now, ...future]} margin={{ top: 24, right: 12, bottom: 4, left: -12 }}>
          <CartesianGrid vertical={false} stroke="#dfe8e4" />
          <XAxis
            dataKey="day" tickFormatter={label} minTickGap={36} tickLine={false}
            axisLine={{ stroke: "#9db3ab" }} tick={{ fill: "#4d625b", fontSize: 14 }}
          />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#4d625b", fontSize: 14 }} />
          <Tooltip
            cursor={{ stroke: "#9db3ab" }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as Point | undefined;
              if (!active || !p) return null;
              return (
                <div className="rounded-lg border border-line bg-white px-3 py-2 text-base shadow-md">
                  <div className="font-semibold">{p.day === today ? "Today so far" : label(p.day)}</div>
                  {p.sold !== undefined && <div>{count(p.sold)} sold</div>}
                  {p.expected !== undefined && p.range && (
                    <div>
                      {count(p.expected)} expected, likely {count(p.range[0])} to {count(p.range[1])}
                    </div>
                  )}
                </div>
              );
            }}
          />
          <ReferenceLine
            x={today} stroke="#4d625b"
            label={{ value: "Today", position: "top", fill: "#11241f", fontSize: 14 }}
          />
          <Area dataKey="range" stroke="none" fill="#c2570c" fillOpacity={0.14} isAnimationActive={false} />
          <Line dataKey="sold" stroke="#1b7f5f" strokeWidth={2} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
          <Line
            dataKey="expected" stroke="#c2570c" strokeWidth={2} strokeDasharray="6 4"
            dot={false} activeDot={{ r: 5 }} isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
