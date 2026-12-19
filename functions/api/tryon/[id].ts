interface Env {
  CLOTHSY_API_KEY?: string;
  CLOTHSY_API_BASE?: string;
}

const DEFAULT_BASE = "https://api.clothsyai.fabricvton.com/api/v1";

export const onRequestGet: PagesFunction<Env> = async ({ params, request, env }) => {
  const id = String(params.id || "").trim();
  if (!id) {
    return Response.json({ error: "Missing try-on job id." }, { status: 400 });
  }

  if (id.startsWith("tryon_sbx_")) {
    const createdMs = Number(id.replace("tryon_sbx_", "")) || Date.now();
    const elapsed = Math.max(0, Date.now() - createdMs);
    const url = new URL(request.url);
    const fallbackUrl = url.searchParams.get("fallback") || "/studio/models/model-editorial-nyc.jpg";
    const status = elapsed < 800 ? "pending" : elapsed < 1700 ? "processing" : "success";
    return Response.json({
      id,
      status,
      mode: "sandbox",
      resultUrl: status === "success" ? fallbackUrl : undefined,
      createdAt: new Date(createdMs).toISOString(),
      elapsedMs: elapsed,
      endpointUsed: `SANDBOX GET /api/v1/tryons/${id}`,
    });
  }

  const apiKey = env.CLOTHSY_API_KEY?.trim();
  if (!apiKey) {
    return Response.json(
      { error: "Server missing CLOTHSY_API_KEY to poll live Clothsy job." },
      { status: 503 },
    );
  }

  const baseUrl = (env.CLOTHSY_API_BASE || DEFAULT_BASE).replace(/\/+$/, "");
  const upstream = await fetch(`${baseUrl}/tryons/${encodeURIComponent(id)}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${apiKey}` },
  });

  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => "");
    return Response.json(
      { error: `Clothsy GET /tryons/${id} failed (${upstream.status}): ${detail.slice(0, 220)}` },
      { status: upstream.status >= 400 && upstream.status < 500 ? 400 : 502 },
    );
  }

  const data = (await upstream.json()) as {
    id?: string;
    status?: string;
    resultUrl?: string;
    error?: string;
  };

  return Response.json({
    id: data.id || id,
    status: data.status || "pending",
    mode: "live",
    resultUrl: data.resultUrl,
    error: data.error,
    createdAt: new Date().toISOString(),
    endpointUsed: `GET ${baseUrl}/tryons/${id}`,
    creditsRefunded: data.status === "failed",
  });
};
