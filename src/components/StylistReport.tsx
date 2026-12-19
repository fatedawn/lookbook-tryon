import React from "react";
import type { OccasionId, StylistScorecard } from "../lib/stylist";
import { getOccasionLabel } from "../lib/stylist";
import { LeafIcon, SparkleIcon } from "./Icons";

interface StylistReportProps {
  scorecard: StylistScorecard;
  occasion: OccasionId;
  garmentName: string;
}

export const StylistReport: React.FC<StylistReportProps> = ({
  scorecard,
  occasion,
  garmentName,
}) => {
  const metrics = [
    { label: "Color Harmony", value: scorecard.harmonyScore },
    { label: "Occasion Fit", value: scorecard.occasionScore },
    { label: "Capsule Versatility", value: scorecard.versatilityScore },
  ];

  return (
    <section className="atelier-card rounded-2xl p-5 space-y-5">
      <div className="flex items-start justify-between gap-4 border-b border-[#E7E5E4] pb-4">
        <div>
          <div className="flex items-center gap-2 text-[#A16207] text-[11px] font-semibold uppercase tracking-[0.16em]">
            <SparkleIcon className="w-3.5 h-3.5" />
            <span>AI Stylist Editorial Scorecard</span>
          </div>
          <h3 className="font-editorial text-2xl font-semibold text-[#0C0A09] mt-1">
            {scorecard.headline}
          </h3>
          <p className="text-xs text-[#57534E] mt-0.5">
            Evaluated for {getOccasionLabel(occasion)} · {garmentName}
          </p>
        </div>
        <div className="shrink-0 rounded-xl bg-[#1C1917] px-4 py-2.5 text-center text-white">
          <div className="font-editorial text-3xl font-semibold leading-none">
            {scorecard.overallScore}
          </div>
          <div className="text-[10px] uppercase tracking-widest text-white/75 mt-1">
            Atelier Score
          </div>
        </div>
      </div>

      {/* Sub-score Bars */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {metrics.map((m) => (
          <div key={m.label} className="rounded-xl bg-[#FAFAF9] border border-[#E7E5E4] p-3">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-[#57534E] font-medium">{m.label}</span>
              <span className="font-semibold text-[#0C0A09]">{m.value}/100</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#E7E5E4] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1C1917]"
                style={{ width: `${m.value}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <p className="text-sm leading-relaxed text-[#44403C]">
        {scorecard.critique}
      </p>

      {/* Recommended Capsule Pairings */}
      <div>
        <h4 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#57534E] mb-2">
          Recommended Stylist Pairings
        </h4>
        <ul className="space-y-1.5 text-xs text-[#1C1917]">
          {scorecard.pairings.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#A16207] shrink-0" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Sustainability & Retail Conversion Telemetry */}
      <div className="rounded-xl border border-[#D6D3D1] bg-[#FAFAF9] p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-[#A16207] text-xs font-semibold uppercase tracking-wider">
            <LeafIcon className="w-4 h-4" />
            <span>Retail Sustainability &amp; Return-Reduction Impact</span>
          </div>
          <span className="text-xs font-semibold text-[#1C1917]">
            Fit Confidence {scorecard.fitConfidencePct}%
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 my-2.5">
          <div className="rounded-lg bg-white border border-[#E7E5E4] p-2.5">
            <div className="font-editorial text-2xl font-semibold text-[#1C1917]">
              -{scorecard.returnReductionPct}%
            </div>
            <div className="text-[11px] text-[#57534E]">
              Projected size/fit return rate
            </div>
          </div>
          <div className="rounded-lg bg-white border border-[#E7E5E4] p-2.5">
            <div className="font-editorial text-2xl font-semibold text-[#1C1917]">
              {scorecard.co2SavedKg} kg
            </div>
            <div className="text-[11px] text-[#57534E]">
              Est. CO2e logistics waste avoided
            </div>
          </div>
        </div>
        <p className="text-xs text-[#57534E] leading-relaxed">
          {scorecard.careAndSustainability}
        </p>
      </div>
    </section>
  );
};
