import React, { useEffect, useMemo, useRef, useState } from "react";
import { GARMENT_CATALOG, MODEL_PRESETS } from "./lib/catalog";
import {
  validateConsent,
  validateImageUpload,
  type TryOnConsentPayload,
  type TryOnExecutionMode,
  type TryOnJobResponse,
} from "./lib/clothsy";
import {
  evaluateLook,
  getOccasionLabel,
  type GarmentMetadata,
  type OccasionId,
} from "./lib/stylist";
import { loadSavedLooks, persistSavedLooks, type SavedLook } from "./lib/storage";
import { exportLookbookCard } from "./lib/lookbookCard";
import { BeforeAfterSlider } from "./components/BeforeAfterSlider";
import { ConsentGate } from "./components/ConsentGate";
import { StylistReport } from "./components/StylistReport";
import { ClosetCompareModal } from "./components/ClosetCompareModal";
import { PipelineTrace, type TraceEvent } from "./components/PipelineTrace";
import {
  CheckIcon,
  ColumnsIcon,
  DownloadIcon,
  LayersIcon,
  SlidersIcon,
  SparkleIcon,
  UploadIcon,
} from "./components/Icons";

interface HealthInfo {
  mode: TryOnExecutionMode;
  clothsyBase: string;
  credits: number | null;
  geminiEnabled: boolean;
}

const OCCASIONS: OccasionId[] = [
  "gallery",
  "smart-office",
  "editorial-street",
  "weekend-resort",
];

