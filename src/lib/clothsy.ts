export const CLOTHSY_DEFAULT_BASE = "https://api.clothsyai.fabricvton.com/api/v1";
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB Clothsy limit
export const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png"]);

export type TryOnExecutionMode = "live" | "sandbox";
export type TryOnJobStatus = "pending" | "processing" | "success" | "failed";

export interface ClothsyUploadResult {
  id: string;
  mode: TryOnExecutionMode;
  expiresAt?: string;
  expiresInHours: number;
}

export interface ClothsyAccountInfo {
  credits: number;
  scope: "account" | "key";
}

export interface TryOnConsentPayload {
  consent: boolean;
  adultConfirmed: boolean;
  responsibleUseAgreed: boolean;
}

export interface TryOnStartRequest {
  personImage: string;
  garmentImage: string;
  title?: string;
  idempotencyKey?: string;
  sync?: boolean;
  consent: TryOnConsentPayload;
}

export interface TryOnJobResponse {
  id: string;
  status: TryOnJobStatus;
  mode: TryOnExecutionMode;
  resultUrl?: string;
  error?: string;
  createdAt: string;
  elapsedMs?: number;
  endpointUsed: string;
  creditsRefunded?: boolean;
}

export interface ValidationResult {
  ok: boolean;
  error?: string;
}

export function validateConsent(consent: Partial<TryOnConsentPayload> | undefined): ValidationResult {
  if (!consent || consent.consent !== true) {
    return {
      ok: false,
      error: "Explicit consent from the photographed individual is required before generating a try-on.",
    };
  }
  if (consent.adultConfirmed !== true) {
    return {
      ok: false,
      error: "Responsible AI policy requires confirming that the subject is an adult (18+) and not a minor.",
    };
  }
  if (consent.responsibleUseAgreed !== true) {
    return {
      ok: false,
      error: "Please confirm responsible non-deceptive fashion use before continuing.",
    };
  }
  return { ok: true };
}

export function validateImageUpload(mimeType: string, sizeBytes: number): ValidationResult {
  if (!ALLOWED_IMAGE_MIME.has(mimeType.toLowerCase())) {
    return {
      ok: false,
      error: `Unsupported image format "${mimeType}". Clothsy AI accepts JPEG or PNG.`,
    };
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: `Image size (${(sizeBytes / (1024 * 1024)).toFixed(2)} MB) exceeds the 4 MB Clothsy API limit.`,
    };
  }
  return { ok: true };
}

