/**
 * Local Node.js API server mirroring Cloudflare Pages Functions (/functions/api/*)
 * Keeps CLOTHSY_API_KEY and GEMINI_API_KEY strictly server-side during local development.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

// Load optional .env file without external dependency
function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile();

const PORT = Number(process.env.API_PORT || 8788);
const CLOTHSY_BASE = (
  process.env.CLOTHSY_API_BASE || "https://api.clothsyai.fabricvton.com/api/v1"
).replace(/\/+$/, "");

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}

function readRawBody(req, limitBytes = 6 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error("Request payload exceeds limit."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function isFileId(v) {
  return /^img_[a-zA-Z0-9._-]+$/.test(String(v || "").trim());
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
    const apiKey = (process.env.CLOTHSY_API_KEY || "").trim();
    const hasLiveKey = apiKey.length > 8 && !apiKey.includes("your_key_here");

    if (req.method === "GET" && url.pathname === "/api/health") {
      let credits = null;
      let creditScope = null;
      if (hasLiveKey) {
        try {
          const acctRes = await fetch(`${CLOTHSY_BASE}/account`, {
            headers: { Authorization: `Bearer ${apiKey}` },
          });
          if (acctRes.ok) {
            const acct = await acctRes.json();
            credits = typeof acct.credits === "number" ? acct.credits : null;
            creditScope = acct.scope || null;
          }
        } catch {
          // Non-fatal
        }
      }
      return sendJson(res, 200, {
        ok: true,
        service: "lookbook-tryon-local",
        mode: hasLiveKey ? "live" : "sandbox",
        clothsyBase: CLOTHSY_BASE,
        credits,
        creditScope,
        geminiEnabled: Boolean((process.env.GEMINI_API_KEY || "").trim().length > 8),
        limits: {
          maxUploadBytes: 4 * 1024 * 1024,
          allowedMimeTypes: ["image/jpeg", "image/png"],
          consentRequired: true,
          adultOnly: true,
        },
      });
    }

    if (req.method === "POST" && url.pathname === "/api/tryon/upload") {
      const contentType = req.headers["content-type"] || "";
      const raw = await readRawBody(req, 5 * 1024 * 1024);
      if (raw.length > 4.5 * 1024 * 1024) {
        return sendJson(res, 400, { error: "Uploaded image exceeds Clothsy 4 MB limit." });
      }
      if (!hasLiveKey) {
        return sendJson(res, 200, {
          id: `img_sbx_${Date.now().toString(36)}`,
          mode: "sandbox",
          expiresInHours: 24,
          endpointUsed: "SANDBOX POST /api/v1/images",
        });
      }
      const upstream = await fetch(`${CLOTHSY_BASE}/images`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": contentType,
        },
        body: raw,
      });
      if (!upstream.ok) {
        const detail = await upstream.text().catch(() => "");
        return sendJson(res, 502, {
          error: `Clothsy /images failed (${upstream.status}): ${detail.slice(0, 220)}`,
        });
      }
      const data = await upstream.json();
      return sendJson(res, 200, {
        id: data.id,
        mode: "live",
        expiresInHours: 24,
        endpointUsed: `POST ${CLOTHSY_BASE}/images`,
      });
    }

    if (req.method === "POST" && url.pathname === "/api/tryon/start") {
      const raw = await readRawBody(req);
      const body = JSON.parse(raw.toString("utf8") || "{}");
      const c = body.consent;
      if (!c || c.consent !== true || c.adultConfirmed !== true || c.responsibleUseAgreed !== true) {
        return sendJson(res, 400, {
          error:
            "Responsible AI Policy: explicit photo-owner consent, 18+ adult confirmation, and responsible use attestation are required.",
        });
      }
      if (!body.personImage || !body.garmentImage) {
        return sendJson(res, 400, { error: "Both personImage and garmentImage are required." });
      }

      if (!hasLiveKey) {
        const now = Date.now();
        return sendJson(res, body.sync ? 200 : 202, {
          id: `tryon_sbx_${now}`,
          status: body.sync ? "success" : "pending",
          mode: "sandbox",
          resultUrl: body.sync ? body.personImage : undefined,
          createdAt: new Date(now).toISOString(),
          endpointUsed: body.sync
            ? "SANDBOX POST /api/v1/tryons/sync"
            : "SANDBOX POST /api/v1/tryons",
        });
      }

      const endpoint = body.sync ? "/tryons/sync" : "/tryons";
      const personField = isFileId(body.personImage)
        ? { personImageId: body.personImage }
        : { personImageUrl: body.personImage };
      const garmentField = isFileId(body.garmentImage)
        ? { garmentImageId: body.garmentImage }
        : { garmentImageUrl: body.garmentImage };
      const idempotencyKey = String(
        body.idempotencyKey || `lb_${crypto.randomUUID()}`,
      ).slice(0, 128);
      const title = body.title ? String(body.title).trim().slice(0, 120) : undefined;

      const started = Date.now();
      const requestPayload = JSON.stringify({
        ...personField,
        ...garmentField,
        ...(title ? { title } : {}),
        consent: true,
      });
      let upstream = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        upstream = await fetch(`${CLOTHSY_BASE}${endpoint}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          body: requestPayload,
        });
        if (upstream.ok || (upstream.status !== 502 && upstream.status !== 503)) {
          break;
        }
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        }
      }
      if (!upstream || !upstream.ok) {
        const status = upstream ? upstream.status : 502;
        const detail = upstream ? await upstream.text().catch(() => "") : "Upstream unreachable";
        return sendJson(res, status >= 400 && status < 500 ? 400 : 502, {
          error: `Clothsy ${endpoint} failed (${status}): ${detail.slice(0, 220)}`,
        });
      }
      const data = await upstream.json();
      return sendJson(res, body.sync ? 200 : 202, {
        id: data.id || `tryon_${Date.now()}`,
        status: data.status || (data.resultUrl ? "success" : "pending"),
        mode: "live",
        resultUrl: data.resultUrl,
        error: data.error,
        createdAt: new Date().toISOString(),
        elapsedMs: Date.now() - started,
        endpointUsed: `POST ${CLOTHSY_BASE}${endpoint}`,
      });
    }

    if (req.method === "GET" && url.pathname.startsWith("/api/tryon/")) {
      const id = decodeURIComponent(url.pathname.slice("/api/tryon/".length));
      if (id.startsWith("tryon_sbx_")) {
        const createdMs = Number(id.replace("tryon_sbx_", "")) || Date.now();
        const elapsed = Math.max(0, Date.now() - createdMs);
        const fallbackUrl =
          url.searchParams.get("fallback") || "/studio/models/model-editorial-nyc.jpg";
        const status = elapsed < 800 ? "pending" : elapsed < 1700 ? "processing" : "success";
        return sendJson(res, 200, {
          id,
          status,
          mode: "sandbox",
          resultUrl: status === "success" ? fallbackUrl : undefined,
          createdAt: new Date(createdMs).toISOString(),
          elapsedMs: elapsed,
          endpointUsed: `SANDBOX GET /api/v1/tryons/${id}`,
        });
      }

      if (!hasLiveKey) {
        return sendJson(res, 503, { error: "CLOTHSY_API_KEY not configured on local server." });
      }
      const upstream = await fetch(`${CLOTHSY_BASE}/tryons/${encodeURIComponent(id)}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!upstream.ok) {
        const detail = await upstream.text().catch(() => "");
        return sendJson(res, 502, {
          error: `Clothsy GET /tryons/${id} failed (${upstream.status}): ${detail.slice(0, 220)}`,
        });
      }
      const data = await upstream.json();
      return sendJson(res, 200, {
        id: data.id || id,
        status: data.status || "pending",
        mode: "live",
        resultUrl: data.resultUrl,
        error: data.error,
        createdAt: new Date().toISOString(),
        endpointUsed: `GET ${CLOTHSY_BASE}/tryons/${id}`,
        creditsRefunded: data.status === "failed",
      });
    }

    return sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    return sendJson(res, 500, {
      error: err instanceof Error ? err.message : "Internal server error",
    });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[lookbook-tryon api] listening on http://127.0.0.1:${PORT}`);
});