function nowStamp(): string {
  return new Date().toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function App() {
  const [health, setHealth] = useState<HealthInfo>({
    mode: "sandbox",
    clothsyBase: "https://api.clothsyai.fabricvton.com/api/v1",
    credits: null,
    geminiEnabled: false,
  });

  // Model & Garment Selection
  const [selectedModelId, setSelectedModelId] = useState(MODEL_PRESETS[0].id);
  const [customPersonPreview, setCustomPersonPreview] = useState<string | null>(null);
  const [customPersonFile, setCustomPersonFile] = useState<File | null>(null);

  const [selectedGarmentId, setSelectedGarmentId] = useState(GARMENT_CATALOG[0].id);
  const [capsuleIds, setCapsuleIds] = useState<string[]>([GARMENT_CATALOG[0].id]);
  const [customGarmentPreview, setCustomGarmentPreview] = useState<string | null>(null);
  const [customGarmentFile, setCustomGarmentFile] = useState<File | null>(null);
  const [customGarmentName, setCustomGarmentName] = useState("Custom Boutique Garment");

  // Styling & Execution Settings
  const [occasion, setOccasion] = useState<OccasionId>("editorial-street");
  const [syncMode, setSyncMode] = useState(false);
  const [consent, setConsent] = useState<TryOnConsentPayload>({
    consent: true,
    adultConfirmed: true,
    responsibleUseAgreed: true,
  });

  // Active Result & Job Telemetry
  const [isRendering, setIsRendering] = useState(false);
  const [stageLabel, setStageLabel] = useState("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [activeResultUrl, setActiveResultUrl] = useState<string>(MODEL_PRESETS[0].imageUrl);
  const [activeResultMode, setActiveResultMode] = useState<TryOnExecutionMode>("sandbox");
  const [hasGeneratedResult, setHasGeneratedResult] = useState(false);
  const [traceEvents, setTraceEvents] = useState<TraceEvent[]>([]);

  // Persistent Closet & Compare Modal
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>(() => loadSavedLooks());
  const [closetOpen, setClosetOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const personInputRef = useRef<HTMLInputElement>(null);
  const garmentInputRef = useRef<HTMLInputElement>(null);

  const refreshHealth = () => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && (data.mode === "live" || data.mode === "sandbox")) {
          setHealth({
            mode: data.mode,
            clothsyBase: data.clothsyBase || "https://api.clothsyai.fabricvton.com/api/v1",
            credits: typeof data.credits === "number" ? data.credits : null,
            geminiEnabled: Boolean(data.geminiEnabled),
          });
          setActiveResultMode(data.mode);
        }
      })
      .catch(() => {
        // Static preview without backend proxy falls back cleanly to sandbox
      });
  };

  useEffect(() => {
    refreshHealth();
  }, []);

  useEffect(() => {
    persistSavedLooks(savedLooks);
  }, [savedLooks]);

  const activeModel = useMemo(
    () => MODEL_PRESETS.find((m) => m.id === selectedModelId) || MODEL_PRESETS[0],
    [selectedModelId],
  );

  const activeGarment: GarmentMetadata = useMemo(() => {
    if (customGarmentPreview) {
      return {
        id: "custom-garment",
        name: customGarmentName.trim() || "Custom Boutique Garment",
        designer: "CUSTOM UPLOAD",
        category: "upper_body",
        silhouette: "tailored",
        fabric: "Uploaded Garment Reference",
        colorName: "Custom Palette",
        colorHex: "#A16207",
        tone: "neutral",
        priceUsd: 210,
        estimatedCo2ReturnKg: 4.5,
        imageUrl: customGarmentPreview,
        publicHttpsUrl: customGarmentPreview,
        bestOccasions: [occasion],
        stylingNotes: "User-supplied garment evaluated with Clothsy AI virtual drape.",
      };
    }
    return (
      GARMENT_CATALOG.find((g) => g.id === selectedGarmentId) || GARMENT_CATALOG[0]
    );
  }, [customGarmentPreview, customGarmentName, selectedGarmentId, occasion]);

  const activePersonUrl = customPersonPreview || activeModel.imageUrl;

  const scorecard = useMemo(
    () =>
      evaluateLook({
        modelUndertone: activeModel.undertone,
        garment: activeGarment,
        occasion,
        capsuleCount: capsuleIds.length,
      }),
    [activeModel.undertone, activeGarment, occasion, capsuleIds.length],
  );

  const pushTrace = (endpoint: string, status: string, detail: string) => {
    setTraceEvents((prev) => [
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        time: nowStamp(),
        endpoint,
        status,
        detail,
      },
      ...prev.slice(0, 14),
    ]);
  };

  const handlePersonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateImageUpload(file.type, file.size);
    if (!check.ok) {
      setErrorBanner(check.error || "Invalid shopper photo.");
      return;
    }
    setErrorBanner(null);
    setCustomPersonFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || "");
      setCustomPersonPreview(url);
      setActiveResultUrl(url);
      setHasGeneratedResult(false);
    };
    reader.readAsDataURL(file);
  };

  const handleGarmentFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateImageUpload(file.type, file.size);
    if (!check.ok) {
      setErrorBanner(check.error || "Invalid garment photo.");
      return;
    }
    setErrorBanner(null);
    setCustomGarmentFile(file);
    const cleanName = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
    setCustomGarmentName(cleanName.slice(0, 36) || "Custom Garment");
    const reader = new FileReader();
    reader.onload = () => {
      setCustomGarmentPreview(String(reader.result || ""));
    };
    reader.readAsDataURL(file);
  };

  const toggleCapsuleGarment = (id: string) => {
    setCustomGarmentPreview(null);
    setCustomGarmentFile(null);
    setSelectedGarmentId(id);
    setCapsuleIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  async function uploadToProxy(file: File, label: string): Promise<string> {
    setStageLabel(`Uploading ${label} via POST /api/tryon/upload...`);
    const form = new FormData();
    form.append("file", file, file.name);
    const res = await fetch("/api/tryon/upload", { method: "POST", body: form });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Upload failed (${res.status})`);
    }
    pushTrace(
      data.endpointUsed || "POST /api/tryon/upload",
      "200 OK",
      `${label} -> ${data.id} (24h TTL)`,
    );
    return data.id as string;
  }

  async function executeSingleTryOn(garment: GarmentMetadata, personRefOverride?: string) {
    let personRef =
      personRefOverride ||
      (health.mode === "live" && !customPersonFile
        ? activeModel.publicHttpsUrl
        : activePersonUrl);

    if (customPersonFile && !personRefOverride) {
      personRef = await uploadToProxy(customPersonFile, "shopper portrait");
    }

    let garmentRef =
      health.mode === "live" && !customGarmentFile
        ? garment.publicHttpsUrl
        : garment.imageUrl;

    if (customGarmentFile && garment.id === "custom-garment") {
      garmentRef = await uploadToProxy(customGarmentFile, "garment photo");
    }

    setStageLabel(
      syncMode
        ? `Submitting sync try-on (${garment.name})...`
        : `Creating Clothsy AI try-on job (${garment.name})...`,
    );

    const startRes = await fetch("/api/tryon/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        personImage: personRef,
        garmentImage: garmentRef,
        title: garment.name,
        sync: syncMode,
        consent,
      }),
    });

    const job = (await startRes.json()) as TryOnJobResponse & { error?: string };
    if (!startRes.ok) {
      throw new Error(job.error || `Try-on start failed (${startRes.status})`);
    }

    pushTrace(
      job.endpointUsed,
      startRes.status === 202 ? "202 ACCEPTED" : "200 OK",
      `job=${job.id} (${garment.name})`,
    );

    let finalJob = job;
    let polls = 0;
    while (
      finalJob.status !== "success" &&
      finalJob.status !== "failed" &&
      polls < 28
    ) {
      polls += 1;
      await sleep(finalJob.mode === "sandbox" ? 650 : 2500);
      setStageLabel(
        `Polling Clothsy AI render (${garment.name}) · status: ${finalJob.status}...`,
      );
      const pollUrl = `/api/tryon/${encodeURIComponent(finalJob.id)}?fallback=${encodeURIComponent(
        activePersonUrl,
      )}`;
      const pollRes = await fetch(pollUrl);
      const nextJob = (await pollRes.json()) as TryOnJobResponse & { error?: string };
      if (!pollRes.ok) {
        throw new Error(nextJob.error || `Polling failed (${pollRes.status})`);
      }
      finalJob = nextJob;
      pushTrace(
        finalJob.endpointUsed,
        finalJob.status.toUpperCase(),
        `poll #${polls} · ${finalJob.elapsedMs ?? 0}ms`,
      );
    }

    if (finalJob.status === "failed") {
      throw new Error(
        finalJob.error ||
          "Clothsy AI could not synthesize this combination (credit auto-refunded).",
      );
    }

    const resultUrl = finalJob.resultUrl || activePersonUrl;
    setActiveResultUrl(resultUrl);
    setActiveResultMode(finalJob.mode);
    setHasGeneratedResult(true);

    const lookScore = evaluateLook({
      modelUndertone: activeModel.undertone,
      garment,
      occasion,
      capsuleCount: capsuleIds.length,
    });

    const newLook: SavedLook = {
      id: `look_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      modelName: customPersonFile ? "Custom Portrait" : activeModel.name,
      personImageUrl: activePersonUrl,
      garmentId: garment.id,
      garmentName: garment.name,
      garmentDesigner: garment.designer,
      garmentImageUrl: garment.imageUrl,
      garmentPriceUsd: garment.priceUsd,
      resultImageUrl: resultUrl,
      occasion,
      mode: finalJob.mode,
      scorecard: lookScore,
      fitNote: "",
      pinnedForCompare: savedLooks.length < 3,
    };

    setSavedLooks((prev) => [newLook, ...prev.slice(0, 23)]);
    if (finalJob.mode === "live") {
      refreshHealth();
    }
    return personRef;
  }

  const handleRunTryOn = async (runFullCapsule: boolean) => {
    const consentCheck = validateConsent(consent);
    if (!consentCheck.ok) {
      setErrorBanner(consentCheck.error || "Consent verification required.");
      return;
    }

    setErrorBanner(null);
    setIsRendering(true);

    try {
      const queue: GarmentMetadata[] =
        runFullCapsule && !customGarmentPreview
          ? capsuleIds
              .map((id) => GARMENT_CATALOG.find((g) => g.id === id))
              .filter((x): x is GarmentMetadata => Boolean(x))
          : [activeGarment];

      let uploadedPersonRef: string | undefined;
      for (let i = 0; i < queue.length; i++) {
        const garment = queue[i];
        setSelectedGarmentId(garment.id);
        uploadedPersonRef = await executeSingleTryOn(garment, uploadedPersonRef);
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Virtual try-on request failed.",
      );
    } finally {
      setIsRendering(false);
      setStageLabel("");
    }
  };

  const handleExportCurrentLook = async (lookOverride?: SavedLook) => {
    setExportStatus("Rendering editorial Lookbook Card PNG...");
    try {
      const target: SavedLook = lookOverride || {
        id: "current",
        createdAt: new Date().toISOString(),
        modelName: customPersonFile ? "Custom Portrait" : activeModel.name,
        personImageUrl: activePersonUrl,
        garmentId: activeGarment.id,
        garmentName: activeGarment.name,
        garmentDesigner: activeGarment.designer,
        garmentImageUrl: activeGarment.imageUrl,
        garmentPriceUsd: activeGarment.priceUsd,
        resultImageUrl: activeResultUrl,
        occasion,
        mode: activeResultMode,
        scorecard,
        fitNote: "",
        pinnedForCompare: false,
      };
      const dataUrl = await exportLookbookCard(target);
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `lookbook-atelier-${target.garmentId}.png`;
      a.click();
      setExportStatus("Editorial Lookbook Card downloaded.");
      setTimeout(() => setExportStatus(null), 3000);
    } catch (err) {
      setExportStatus(
        err instanceof Error ? err.message : "Could not export lookbook card.",
      );
    }
  };

  const consentReady =
    consent.consent && consent.adultConfirmed && consent.responsibleUseAgreed;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF9] text-[#0C0A09]">
      {/* Sticky Editorial Glass Header */}
      <header className="sticky top-0 z-40 border-b border-[#D6D3D1] atelier-glass">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1C1917] text-white font-editorial text-lg font-semibold">
              L
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-editorial text-xl sm:text-2xl font-semibold tracking-tight text-[#0C0A09]">
                  Lookbook Atelier
                </span>
                <span className="hidden sm:inline-block rounded-full border border-[#D6D3D1] bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A16207]">
                  HackTheFashion &apos;26
                </span>
              </div>
              <p className="text-[11px] text-[#57534E]">
                Virtual Fitting Room &amp; Sustainability Stylist · Powered by Clothsy AI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`hidden md:inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${
                health.mode === "live"
                  ? "border-emerald-700/30 bg-emerald-50 text-emerald-900"
                  : "border-[#D6D3D1] bg-white text-[#44403C]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  health.mode === "live" ? "bg-emerald-600" : "bg-[#A16207]"
                }`}
              />
              {health.mode === "live"
                ? `Clothsy AI Live${health.credits !== null ? ` · ${health.credits} credits` : ""}`
                : "Atelier Preview Sandbox"}
            </span>

            <button
              type="button"
              onClick={() => setClosetOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#1C1917] px-4 py-2 text-xs font-medium text-white hover:bg-[#44403C] transition-colors"
            >
              <ColumnsIcon className="w-4 h-4" />
              <span>Fitting Closet</span>
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#A16207] px-1.5 text-[11px] font-semibold text-white">
                {savedLooks.length}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Editorial Workspace */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Editorial Intro Strip */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#D6D3D1] pb-5">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#A16207]">
              Shopper Confidence · Retail Conversion · Lower Fashion Returns
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#0C0A09] mt-1 leading-tight">
              Try on curated pieces, score capsule harmony, and eliminate guesswork before checkout.
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#57534E] font-medium mr-1">Target Occasion:</span>
            {OCCASIONS.map((occ) => (
              <button
                key={occ}
                type="button"
                onClick={() => setOccasion(occ)}
                className={`min-h-[36px] rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  occasion === occ
                    ? "border-[#1C1917] bg-[#1C1917] text-white"
                    : "border-[#D6D3D1] bg-white text-[#44403C] hover:border-[#1C1917]"
                }`}
              >
                {getOccasionLabel(occ).split(" & ")[0]}
              </button>
            ))}
          </div>
        </section>

        {errorBanner && (
          <div
            role="alert"
            className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-3 text-xs font-medium text-[#DC2626]"
          >
            {errorBanner}
          </div>
        )}

        {/* Two-Column Luxury Atelier Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN (7 cols): Subject + Garment Capsule Builder + Consent + CTA */}
          <div className="lg:col-span-7 space-y-5">
            {/* Step 1: Subject Portrait Selection */}
            <section className="atelier-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#A16207]">
                    Step 01 · Shopper Portrait
                  </span>
                  <h2 className="font-editorial text-2xl font-semibold text-[#0C0A09]">
                    Choose Editorial Model or Upload Portrait
                  </h2>
                </div>
                <div>
                  <input
                    ref={personInputRef}
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={handlePersonFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => personInputRef.current?.click()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#1C1917] bg-white px-4 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#1C1917] hover:text-white transition-colors"
                  >
                    <UploadIcon className="w-4 h-4" />
                    <span>Upload Photo (≤4 MB)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {MODEL_PRESETS.map((model) => {
                  const selected = !customPersonPreview && selectedModelId === model.id;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => {
                        setCustomPersonPreview(null);
                        setCustomPersonFile(null);
                        setSelectedModelId(model.id);
                        setActiveResultUrl(model.imageUrl);
                        setHasGeneratedResult(false);
                      }}
                      className={`group text-left rounded-xl overflow-hidden border transition-all ${
                        selected
                          ? "border-[#1C1917] ring-2 ring-[#1C1917] bg-white"
                          : "border-[#D6D3D1] bg-white hover:border-[#44403C]"
                      }`}
                    >
                      <div className="relative aspect-[3/4] overflow-hidden bg-[#E7E5E4]">
                        <img
                          src={model.imageUrl}
                          alt={model.name}
                          className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                        {selected && (
                          <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#1C1917] text-white">
                            <CheckIcon className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="p-2.5">
                        <p className="text-xs font-semibold text-[#0C0A09] truncate">
                          {model.name}
                        </p>
                        <p className="text-[10px] text-[#57534E] truncate">
                          {model.label}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {customPersonPreview && (
                <div className="flex items-center justify-between rounded-xl border border-[#A16207]/40 bg-[#A16207]/5 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-3">
                    <img
                      src={customPersonPreview}
                      alt="Uploaded shopper portrait"
                      className="h-11 w-9 rounded object-cover border border-[#D6D3D1]"
                    />
                    <div>
                      <p className="font-semibold text-[#0C0A09]">
                        Custom Portrait Ready ({customPersonFile?.name})
                      </p>
                      <p className="text-[11px] text-[#57534E]">
                        Uploaded via server proxy to Clothsy POST /images (24h auto-expiry)
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomPersonPreview(null);
                      setCustomPersonFile(null);
                      setActiveResultUrl(activeModel.imageUrl);
                    }}
                    className="text-xs font-medium text-[#A16207] hover:underline"
                  >
                    Use Preset
                  </button>
                </div>
              )}
            </section>

            {/* Step 2: Garment Catalog & Capsule Queue */}
            <section className="atelier-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#A16207]">
                    Step 02 · Garment &amp; Capsule Rack
                  </span>
                  <h2 className="font-editorial text-2xl font-semibold text-[#0C0A09]">
                    Select Pieces to Fit (Queue up to 3)
                  </h2>
                </div>
                <div>
                  <input
                    ref={garmentInputRef}
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={handleGarmentFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => garmentInputRef.current?.click()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#D6D3D1] bg-white px-4 py-2 text-xs font-medium text-[#1C1917] hover:border-[#1C1917] transition-colors"
                  >
                    <UploadIcon className="w-4 h-4" />
                    <span>Upload Garment</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {GARMENT_CATALOG.map((garment) => {
                  const isActive =
                    !customGarmentPreview && selectedGarmentId === garment.id;
                  const inCapsule = capsuleIds.includes(garment.id);
                  return (
                    <div
                      key={garment.id}
                      onClick={() => toggleCapsuleGarment(garment.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggleCapsuleGarment(garment.id);
                        }
                      }}
                      className={`flex gap-3.5 rounded-xl border p-3 transition-all ${
                        isActive
                          ? "border-[#1C1917] ring-2 ring-[#1C1917] bg-white"
                          : inCapsule
                            ? "border-[#A16207] bg-[#FAFAF9]"
                            : "border-[#D6D3D1] bg-white hover:border-[#44403C]"
                      }`}
                    >
                      <img
                        src={garment.imageUrl}
                        alt={garment.name}
                        className="h-24 w-20 shrink-0 rounded-lg object-cover border border-[#E7E5E4]"
                      />
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-widest text-[#A16207]">
                              {garment.designer}
                            </span>
                            <span className="text-xs font-semibold text-[#0C0A09]">
                              ${garment.priceUsd}
                            </span>
                          </div>
                          <h3 className="font-editorial text-lg font-semibold text-[#0C0A09] leading-tight mt-0.5 truncate">
                            {garment.name}
                          </h3>
                          <p className="text-[11px] text-[#57534E] line-clamp-2 mt-0.5">
                            {garment.fabric}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-2">
                          <span className="inline-flex items-center gap-1.5 text-[10px] text-[#57534E]">
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-black/15"
                              style={{ backgroundColor: garment.colorHex }}
                            />
                            {garment.colorName}
                          </span>
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                              inCapsule
                                ? "bg-[#1C1917] text-white"
                                : "bg-[#F5F5F4] text-[#57534E]"
                            }`}
                          >
                            {inCapsule ? "In Capsule" : "+ Queue"}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {customGarmentPreview && (
                <div className="flex items-center justify-between rounded-xl border border-[#A16207]/40 bg-[#A16207]/5 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-3">
                    <img
                      src={customGarmentPreview}
                      alt={customGarmentName}
                      className="h-12 w-10 rounded object-cover border border-[#D6D3D1]"
                    />
                    <div>
                      <p className="font-semibold text-[#0C0A09]">{customGarmentName}</p>
                      <p className="text-[11px] text-[#57534E]">
                        Custom garment upload active
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomGarmentPreview(null);
                      setCustomGarmentFile(null);
                    }}
                    className="text-xs font-medium text-[#A16207] hover:underline"
                  >
                    Clear Custom
                  </button>
                </div>
              )}
            </section>

            {/* Step 3: Responsible AI Consent Gate */}
            <ConsentGate value={consent} onChange={setConsent} />

            {/* Action Bar: Single Try-On + Batch Capsule Run + Sync Toggle */}
            <section className="atelier-card rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#44403C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncMode}
                    onChange={(e) => setSyncMode(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#1C1917]"
                  />
                  <SlidersIcon className="w-3.5 h-3.5 text-[#A16207]" />
                  <span>
                    Use <code className="font-mono text-[11px]">POST /tryons/sync</code> (single-shot) instead of async polling
                  </span>
                </label>
                <span className="text-[11px] text-[#57534E]">
                  Capsule queue: <strong>{capsuleIds.length}</strong> piece{capsuleIds.length > 1 ? "s" : ""}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={isRendering || !consentReady}
                  onClick={() => handleRunTryOn(false)}
                  className="flex-1 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1C1917] px-5 py-3 text-sm font-medium text-white hover:bg-[#44403C] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  <SparkleIcon className="w-4 h-4 text-[#EAB308]" />
                  <span>
                    {isRendering
                      ? "Generating Virtual Fit..."
                      : `Try On ${activeGarment.name}`}
                  </span>
                </button>

                {!customGarmentPreview && capsuleIds.length > 1 && (
                  <button
                    type="button"
                    disabled={isRendering || !consentReady}
                    onClick={() => handleRunTryOn(true)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#A16207] bg-[#A16207] px-5 py-3 text-sm font-medium text-white hover:bg-[#854D0E] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  >
                    <LayersIcon className="w-4 h-4" />
                    <span>Fit Full Capsule ({capsuleIds.length})</span>
                  </button>
                )}
              </div>
            </section>

            {/* Transparent Server-Proxy API Telemetry */}
            <PipelineTrace events={traceEvents} />
          </div>

          {/* RIGHT COLUMN (5 cols): Interactive Fitting Mirror + AI Stylist Scorecard */}
          <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-20">
            <section className="atelier-card rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#A16207]">
                    Atelier Fitting Mirror
                  </span>
                  <h2 className="font-editorial text-2xl font-semibold text-[#0C0A09]">
                    {hasGeneratedResult ? activeGarment.name : "Live Drape Preview"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleExportCurrentLook()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#D6D3D1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1C1917] hover:border-[#1C1917] transition-colors"
                >
                  <DownloadIcon className="w-3.5 h-3.5" />
                  <span>Export Card</span>
                </button>
              </div>

              {exportStatus && (
                <p className="text-[11px] font-medium text-[#A16207]">
                  {exportStatus}
                </p>
              )}

              <BeforeAfterSlider
                beforeUrl={activePersonUrl}
                afterUrl={activeResultUrl}
                garmentName={activeGarment.name}
                garmentImageUrl={activeGarment.imageUrl}
                garmentColorHex={activeGarment.colorHex}
                mode={activeResultMode}
                isRendering={isRendering}
                stageLabel={stageLabel}
              />
            </section>

            <StylistReport
              scorecard={scorecard}
              occasion={occasion}
              garmentName={activeGarment.name}
            />
          </div>
        </div>
      </main>

      {/* Editorial Footer */}
      <footer className="mt-10 border-t border-[#D6D3D1] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-5 text-xs text-[#57534E]">
          <p>
            Lookbook Atelier — Open-Source MIT Reference Implementation for{" "}
            <strong className="text-[#1C1917]">HackTheFashion Global &apos;26</strong> (Clothsy AI / FabricVTON).
          </p>
          <p>
            Server-side key isolation · Adult-only 18+ consent enforcement · 24h ephemeral uploads
          </p>
        </div>
      </footer>

      {/* Side-by-Side Fitting Room Closet Modal */}
      <ClosetCompareModal
        open={closetOpen}
        looks={savedLooks}
        onClose={() => setClosetOpen(false)}
        onTogglePin={(id) =>
          setSavedLooks((prev) =>
            prev.map((item) =>
              item.id === id
                ? { ...item, pinnedForCompare: !item.pinnedForCompare }
                : item,
            ),
          )
        }
        onDelete={(id) =>
          setSavedLooks((prev) => prev.filter((item) => item.id !== id))
        }
        onExportCard={(look) => handleExportCurrentLook(look)}
        onSelectLook={(look) => {
          setActiveResultUrl(look.resultImageUrl);
          setActiveResultMode(look.mode);
          setOccasion(look.occasion);
          setHasGeneratedResult(true);
          const match = GARMENT_CATALOG.find((g) => g.id === look.garmentId);
          if (match) {
            setCustomGarmentPreview(null);
            setSelectedGarmentId(match.id);
          }
        }}
      />
    </div>
  );
}