export function isClothsyFileId(value: string): boolean {
  return /^img_[a-zA-Z0-9._-]+$/.test(value.trim());
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `lb_${crypto.randomUUID()}`;
  }
  return `lb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function isValidImageReference(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  if (isClothsyFileId(v)) return true;
  if (v.startsWith("https://") || v.startsWith("http://") || v.startsWith("/studio/")) return true;
  if (v.startsWith("data:image/")) return true;
  return false;
}

export interface ClothsyClientOptions {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Pure server-side Clothsy AI (FabricVTON) HTTP client.
 * Must ONLY be instantiated inside server routes / Cloudflare Pages Functions.
 */
export class ClothsyClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: ClothsyClientOptions) {
    if (!opts.apiKey || !opts.apiKey.trim()) {
      throw new Error("CLOTHSY_API_KEY is required to initialize live ClothsyClient.");
    }
    this.apiKey = opts.apiKey.trim();
    this.baseUrl = (opts.baseUrl || CLOTHSY_DEFAULT_BASE).replace(/\/+$/, "");
    this.fetchImpl = opts.fetchImpl || fetch;
  }

  private authHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      ...(extra || {}),
    };
  }

  async getAccountCredits(): Promise<ClothsyAccountInfo> {
    const res = await this.fetchImpl(`${this.baseUrl}/account`, {
      method: "GET",
      headers: this.authHeaders(),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Clothsy GET /account failed (${res.status}): ${detail.slice(0, 200)}`);
    }
    const data = (await res.json()) as { credits?: number; scope?: "account" | "key" };
    return {
      credits: typeof data.credits === "number" ? data.credits : 0,
      scope: data.scope === "key" ? "key" : "account",
    };
  }

  async uploadImage(fileBlob: Blob, filename: string): Promise<ClothsyUploadResult> {
    const check = validateImageUpload(fileBlob.type || "image/jpeg", fileBlob.size);
    if (!check.ok) {
      throw new Error(check.error);
    }
    const form = new FormData();
    form.append("file", fileBlob, filename);

    const res = await this.fetchImpl(`${this.baseUrl}/images`, {
      method: "POST",
      headers: this.authHeaders(),
      body: form,
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Clothsy POST /images failed (${res.status}): ${detail.slice(0, 240)}`);
    }
    const data = (await res.json()) as { id?: string; expiresAt?: string };
    if (!data.id) {
      throw new Error("Clothsy POST /images returned no file id.");
    }
    return { id: data.id, mode: "live", expiresAt: data.expiresAt, expiresInHours: 24 };
  }

  async startTryOn(req: TryOnStartRequest): Promise<TryOnJobResponse> {
    const consentCheck = validateConsent(req.consent);
    if (!consentCheck.ok) {
      throw new Error(consentCheck.error);
    }
    if (!isValidImageReference(req.personImage) || !isValidImageReference(req.garmentImage)) {
      throw new Error("Both shopper photo and garment reference must be valid HTTPS URLs or Clothsy file IDs.");
    }

    const endpoint = req.sync ? "/tryons/sync" : "/tryons";
    const personField = isClothsyFileId(req.personImage)
      ? { personImageId: req.personImage }
      : { personImageUrl: req.personImage };
    const garmentField = isClothsyFileId(req.garmentImage)
      ? { garmentImageId: req.garmentImage }
      : { garmentImageUrl: req.garmentImage };
    const idempotencyKey = (req.idempotencyKey || generateIdempotencyKey()).slice(0, 128);
    const title = req.title ? req.title.trim().slice(0, 120) : undefined;

    const started = Date.now();
    const res = await this.fetchImpl(`${this.baseUrl}${endpoint}`, {
      method: "POST",
      headers: this.authHeaders({
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      }),
      body: JSON.stringify({
        ...personField,
        ...garmentField,
        ...(title ? { title } : {}),
        consent: true,
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Clothsy POST ${endpoint} failed (${res.status}): ${detail.slice(0, 240)}`);
    }

    const data = (await res.json()) as {
      id?: string;
      status?: TryOnJobStatus;
      resultUrl?: string;
      error?: string;
    };

    return {
      id: data.id || `tryon_${Date.now()}`,
      status: data.status || (data.resultUrl ? "success" : "pending"),
      mode: "live",
      resultUrl: data.resultUrl,
      error: data.error,
      createdAt: new Date().toISOString(),
      elapsedMs: Date.now() - started,
      endpointUsed: `POST ${this.baseUrl}${endpoint}`,
    };
  }

  async pollTryOn(id: string): Promise<TryOnJobResponse> {
    if (!id.trim()) {
      throw new Error("Try-on job id is required.");
    }
    const res = await this.fetchImpl(`${this.baseUrl}/tryons/${encodeURIComponent(id)}`, {
      method: "GET",
      headers: this.authHeaders(),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Clothsy GET /tryons/${id} failed (${res.status}): ${detail.slice(0, 240)}`);
    }
    const data = (await res.json()) as {
      id?: string;
      status?: TryOnJobStatus;
      resultUrl?: string;
      error?: string;
    };
    return {
      id: data.id || id,
      status: data.status || "pending",
      mode: "live",
      resultUrl: data.resultUrl,
      error: data.error,
      createdAt: new Date().toISOString(),
      endpointUsed: `GET ${this.baseUrl}/tryons/${id}`,
      creditsRefunded: data.status === "failed",
    };
  }
}
