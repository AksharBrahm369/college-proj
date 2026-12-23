"use client";

import { AlertTriangle, Check, CircleSlash, Clock, Layers } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import type { Status } from "@/lib/planner";

const STATUS: Record<Status, { label: string; look: string; Icon: typeof Check }> = {
  out: { label: "Out of stock", look: "bg-chilli text-white", Icon: CircleSlash },
  urgent: { label: "Order now", look: "bg-chilli-soft text-chilli", Icon: AlertTriangle },
  low: { label: "Low", look: "bg-amber-soft text-amber-ink", Icon: Clock },
  ok: { label: "Healthy", look: "bg-leaf-soft text-pine", Icon: Check },
  excess: { label: "Too much", look: "bg-floor text-soft", Icon: Layers },
};
export const statusLabel = (s: Status) => STATUS[s].label;

export function StatusTag({ status }: { status: Status }) {
  const { label, look, Icon } = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-base font-semibold ${look}`}>
      <Icon size={15} aria-hidden /> {label}
    </span>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="w-[min(36rem,calc(100vw-2rem))] rounded-xl bg-white p-0 text-ink"
    >
      <div className="p-6">
        <h2 className="mb-4">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-base text-soft">{hint}</span>}
    </label>
  );
}
