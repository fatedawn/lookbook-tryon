import React from "react";
import type { SavedLook } from "../lib/storage";
import { aggregateRetailImpact, getOccasionLabel } from "../lib/stylist";
import { CloseIcon, DownloadIcon, LeafIcon } from "./Icons";

interface ClosetCompareModalProps {
  open: boolean;
  looks: SavedLook[];
  onClose: () => void;
  onTogglePin: (id: string) => void;
  onDelete: (id: string) => void;
  onExportCard: (look: SavedLook) => void;
  onSelectLook: (look: SavedLook) => void;
}

export const ClosetCompareModal: React.FC<ClosetCompareModalProps> = ({
  open,
  looks,
  onClose,
  onTogglePin,
  onDelete,
  onExportCard,
  onSelectLook,
}) => {
  if (!open) return null;

  const pinned = looks.filter((l) => l.pinnedForCompare);
  const displayed = pinned.length >= 2 ? pinned : looks;
  const impact = aggregateRetailImpact(
    looks.map((l) => ({
      co2SavedKg: l.scorecard.co2SavedKg,
      returnReductionPct: l.scorecard.returnReductionPct,
      priceUsd: l.garmentPriceUsd,
    })),
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Fitting Room Closet and Side-by-Side Comparison"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C0A09]/60 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-[#FAFAF9] border border-[#D6D3D1] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#D6D3D1] atelier-glass px-6 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#A16207]">
              Personal Fitting Room Closet
            </p>
            <h2 className="font-editorial text-2xl font-semibold text-[#0C0A09]">
              Side-by-Side Decision Board ({looks.length} Saved Looks)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Fitting Room Closet"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D6D3D1] bg-white text-[#1C1917] hover:bg-[#F5F5F4]"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Cumulative Retail & Sustainability KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="atelier-card rounded-xl p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[#57534E]">
                Looks Evaluated
              </div>
              <div className="font-editorial text-2xl font-semibold text-[#0C0A09] mt-0.5">
                {impact.testedLooks}
              </div>
            </div>
            <div className="atelier-card rounded-xl p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[#57534E]">
                Avg Return Drop
              </div>
              <div className="font-editorial text-2xl font-semibold text-[#0C0A09] mt-0.5">
                -{impact.avgReturnReductionPct}%
              </div>
            </div>
            <div className="atelier-card rounded-xl p-3.5">
              <div className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-[#A16207]">
                <LeafIcon className="w-3.5 h-3.5" />
                <span>CO2e Avoided</span>
              </div>
              <div className="font-editorial text-2xl font-semibold text-[#0C0A09] mt-0.5">
                {impact.totalCo2SavedKg} kg
              </div>
            </div>
            <div className="atelier-card rounded-xl p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[#57534E]">
                Protected Cart Value
              </div>
              <div className="font-editorial text-2xl font-semibold text-[#0C0A09] mt-0.5">
                ${impact.protectedOrderValueUsd}
              </div>
            </div>
          </div>

          {displayed.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D6D3D1] bg-white p-12 text-center">
              <p className="font-editorial text-xl text-[#1C1917]">
                Your Fitting Room Closet is empty
              </p>
              <p className="text-xs text-[#57534E] mt-1">
                Run a virtual try-on session and click Save to Closet to compare outfits side by side.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayed.map((look) => (
                <article
                  key={look.id}
                  className="atelier-card rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-[4/5] bg-[#E7E5E4]">
                    <img
                      src={look.resultImageUrl}
                      alt={`${look.modelName} wearing ${look.garmentName}`}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute top-3 left-3 rounded-full bg-[#1C1917]/85 px-2.5 py-1 text-[11px] font-semibold text-white">
                      Score {look.scorecard.overallScore}
                    </span>
                    <img
                      src={look.garmentImageUrl}
                      alt={look.garmentName}
                      className="absolute bottom-3 right-3 h-14 w-12 rounded-lg object-cover border-2 border-white shadow-md"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-[#A16207]">
                        {look.garmentDesigner} · ${look.garmentPriceUsd}
                      </p>
                      <h3 className="font-editorial text-lg font-semibold text-[#0C0A09] leading-snug">
                        {look.garmentName}
                      </h3>
                      <p className="text-[11px] text-[#57534E] mt-0.5">
                        {getOccasionLabel(look.occasion)} · Fit {look.scorecard.fitConfidencePct}%
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E7E5E4]">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectLook(look);
                          onClose();
                        }}
                        className="flex-1 rounded-lg bg-[#1C1917] px-3 py-2 text-xs font-medium text-white hover:bg-[#44403C]"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportCard(look)}
                        aria-label={`Export lookbook card for ${look.garmentName}`}
                        className="inline-flex items-center justify-center rounded-lg border border-[#D6D3D1] bg-white px-2.5 py-2 text-xs text-[#1C1917] hover:bg-[#F5F5F4]"
                      >
                        <DownloadIcon className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onTogglePin(look.id)}
                        className={`rounded-lg border px-2.5 py-2 text-xs ${
                          look.pinnedForCompare
                            ? "border-[#A16207] bg-[#A16207]/10 text-[#A16207] font-semibold"
                            : "border-[#D6D3D1] bg-white text-[#57534E]"
                        }`}
                      >
                        {look.pinnedForCompare ? "Pinned" : "Pin"}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(look.id)}
                        className="rounded-lg border border-[#E7E5E4] px-2.5 py-2 text-xs text-[#DC2626] hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
