# Lookbook Atelier — AI Virtual Fitting Room & Sustainability Stylist

> Built for **HackTheFashion Global '26** (FabricVTON / Clothsy AI) — transforming single-shot virtual try-on into a complete editorial fitting room, multi-garment capsule composer, and return-reduction styling suite.

## Why Lookbook Atelier?

Online fashion suffers a **~24% average return rate**, costing retailers billions in reverse logistics and generating avoidable parcel CO2 emissions. Most virtual try-on demos are thin wrappers around a single upload button. **Lookbook Atelier** delivers the complete shopper & stylist decision workflow:

1. **Full Clothsy AI (FabricVTON) Server-Side Pipeline** — Integrates `POST /api/v1/images`, `POST /api/v1/tryons` (async polling via `GET /api/v1/tryons/{id}`), and `POST /api/v1/tryons/sync` behind Cloudflare Pages Functions (`functions/api/*`) and a matching local Node.js proxy (`server/dev-api.mjs`). **`CLOTHSY_API_KEY` never touches browser bundles.**
2. **Responsible AI & 18+ Consent Gate** — Enforces explicit photo-owner consent, adult-only (18+) verification, and ethical fashion use **both in the UI and on the server API** (returning `HTTP 400` if omitted), plus Clothsy's 4 MB / JPEG-PNG-WebP hygiene checks.
3. **Multi-Garment Capsule Fitting Queue** — Shoppers queue up to 3 curated garments (or upload their own boutique garment) to test a capsule wardrobe in sequence and save every look to their persistent **Fitting Room Closet**.
4. **Interactive Split-Curtain Mirror & Detail Loupe** — Drag or keyboard-navigate (`ArrowLeft` / `ArrowRight`) between Original Portrait and Clothsy AI Virtual Drape, zoom for fabric detail, and download a **1200×1500 Editorial Lookbook Card PNG**.
5. **AI Stylist Scorecard & Retail Return-Reduction Telemetry** — Evaluates color undertone harmony, occasion alignment, capsule pairings, projected fit confidence, return-rate drop, and estimated **kg CO2e saved** per checkout decision.
6. **Transparent Pipeline Telemetry + Graceful Sandbox Mode** — Inspect live HTTP lifecycle traces (`POST /images -> POST /tryons -> GET /tryons/{id}`) in real time. Runs in **Clothsy AI Live Mode** as soon as `CLOTHSY_API_KEY` is configured on the server, and falls back transparently to **Atelier Preview Sandbox** for frictionless local evaluation.

## Architecture

```mermaid
flowchart LR
  UI["React 19 Editorial Atelier UI\n(Consent Gate · Capsule Queue · Before/After Mirror)"]
  API["Server Proxy\n(Cloudflare Pages Functions / Local Node API)\nHolds CLOTHSY_API_KEY securely"]
  CLOTHSY["Clothsy AI (FabricVTON)\nPOST /images · POST /tryons · GET /tryons/{id}"]
  STYLIST["Atelier Stylist & Sustainability Engine\n(Harmony · Occasion · Return-Risk & CO2e)"]
  CLOSET["Fitting Room Closet & PNG Lookbook Card Export"]

  UI -->|"1. Multipart <=4MB + 18+ Consent"| API
  API -->|"Bearer clothsy_live_..."| CLOTHSY
  CLOTHSY -->|"202 Pending -> 200 resultUrl"| API
  API -->|"Polled Result + Telemetry"| UI
  UI --> STYLIST
  UI --> CLOSET
```

## Quick Start

```bash
git clone https://github.com/fatedawn/lookbook-tryon.git
cd lookbook-tryon
npm install
cp .env.example .env
# Add your server-side CLOTHSY_API_KEY in .env (optional: leave blank for Preview Sandbox mode)
npm run dev
```

Open `http://localhost:5179`. The Vite frontend proxies `/api/*` to the local Node server (`http://127.0.0.1:8788`), keeping your Clothsy Bearer key completely isolated from browser code.

## Verification & Testing

```bash
npm run typecheck   # Strict TypeScript check
npm test            # Vitest unit tests (Clothsy client, consent guard, stylist & sustainability metrics)
npm run build       # Production bundle
```

## Cloudflare Pages Deployment

```bash
npm run build
npx wrangler pages deploy dist --project-name lookbook-tryon
# Set server secret in Cloudflare Pages dashboard / CLI:
# npx wrangler pages secret put CLOTHSY_API_KEY --project-name lookbook-tryon
```

## License

MIT — see [LICENSE](./LICENSE).
