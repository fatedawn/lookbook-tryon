import React from "react";
import { ActivityIcon } from "./Icons";

export interface TraceEvent {
  id: string;
  time: string;
  endpoint: string;
  status: string;
  detail: string;
}

interface PipelineTraceProps {
  events: TraceEvent[];
}

export const PipelineTrace: React.FC<PipelineTraceProps> = ({ events }) => {
  if (events.length === 0) return null;

  return (
    <section className="atelier-card rounded-2xl p-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1C1917]">
          <ActivityIcon className="w-4 h-4 text-[#A16207]" />
          <span>Clothsy AI Server-Proxy Pipeline Telemetry</span>
        </div>
        <span className="text-[11px] text-[#57534E]">
          Bearer key isolated on server
        </span>
      </div>
      <div className="max-h-40 overflow-y-auto space-y-1.5 font-mono text-[11px]">
        {events.map((ev) => (
          <div
            key={ev.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FAFAF9] border border-[#E7E5E4] px-3 py-1.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[#78716C] shrink-0">{ev.time}</span>
              <span className="font-semibold text-[#1C1917] truncate">
                {ev.endpoint}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[#57534E]">{ev.detail}</span>
              <span className="rounded bg-[#1C1917] px-1.5 py-0.5 text-[10px] uppercase text-white">
                {ev.status}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
