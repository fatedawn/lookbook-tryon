import { describe, expect, it, vi } from "vitest";
import {
  ClothsyClient,
  MAX_UPLOAD_BYTES,
  isClothsyFileId,
  validateConsent,
  validateImageUpload,
} from "../src/lib/clothsy";

describe("Responsible AI Consent & Upload Validation", () => {
  it("rejects missing consent or unconfirmed adult status", () => {
    expect(validateConsent(undefined).ok).toBe(false);
    expect(
      validateConsent({
        consent: true,
        adultConfirmed: false,
        responsibleUseAgreed: true,
      }).ok,
    ).toBe(false);
    expect(
      validateConsent({
        consent: true,
        adultConfirmed: true,
        responsibleUseAgreed: false,
      }).ok,
    ).toBe(false);
    expect(
      validateConsent({
        consent: true,
        adultConfirmed: true,
        responsibleUseAgreed: true,
      }).ok,
    ).toBe(true);
  });

  it("enforces Clothsy 4MB and MIME image upload constraints", () => {
    expect(validateImageUpload("image/jpeg", 1024 * 500).ok).toBe(true);
    expect(validateImageUpload("image/png", MAX_UPLOAD_BYTES).ok).toBe(true);
    expect(validateImageUpload("image/jpeg", MAX_UPLOAD_BYTES + 1).ok).toBe(false);
    expect(validateImageUpload("application/pdf", 5000).ok).toBe(false);
  });

  it("recognizes Clothsy img_ file handles including JWT-style dots", () => {
    expect(isClothsyFileId("img_abc123_XYZ")).toBe(true);
    expect(
      isClothsyFileId(
        "img_eyJhIjoiYWNjXzlYcjJrVjRuIn0.Qm9H3xkV2tTnR7wLp0sY8cJd4fA6uZ1eNqWb5gXyKhM",
      ),
    ).toBe(true);
    expect(isClothsyFileId("https://uselookbook.com/templates/west/nyc.jpg")).toBe(false);
  });
});

describe("ClothsyClient Server-Side Integration", () => {
  it("reads account credit balance via GET /account", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ credits: 100, scope: "key" }),
    });
    const client = new ClothsyClient({
      apiKey: "clothsy_live_test_token",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    const acct = await client.getAccountCredits();
    expect(acct.credits).toBe(100);
    expect(acct.scope).toBe("key");
  });

  it("uploads image via POST /images with Bearer auth", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "img_live_987" }),
    });

    const client = new ClothsyClient({
      apiKey: "clothsy_live_test_token",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const blob = new Blob([new Uint8Array(128)], { type: "image/jpeg" });
    const uploaded = await client.uploadImage(blob, "portrait.jpg");
    expect(uploaded.id).toBe("img_live_987");
    expect(uploaded.mode).toBe("live");

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.clothsyai.fabricvton.com/api/v1/images");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer clothsy_live_test_token",
    );
  });

  it("starts async try-on with POST /tryons and polls GET /tryons/{id}", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 202,
        json: async () => ({ id: "tryon_42", status: "pending" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: "tryon_42",
          status: "success",
          resultUrl: "https://cdn.fabricvton.com/results/tryon_42.jpg",
        }),
      });

    const client = new ClothsyClient({
      apiKey: "clothsy_live_test_token",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const started = await client.startTryOn({
      personImage: "img_person_1.sig",
      garmentImage: "https://images.unsplash.com/photo-1591047139829-d91aecb6caea",
      title: "Terracotta Satin Bomber",
      idempotencyKey: "req-test-12345678",
      sync: false,
      consent: {
        consent: true,
        adultConfirmed: true,
        responsibleUseAgreed: true,
      },
    });
    expect(started.id).toBe("tryon_42");
    expect(started.status).toBe("pending");

    const headersSent = mockFetch.mock.calls[0][1].headers as Record<string, string>;
    expect(headersSent["Idempotency-Key"]).toBe("req-test-12345678");
    const bodySent = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(bodySent.personImageId).toBe("img_person_1.sig");
    expect(bodySent.garmentImageUrl).toContain("unsplash.com");
    expect(bodySent.title).toBe("Terracotta Satin Bomber");
    expect(bodySent.consent).toBe(true);

    const polled = await client.pollTryOn("tryon_42");
    expect(polled.status).toBe("success");
    expect(polled.resultUrl).toBe("https://cdn.fabricvton.com/results/tryon_42.jpg");
  });

  it("supports single-shot POST /tryons/sync and blocks unconsented calls", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        id: "tryon_sync_7",
        status: "success",
        resultUrl: "https://cdn.fabricvton.com/results/sync_7.jpg",
      }),
    });

    const client = new ClothsyClient({
      apiKey: "clothsy_live_test_token",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await expect(
      client.startTryOn({
        personImage: "https://uselookbook.com/templates/west/nyc.jpg",
        garmentImage: "https://images.unsplash.com/photo-1551028719-00167b16eac5",
        sync: true,
        consent: {
          consent: true,
          adultConfirmed: false,
          responsibleUseAgreed: true,
        },
      }),
    ).rejects.toThrow(/adult/i);

    const syncRes = await client.startTryOn({
      personImage: "https://uselookbook.com/templates/west/nyc.jpg",
      garmentImage: "https://images.unsplash.com/photo-1551028719-00167b16eac5",
      sync: true,
      consent: {
        consent: true,
        adultConfirmed: true,
        responsibleUseAgreed: true,
      },
    });
    expect(syncRes.endpointUsed).toContain("/tryons/sync");
    expect(syncRes.status).toBe("success");
  });
});
