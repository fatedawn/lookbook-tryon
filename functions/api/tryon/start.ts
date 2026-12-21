interface Env {
  CLOTHSY_API_KEY?: string;
  CLOTHSY_API_BASE?: string;
}

const DEFAULT_BASE = "https://api.clothsyai.fabricvton.com/api/v1";

interface StartBody {
  personImage?: string;
  garmentImage?: string;
  title?: string;
  idempotencyKey?: string;
  sync?: boolean;
  consent?: {
    consent?: boolean;
    adultConfirmed?: boolean;
    responsibleUseAgreed?: boolean;
  };
}

function isFileId(v: string): boolean {
  return /^img_[a-zA-Z0-9._-]+$/.test(v.trim());
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body = (await request.json()) as StartBody;
    const c = body.consent;
    if (!c || c.consent !== true || c.adultConfirmed !== true || c.responsibleUseAgreed !== true) {
      return Response.json(
        {
          error:
            "Responsible AI Policy: explicit photo-owner consent, 18+ adult confirmation, and responsible use attestation are required.",
        },
        { status: 400 },
      );
    }
    if (!body.personImage || !body.garmentImage) {
      return Response.json(
        { error: "Both personImage and garmentImage are required." },
        { status: 400 },
      );
    }

    const apiKey = env.CLOTHSY_API_KEY?.trim();
    const baseUrl = (env.CLOTHSY_API_BASE || DEFAULT_BASE).replace(/\/+$/, "");

    if (!apiKey) {
      const now = Date.now();
      const jobId = `tryon_sbx_${now}`;
      return Response.json(
        {
          id: jobId,
          status: body.sync ? "success" : "pending",
          mode: "sandbox",
          resultUrl: body.sync ? body.personImage : undefined,
          createdAt: new Date(now).toISOString(),
          endpointUsed: body.sync ? "SANDBOX POST /api/v1/tryons/sync" : "SANDBOX POST /api/v1/tryons",
        },
        { status: body.sync ? 200 : 202 },
      );
    }

    const endpoint = body.sync ? "/tryons/sync" : "/tryons";
    const personField = isFileId(body.personImage)
      ? { personImageId: body.personImage }
      : { personImageUrl: body.personImage };
    const garmentField = isFileId(body.garmentImage)
      ? { garmentImageId: body.garmentImage }
      : { garmentImageUrl: body.garmentImage };
    const idempotencyKey = (body.idempotencyKey || `lb_${crypto.randomUUID()}`).slice(0, 128);
    const title = body.title ? body.title.trim().slice(0, 120) : undefined;

    const started = Date.now();
    const upstream = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({
        ...personField,
        ...garmentField,
        ...(title ? { title } : {}),
        consent: true,
      }),
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      return Response.json(
        { error: `Clothsy ${endpoint} failed (${upstream.status}): ${detail.slice(0, 220)}` },
        { status: upstream.status >= 400 && upstream.status < 500 ? 400 : 502 },
      );
    }

    const data = (await upstream.json()) as {
      id?: string;
      status?: string;
      resultUrl?: string;
      error?: string;
    };

    return Response.json(
      {
        id: data.id || `tryon_${Date.now()}`,
        status: data.status || (data.resultUrl ? "success" : "pending"),
        mode: "live",
        resultUrl: data.resultUrl,
        error: data.error,
        createdAt: new Date().toISOString(),
        elapsedMs: Date.now() - started,
        endpointUsed: `POST ${baseUrl}${endpoint}`,
      },
      { status: body.sync ? 200 : 202 },
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to start try-on." },
      { status: 500 },
    );
  }
};
