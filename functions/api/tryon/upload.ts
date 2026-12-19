interface Env {
  CLOTHSY_API_KEY?: string;
  CLOTHSY_API_BASE?: string;
}

const DEFAULT_BASE = "https://api.clothsyai.fabricvton.com/api/v1";
const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return Response.json({ error: "Missing multipart image field 'file'." }, { status: 400 });
    }
    const mime = (file.type || "image/jpeg").toLowerCase();
    if (!ALLOWED.has(mime)) {
      return Response.json(
        { error: `Unsupported image type "${mime}". Use JPEG, PNG, or WebP.` },
        { status: 400 },
      );
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return Response.json(
        { error: `Image exceeds 4 MB Clothsy limit (${(file.size / 1048576).toFixed(2)} MB).` },
        { status: 400 },
      );
    }

    const apiKey = env.CLOTHSY_API_KEY?.trim();
    const baseUrl = (env.CLOTHSY_API_BASE || DEFAULT_BASE).replace(/\/+$/, "");

    if (!apiKey) {
      return Response.json({
        id: `img_sbx_${Date.now().toString(36)}`,
        mode: "sandbox",
        expiresInHours: 24,
        endpointUsed: "SANDBOX POST /api/v1/images",
      });
    }

    const forward = new FormData();
    forward.append("file", file, file.name || "upload.jpg");

    const upstream = await fetch(`${baseUrl}/images`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: forward,
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      return Response.json(
        { error: `Clothsy /images failed (${upstream.status}): ${detail.slice(0, 220)}` },
        { status: upstream.status >= 400 && upstream.status < 500 ? 400 : 502 },
      );
    }

    const payload = (await upstream.json()) as { id?: string };
    return Response.json({
      id: payload.id,
      mode: "live",
      expiresInHours: 24,
      endpointUsed: `POST ${baseUrl}/images`,
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Upload failed." },
      { status: 500 },
    );
  }
};
