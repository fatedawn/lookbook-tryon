interface Env {
  CLOTHSY_API_KEY?: string;
  CLOTHSY_API_BASE?: string;
  GEMINI_API_KEY?: string;
}

const DEFAULT_BASE = "https://api.clothsyai.fabricvton.com/api/v1";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const hasKey = Boolean(env.CLOTHSY_API_KEY && env.CLOTHSY_API_KEY.trim().length > 8);
  const geminiEnabled = Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 8);
  return Response.json(
    {
      ok: true,
      service: "lookbook-tryon",
      mode: hasKey ? "live" : "sandbox",
      clothsyBase: (env.CLOTHSY_API_BASE || DEFAULT_BASE).replace(/\/+$/, ""),
      geminiEnabled,
      limits: {
        maxUploadBytes: 4 * 1024 * 1024,
        allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
        consentRequired: true,
        adultOnly: true,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
};
