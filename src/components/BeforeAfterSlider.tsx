import React, { useRef, useState } from "react";
import type { TryOnExecutionMode } from "../lib/clothsy";

interface BeforeAfterSliderProps {
  beforeUrl: string;
  afterUrl: string;
  garmentName: string;
  garmentImageUrl: string;
  garmentColorHex: string;
  mode: TryOnExecutionMode;
  isRendering?: boolean;
  stageLabel?: string;
}

export const BeforeAfterSlider: React.FC<BeforeAfterSliderProps> = ({
  beforeUrl,
  afterUrl,
  garmentName,
  garmentImageUrl,
  garmentColorHex,
  mode,
  isRendering = false,
  stageLabel,
}) => {
  const [splitPct, setSplitPct] = useState(54);
  const [zoomed, setZoomed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const updateSplitFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(4, Math.min(96, Math.round(pct))));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    updateSplitFromClientX(e.clientX);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSplitPct((v) => Math.max(4, v - 5));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSplitPct((v) => Math.min(96, v + 5));
    }
  };

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl border border-[#D6D3D1] bg-[#E7E5E4] select-none touch-none"
      >
        {/* Base Layer: Virtual Try-On Result */}
        <img
          src={afterUrl}
          alt={`Virtual try-on result with ${garmentName}`}
          className={`absolute inset-0 h-full w-full object-cover transition-transform duration-300 ${
            zoomed ? "scale-125" : "scale-100"
          }`}
        />

        {/* In sandbox preview mode, overlay an editorial garment swatch & honest sandbox badge */}
        {mode === "sandbox" && !isRendering && (
          <div className="pointer-events-none absolute right-3 bottom-14 z-10 flex items-center gap-2.5 rounded-xl atelier-glass border border-[#D6D3D1] px-3 py-2 shadow-lg">
            <img
              src={garmentImageUrl}
              alt={garmentName}
              className="h-11 w-9 rounded-md object-cover border border-[#D6D3D1]"
            />
            <div className="pr-1">
              <div className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                  style={{ backgroundColor: garmentColorHex }}
                />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#A16207]">
                  Sandbox Preview
                </span>
              </div>
              <p className="text-xs font-semibold text-[#1C1917] leading-tight">
                {garmentName}
              </p>
              <p className="text-[10px] text-[#57534E]">
                Add CLOTHSY_API_KEY on server for live pixel drape
              </p>
            </div>
          </div>
        )}

        {/* Top Clipped Layer: Original Portrait */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
        >
          <img
            src={beforeUrl}
            alt="Original shopper portrait"
            className={`h-full w-full object-cover transition-transform duration-300 ${
              zoomed ? "scale-125" : "scale-100"
            }`}
          />
        </div>

        {/* Vertical Editorial Curtain Handle */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Compare original portrait and virtual try-on"
          aria-valuemin={4}
          aria-valuemax={96}
          aria-valuenow={splitPct}
          onKeyDown={handleKeyDown}
          style={{ left: `${splitPct}%` }}
          className="absolute inset-y-0 z-20 -ml-px w-0.5 bg-white/95 shadow-[0_0_12px_rgba(0,0,0,0.45)] cursor-ew-resize"
        >
          <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-[#1C1917] text-white border-2 border-white shadow-lg">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 9l-3 3 3 3M16 9l3 3-3 3" />
            </svg>
          </div>
        </div>

        {/* Corner Labels */}
        <div className="pointer-events-none absolute top-3 left-3 z-20 rounded-full bg-[#1C1917]/80 px-3 py-1 text-[11px] font-medium tracking-wider uppercase text-white backdrop-blur-sm">
          Original
        </div>
        <div className="pointer-events-none absolute top-3 right-3 z-20 rounded-full bg-[#A16207]/90 px-3 py-1 text-[11px] font-medium tracking-wider uppercase text-white backdrop-blur-sm">
          {mode === "live" ? "Clothsy AI Try-On" : "Atelier Fit Preview"}
        </div>

        {/* Rendering Progress Curtain */}
        {isRendering && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#1C1917]/65 backdrop-blur-md text-white p-6 text-center">
            <div className="h-11 w-11 rounded-full border-2 border-white/25 border-t-[#EAB308] animate-spin mb-4" />
            <p className="font-editorial text-2xl font-semibold tracking-wide">
              Tailoring Virtual Drape
            </p>
            <p className="mt-1.5 text-xs text-white/80 max-w-xs">
              {stageLabel || "Sending consent-verified job to Clothsy AI API..."}
            </p>
          </div>
        )}
      </div>

      {/* Bottom View Controls */}
      <div className="flex items-center justify-between gap-2 text-xs text-[#57534E]">
        <span>Drag curtain or use arrow keys to inspect drape &amp; silhouette</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSplitPct(0)}
            className="px-2.5 py-1.5 rounded-lg border border-[#D6D3D1] bg-white text-[#1C1917] hover:bg-[#F5F5F4] transition-colors"
          >
            Result Only
          </button>
          <button
            type="button"
            onClick={() => setSplitPct(50)}
            className="px-2.5 py-1.5 rounded-lg border border-[#D6D3D1] bg-white text-[#1C1917] hover:bg-[#F5F5F4] transition-colors"
          >
            50 / 50
          </button>
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className={`px-2.5 py-1.5 rounded-lg border transition-colors ${
              zoomed
                ? "bg-[#1C1917] text-white border-[#1C1917]"
                : "bg-white text-[#1C1917] border-[#D6D3D1] hover:bg-[#F5F5F4]"
            }`}
          >
            {zoomed ? "Reset Zoom" : "Detail Loupe"}
          </button>
        </div>
      </div>
    </div>
  );
};
