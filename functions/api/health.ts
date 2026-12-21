interface Env {
  CLOTHSY_API_KEY?: string;
  CLOTHSY_API_BASE?: string;
  GEMINI_API_KEY?: string;
}

const DEFAULT_BASE = "https://api.clothsyai.fabricvton.com/api/v1";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const apiKey = env.CLOTHSY_API_KEY?.trim() || "";
  const hasKey = apiKey.length > 8;
  const clothsyBase = (env.CLOTHSY_API_BASE || DEFAULT_BASE).replace(/\/+$/, "");
  const geminiEnabled = Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 8);

  let credits: number | null = null;
  let creditScope: string | null = null;
  if (hasKey) {
    try {
      const acctRes = await fetch(`${clothsyBase}/account`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (acctRes.ok) {
        const acct = (await acctRes.json()) as { credits?: number; scope?: string };
        credits = typeof acct.credits === "number" ? acct.credits : null;
        creditScope = acct.scope || null;
      }
    } catch {
      // Non-fatal: health endpoint remains responsive even if account check times out
    }
  }

  return Response.json(
    {
      ok: true,
      service: "lookbook-tryon",
      mode: hasKey ? "live" : "sandbox",
      clothsyBase,
      credits,
      creditScope,
      geminiEnabled,
      limits: {
        maxUploadBytes: 4 * 1024 * 1024,
        allowedMimeTypes: ["image/jpeg", "image/png"],
        consentRequired: true,
        adultOnly: true,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
};
