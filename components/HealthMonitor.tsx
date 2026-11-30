"use client";

import { motion } from "framer-motion";
import type { Meters } from "@/types";
import { Activity } from "lucide-react";

interface HealthMonitorProps {
  meters: Meters;
  evaluated?: boolean;
  title?: string;
}

const METER_CONFIG: Array<{
  key: keyof Meters;
  label: string;
  desc: string;
}> = [
  { key: "execution", label: "EXECUTION", desc: "Shipping speed & code output" },
  { key: "feasibility", label: "TECH FEASIBILITY", desc: "Architecture & reliability" },
  { key: "b2b", label: "B2B VIABILITY", desc: "Commercial & market strength" },
  { key: "pitch", label: "PITCH STRENGTH", desc: "Demo wow & narrative clarity" },
];

function meterColorClass(val: number): {
  bar: string;
  text: string;
  badge: string;
} {
  if (val < 40) {
    return {
      bar: "bg-accent-red",
      text: "text-accent-red",
      badge: "border-red-500/30 bg-red-500/10 text-red-400",
    };
  }
  if (val <= 70) {
    return {
      bar: "bg-accent-amber",
      text: "text-accent-amber",
      badge: "border-amber-500/30 bg-amber-500/10 text-amber-400",
    };
  }
  return {
    bar: "bg-accent-green",
    text: "text-accent-green",
    badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
  };
}

export function HealthMonitor({
  meters,
  evaluated = true,
  title = "PROJECT HEALTH MONITOR",
}: HealthMonitorProps) {
  return (
    <div className="card space-y-4">
      <div className="flex items-center justify-between border-b border-card-border pb-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-zinc-400" />
          <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
            {title}
          </h2>
        </div>
        <span className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] uppercase text-zinc-400">
          {evaluated ? "LIVE TELEMETRY" : "STANDBY"}
        </span>
      </div>

      <div className="space-y-3.5">
        {METER_CONFIG.map(({ key, label, desc }) => {
          const val = Math.round(meters[key]);
          const colors = meterColorClass(val);

          return (
            <div key={key} className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-200">
                    {label}
                  </span>
                  <p className="text-[11px] text-zinc-400">{desc}</p>
                </div>

                {!evaluated ? (
                  <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    NOT EVALUATED
                  </span>
                ) : (
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-xs font-bold ${colors.badge}`}
                  >
                    {val}/100
                  </span>
                )}
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-900">
                <motion.div
                  className={`h-full rounded-full ${
                    evaluated ? colors.bar : "bg-zinc-800"
                  }`}
                  initial={{ width: 0 }}
                  animate={{ width: evaluated ? `${val}%` : "0%" }}
                  transition={{ duration: 0.45, ease: "easeOut" }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
