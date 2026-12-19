export type ToneProfile = "warm" | "cool" | "neutral";
export type OccasionId =
  | "gallery"
  | "smart-office"
  | "editorial-street"
  | "weekend-resort";

export interface GarmentMetadata {
  id: string;
  name: string;
  designer: string;
  category: "upper_body" | "outerwear" | "dresses" | "lower_body";
  silhouette: "tailored" | "relaxed" | "cropped" | "structured";
  fabric: string;
  colorName: string;
  colorHex: string;
  tone: ToneProfile;
  priceUsd: number;
  estimatedCo2ReturnKg: number;
  imageUrl: string;
  publicHttpsUrl: string;
  bestOccasions: OccasionId[];
  stylingNotes: string;
}

export interface ModelPreset {
  id: string;
  name: string;
  label: string;
  undertone: ToneProfile;
  framing: string;
  imageUrl: string;
  publicHttpsUrl: string;
  consentNote: string;
}

export interface StylistScorecard {
  overallScore: number;
  harmonyScore: number;
  occasionScore: number;
  versatilityScore: number;
  fitConfidencePct: number;
  returnReductionPct: number;
  co2SavedKg: number;
  headline: string;
  critique: string;
  pairings: string[];
  careAndSustainability: string;
  engine: "gemini" | "atelier-rules";
}

const OCCASION_LABELS: Record<OccasionId, string> = {
  gallery: "Gallery Opening & Evening",
  "smart-office": "Smart Office & Client Pitch",
  "editorial-street": "Editorial Street & Travel",
  "weekend-resort": "Weekend Cafe & Resort",
};

export function getOccasionLabel(id: OccasionId): string {
  return OCCASION_LABELS[id];
}

export function computeColorHarmonyScore(
  modelTone: ToneProfile,
  garmentTone: ToneProfile,
): number {
  if (modelTone === "neutral" || garmentTone === "neutral") {
    return 94;
  }
  if (modelTone === garmentTone) {
    return 96;
  }
  // Intentional warm/cool contrast works nicely in editorial styling
  return 85;
}

export function evaluateLook(params: {
  modelUndertone: ToneProfile;
  garment: GarmentMetadata;
  occasion: OccasionId;
  capsuleCount?: number;
}): StylistScorecard {
  const { modelUndertone, garment, occasion } = params;
  const capsuleCount = Math.max(1, params.capsuleCount ?? 1);

  const harmonyScore = computeColorHarmonyScore(modelUndertone, garment.tone);
  const occasionMatch = garment.bestOccasions.includes(occasion);
  const occasionScore = occasionMatch ? 95 : 81;

  const silhouetteBonus =
    garment.silhouette === "tailored" || garment.silhouette === "structured" ? 94 : 89;
  const versatilityScore = Math.min(98, silhouetteBonus + Math.min(4, (capsuleCount - 1) * 2));

  const overallScore = Math.round(
    harmonyScore * 0.38 + occasionScore * 0.34 + versatilityScore * 0.28,
  );

  // Industry online apparel return average ~24.4%; virtual try-on lifts pre-purchase fit confidence
  const fitConfidencePct = Math.min(97, Math.round(78 + (overallScore - 75) * 0.72));
  const returnReductionPct = Math.min(42, Math.round(22 + (fitConfidencePct - 80) * 0.9));
  const co2SavedKg = Number(
    (garment.estimatedCo2ReturnKg * (returnReductionPct / 100) * capsuleCount).toFixed(2),
  );

  const toneNarrative =
    modelUndertone === garment.tone || garment.tone === "neutral"
      ? `${garment.colorName} sits effortlessly against a ${modelUndertone} undertone, preserving crisp facial luminance without color cast.`
      : `${garment.colorName} introduces deliberate ${garment.tone}-against-${modelUndertone} editorial tension — ground it with neutral accessories.`;

  const occasionNarrative = occasionMatch
    ? `Ideal alignment for ${OCCASION_LABELS[occasion]}: the ${garment.silhouette} ${garment.fabric.toLowerCase()} cut reads composed on camera and in person.`
    : `Playful cross-code pairing for ${OCCASION_LABELS[occasion]}: balance the ${garment.silhouette} proportion with structured footwear to sharpen the line.`;

  const pairingsByCategory: Record<GarmentMetadata["category"], string[]> = {
    outerwear: [
      "High-waist pleated wool trousers in warm stone or charcoal",
      "Minimalist brushed-gold or matte-silver hardware watch",
      "Low-profile leather loafers or architectural ankle boots",
    ],
    upper_body: [
      "Tailored wide-leg trousers or raw indigo straight denim",
      "Slim black calfskin belt to define the waist proportion",
      "Unstructured trench or wool overcoat for layered transition",
    ],
    dresses: [
      "Cropped tailored blazer draped over the shoulders",
      "Strappy architectural heel or tonal suede slingback",
      "Sculptural clutch in espresso or warm sand",
    ],
    lower_body: [
      "Crisp tucked poplin shirt or fine-gauge merino knit",
      "Structured double-breasted jacket to elongate the torso",
      "Clean leather Derby or minimalist court sneaker",
    ],
  };

  return {
    overallScore,
    harmonyScore,
    occasionScore,
    versatilityScore,
    fitConfidencePct,
    returnReductionPct,
    co2SavedKg,
    headline:
      overallScore >= 92
        ? `Editorial Match — ${garment.name} elevates this silhouette`
        : `Balanced Fit — ${garment.name} with smart styling anchors`,
    critique: `${toneNarrative} ${occasionNarrative}`,
    pairings: pairingsByCategory[garment.category],
    careAndSustainability: `Virtual pre-fit verification projects a ${returnReductionPct}% drop in size/style return risk, avoiding an estimated ${co2SavedKg} kg CO2e in round-trip parcel logistics and repackaging waste.`,
    engine: "atelier-rules",
  };
}

export function aggregateRetailImpact(
  looks: Array<{ co2SavedKg: number; returnReductionPct: number; priceUsd: number }>,
) {
  if (looks.length === 0) {
    return {
      testedLooks: 0,
      avgReturnReductionPct: 0,
      totalCo2SavedKg: 0,
      protectedOrderValueUsd: 0,
    };
  }
  const totalCo2SavedKg = Number(
    looks.reduce((acc, item) => acc + item.co2SavedKg, 0).toFixed(2),
  );
  const avgReturnReductionPct = Math.round(
    looks.reduce((acc, item) => acc + item.returnReductionPct, 0) / looks.length,
  );
  const protectedOrderValueUsd = Math.round(
    looks.reduce((acc, item) => acc + item.priceUsd * (item.returnReductionPct / 100), 0),
  );
  return {
    testedLooks: looks.length,
    avgReturnReductionPct,
    totalCo2SavedKg,
    protectedOrderValueUsd,
  };
}
