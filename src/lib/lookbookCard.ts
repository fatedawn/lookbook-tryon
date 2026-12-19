import type { SavedLook } from "./storage";
import { getOccasionLabel } from "./stylist";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Unable to load image for export: ${src}`));
    img.src = src;
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (img.naturalWidth - sw) / 2;
  const sy = (img.naturalHeight - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/**
 * Generates an editorial 1200x1500 PNG Lookbook Card with the virtual try-on result,
 * garment thumbnail, styling score, and return-reduction CO2 badge.
 */
export async function exportLookbookCard(look: SavedLook): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1500;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  ctx.fillStyle = "#FAFAF9";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top editorial masthead
  ctx.fillStyle = "#1C1917";
  ctx.font = "600 36px Georgia, serif";
  ctx.fillText("LOOKBOOK ATELIER", 64, 84);
  ctx.fillStyle = "#A16207";
  ctx.font = "600 18px sans-serif";
  ctx.fillText("VIRTUAL FITTING ROOM · POWERED BY CLOTHSY AI", 64, 114);

  // Main portrait frame
  const [resultImg, garmentImg] = await Promise.all([
    loadImage(look.resultImageUrl),
    loadImage(look.garmentImageUrl),
  ]);

  ctx.save();
  ctx.beginPath();
  ctx.rect(64, 150, 740, 1020);
  ctx.clip();
  drawCover(ctx, resultImg, 64, 150, 740, 1020);
  ctx.restore();

  ctx.strokeStyle = "#D6D3D1";
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 150, 740, 1020);

  // Right-side editorial specification panel
  ctx.save();
  ctx.beginPath();
  ctx.rect(840, 150, 296, 380);
  ctx.clip();
  drawCover(ctx, garmentImg, 840, 150, 296, 380);
  ctx.restore();
  ctx.strokeRect(840, 150, 296, 380);

  ctx.fillStyle = "#57534E";
  ctx.font = "600 15px sans-serif";
  ctx.fillText(look.garmentDesigner.toUpperCase(), 840, 575);

  ctx.fillStyle = "#0C0A09";
  ctx.font = "600 28px Georgia, serif";
  ctx.fillText(look.garmentName.slice(0, 24), 840, 616);

  ctx.fillStyle = "#A16207";
  ctx.font = "600 22px sans-serif";
  ctx.fillText(`$${look.garmentPriceUsd} USD`, 840, 654);

  // Score tile
  ctx.fillStyle = "#1C1917";
  ctx.fillRect(840, 690, 296, 150);
  ctx.fillStyle = "#E7E5E4";
  ctx.font = "500 14px sans-serif";
  ctx.fillText("ATELIER STYLING SCORE", 864, 728);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "600 58px Georgia, serif";
  ctx.fillText(`${look.scorecard.overallScore}`, 864, 796);
  ctx.fillStyle = "#D6D3D1";
  ctx.font = "500 18px sans-serif";
  ctx.fillText("/ 100", 942, 796);
  ctx.fillText(`Fit Confidence ${look.scorecard.fitConfidencePct}%`, 864, 824);

  // Sustainability badge
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(840, 868, 296, 170);
  ctx.strokeStyle = "#D6D3D1";
  ctx.strokeRect(840, 868, 296, 170);
  ctx.fillStyle = "#A16207";
  ctx.font = "700 14px sans-serif";
  ctx.fillText("RETAIL SUSTAINABILITY IMPACT", 860, 904);
  ctx.fillStyle = "#1C1917";
  ctx.font = "600 26px Georgia, serif";
  ctx.fillText(`-${look.scorecard.returnReductionPct}% Return Risk`, 860, 948);
  ctx.fillStyle = "#44403C";
  ctx.font = "500 16px sans-serif";
  ctx.fillText(`Est. ${look.scorecard.co2SavedKg} kg CO2e saved`, 860, 984);
  ctx.fillText(getOccasionLabel(look.occasion), 860, 1016);

  // Footer caption
  ctx.fillStyle = "#1C1917";
  ctx.font = "600 22px Georgia, serif";
  ctx.fillText(look.scorecard.headline, 64, 1230);
  ctx.fillStyle = "#57534E";
  ctx.font = "400 17px sans-serif";
  ctx.fillText(look.scorecard.critique.slice(0, 98), 64, 1266);
  ctx.fillText(look.scorecard.critique.slice(98, 196), 64, 1296);

  ctx.fillStyle = "#78716C";
  ctx.font = "500 14px sans-serif";
  ctx.fillText(
    `Mode: ${look.mode === "live" ? "Clothsy AI Live Try-On" : "Atelier Preview Sandbox"} · Consent & 18+ Verified · lookbook-tryon`,
    64,
    1440,
  );

  return canvas.toDataURL("image/png");
}
