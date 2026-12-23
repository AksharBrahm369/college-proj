import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/anek-latin/standard.css";
import "./globals.css";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = {
  title: "StockPilot: inventory and buying planner",
  description: "Track stock, forecast demand and spend a fixed purchase budget where it matters.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
