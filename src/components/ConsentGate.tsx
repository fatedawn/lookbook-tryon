import React from "react";
import type { TryOnConsentPayload } from "../lib/clothsy";
import { ShieldCheckIcon } from "./Icons";

interface ConsentGateProps {
  value: TryOnConsentPayload;
  onChange: (next: TryOnConsentPayload) => void;
}

export const ConsentGate: React.FC<ConsentGateProps> = ({ value, onChange }) => {
  const allChecked =
    value.consent && value.adultConfirmed && value.responsibleUseAgreed;

  return (
    <section
      aria-label="Responsible AI and Consent Verification"
      className="atelier-card rounded-xl p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#1C1917] text-white shrink-0">
            <ShieldCheckIcon className="w-4 h-4" />
          </span>
          <div>
            <h3 className="font-editorial text-lg font-semibold leading-tight text-[#0C0A09]">
              Responsible Try-On Attestation
            </h3>
            <p className="text-xs text-[#57534E]">
              Enforced client-side and server-side on every Clothsy AI request
            </p>
          </div>
        </div>
        <span
          className={`text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
            allChecked
              ? "bg-[#1C1917] text-white border-[#1C1917]"
              : "bg-[#F5F5F4] text-[#57534E] border-[#D6D3D1]"
          }`}
        >
          {allChecked ? "Verified" : "Required"}
        </span>
      </div>

      <div className="space-y-2.5 text-xs text-[#44403C]">
        <label className="flex items-start gap-2.5 cursor-pointer py-1">
          <input
            type="checkbox"
            checked={value.consent}
            onChange={(e) => onChange({ ...value, consent: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-[#A8A29E] accent-[#1C1917]"
          />
          <span>
            <strong className="text-[#0C0A09]">Explicit Subject Consent:</strong>{" "}
            This photo is my own, a synthetic editorial model, or I hold explicit consent from the person shown.
          </span>
        </label>

        <label className="flex items-start gap-2.5 cursor-pointer py-1">
          <input
            type="checkbox"
            checked={value.adultConfirmed}
            onChange={(e) =>
              onChange({ ...value, adultConfirmed: e.target.checked })
            }
            className="mt-0.5 h-4 w-4 rounded border-[#A8A29E] accent-[#1C1917]"
          />
          <span>
            <strong className="text-[#0C0A09]">Adult Subject Only (18+):</strong>{" "}
            I confirm no minors appear in the uploaded or selected portrait.
          </span>
        </label>

        <label className="flex items-start gap-2.5 cursor-pointer py-1">
          <input
            type="checkbox"
            checked={value.responsibleUseAgreed}
            onChange={(e) =>
              onChange({ ...value, responsibleUseAgreed: e.target.checked })
            }
            className="mt-0.5 h-4 w-4 rounded border-[#A8A29E] accent-[#1C1917]"
          />
          <span>
            <strong className="text-[#0C0A09]">Ethical Fashion Use:</strong>{" "}
            Try-on results are for personal styling &amp; retail fit preview only (no deceptive or explicit use; Clothsy assets auto-expire after 24h).
          </span>
        </label>
      </div>
    </section>
  );
};
