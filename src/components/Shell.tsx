"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { StoreProvider, useStore } from "@/lib/store";
import { plural } from "@/lib/format";

const LINKS = [
  ["/", "Today"],
  ["/plan", "Buying plan"],
  ["/stock", "Stock"],
  ["/movement", "In and out"],
  ["/forecast", "Forecast"],
  ["/orders", "Orders"],
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <>
      <header className="on-dark no-print bg-pine text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-1 px-4 py-3 sm:px-6">
          <Link href="/" className="text-xl font-bold" style={{ fontStretch: "115%" }}>
            StockPilot
          </Link>
          <nav aria-label="Main" className="-mx-2 flex max-w-full overflow-x-auto">
            {LINKS.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                aria-current={path === href ? "page" : undefined}
                className={`whitespace-nowrap rounded-md px-3 py-2 font-medium ${
                  path === href ? "bg-pine-2 text-turmeric" : "text-white/85 hover:text-white"
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <StoreProvider
        fallback={<p className="mx-auto max-w-6xl px-4 py-16 text-soft sm:px-6">Opening your shop…</p>}
      >
        <Offline />
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
        <Toast />
      </StoreProvider>
    </>
  );
}

function Offline() {
  const { offline } = useStore();
  if (!offline) return null;
  return (
    <p role="alert" className="bg-chilli px-4 py-2 text-center text-white">
      Not saved yet: the StockPilot server is not answering. Keep this page open and restart it. Saving will resume by itself.
    </p>
  );
}

function Toast() {
  const { toast } = useStore();
  return (
    <div role="status" aria-live="polite" className="no-print fixed inset-x-4 bottom-4 z-20 flex justify-center">
      {toast && (
        <p className="on-dark rounded-lg bg-pine px-5 py-3 text-white shadow-lg">
          {toast.text}
          {toast.revised > 0 && (
            <>
              {" "}
              Buying plan revised for {plural(toast.revised, "product")}.{" "}
              <Link href="/plan#revisions" className="font-semibold text-turmeric underline">
                See what changed
              </Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}
