import { describe, expect, it } from "vitest";
import { GARMENT_CATALOG } from "../src/lib/catalog";
import {
  aggregateRetailImpact,
  computeColorHarmonyScore,
  evaluateLook,
} from "../src/lib/stylist";

describe("Atelier AI Stylist & Retail Sustainability Engine", () => {
  it("scores tonal harmony accurately across warm, cool, and neutral palettes", () => {
    expect(computeColorHarmonyScore("warm", "warm")).toBe(96);
    expect(computeColorHarmonyScore("cool", "neutral")).toBe(94);
    expect(computeColorHarmonyScore("warm", "cool")).toBe(85);
  });

  it("rewards occasion alignment and produces bounded sustainability estimates", () => {
    const moto = GARMENT_CATALOG.find((g) => g.id === "noir-moto-jacket")!;
    const galleryFit = evaluateLook({
      modelUndertone: "neutral",
      garment: moto,
      occasion: "gallery",
      capsuleCount: 2,
    });
    const resortFit = evaluateLook({
      modelUndertone: "neutral",
      garment: moto,
      occasion: "weekend-resort",
      capsuleCount: 1,
    });

    expect(galleryFit.overallScore).toBeGreaterThan(resortFit.overallScore);
    expect(galleryFit.fitConfidencePct).toBeGreaterThanOrEqual(80);
    expect(galleryFit.returnReductionPct).toBeGreaterThan(20);
    expect(galleryFit.co2SavedKg).toBeGreaterThan(0);
    expect(galleryFit.pairings.length).toBe(3);
  });

  it("aggregates cumulative CO2e avoided and protected retail order value", () => {
    const empty = aggregateRetailImpact([]);
    expect(empty.testedLooks).toBe(0);

    const summary = aggregateRetailImpact([
      { co2SavedKg: 1.8, returnReductionPct: 30, priceUsd: 250 },
      { co2SavedKg: 2.2, returnReductionPct: 36, priceUsd: 500 },
    ]);
    expect(summary.testedLooks).toBe(2);
    expect(summary.totalCo2SavedKg).toBe(4);
    expect(summary.avgReturnReductionPct).toBe(33);
    expect(summary.protectedOrderValueUsd).toBe(255);
  });
});
