"use client";

import { AlertTriangle, ArrowRight, CheckCircle2, Link2, ShieldCheck } from "lucide-react";
import type { CandidateProfile, ParseDiagnostics } from "@/lib/schemas";
import { STAGE_THEMES } from "@/lib/stageThemes";
import { cn } from "@/lib/utils";

interface ParseDiagnosticsProps {
  sourceMarkdown: string;
  diagnostics: ParseDiagnostics | null | undefined;
  profile: CandidateProfile | null | undefined;
  onContinue: () => void;
}

const TIER_LABEL: Record<string, string> = {
  tier1_pymupdf: "Standard text scan · PyMuPDF",
  tier1_docx: "Standard text scan · DOCX XML",
  tier2_vlm: "Enhanced visual scan · VLM API",
  tier3_local_ocr: "Local OCR benchmark adapter",
};

export function ParseDiagnostics({
  sourceMarkdown,
  diagnostics,
  profile,
  onContinue,
}: ParseDiagnosticsProps) {
  const theme = STAGE_THEMES[2];
  const passed = diagnostics?.quality_passed ?? true;
  const contactCount = profile
    ? Object.values(profile.contact).filter((v) => typeof v === "string" && v.trim().length > 0)
        .length
    : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className={cn("text-[11px] font-mono uppercase tracking-wider font-bold mb-1", theme.eyebrowClass)}>
            02 / Multi-Tier Parser &amp; Quality Gate
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-ink">Parse Diagnostics</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Inspect extracted text anchors and quality-gate checks before verifying your Master
            Profile.
          </p>
        </div>
        <button
          type="button"
          onClick={onContinue}
          className={cn(
            "min-h-10 py-2 px-5 rounded-lg text-sm font-display font-bold inline-flex items-center justify-center gap-2 self-start md:self-auto whitespace-nowrap shrink-0",
            theme.btnClass
          )}
        >
          Verify Master Profile
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Source document with [P#:L#] grounding anchors */}
        <section className="lg:col-span-6 bg-surface border border-hairline rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-hairline">
            <h2 className="text-sm font-semibold text-ink">Extracted Source Text</h2>
            <span className="text-[11px] font-mono text-ink-muted">
              {diagnostics?.page_count ?? 1} page(s) · {diagnostics?.latency_ms ?? 0} ms
            </span>
          </div>
          <pre className="text-xs leading-relaxed font-mono text-ink-secondary whitespace-pre-wrap max-h-[520px] overflow-y-auto bg-subtle/40 rounded-md p-4 border border-hairline">
            {sourceMarkdown || "No extracted text available."}
          </pre>
        </section>

        {/* Quality Gate + Structured Extraction Summary */}
        <section className="lg:col-span-6 space-y-4">
          <div className={cn("bg-surface border border-hairline rounded-xl p-5 space-y-3 shadow-sm", theme.borderTopClass)}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Diagnostic Quality Gate</h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-subtle border border-hairline text-ink-secondary whitespace-nowrap shrink-0">
                {TIER_LABEL[diagnostics?.tier_used ?? "tier1_pymupdf"] ?? diagnostics?.tier_used}
              </span>
            </div>

            <ul className="space-y-2 text-xs">
              <li className="flex items-center justify-between py-1.5 border-b border-hairline">
                <span className="text-ink-secondary">Text density</span>
                <span className="font-mono text-ink">
                  {diagnostics?.chars_per_page?.toFixed(0) ?? 0} chars / page
                </span>
              </li>
              <li className="flex items-center justify-between py-1.5 border-b border-hairline">
                <span className="text-ink-secondary flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-ink-muted" />
                  Embedded hyperlinks preserved
                </span>
                <span className="font-mono text-ink">{diagnostics?.hyperlink_count ?? 0}</span>
              </li>
              <li className="flex items-center justify-between py-1.5 border-b border-hairline">
                <span className="text-ink-secondary">Arabic script detected</span>
                <span className="font-mono text-ink">
                  {diagnostics?.arabic_detected ? "Yes (RTL-aware)" : "No"}
                </span>
              </li>
              <li className="flex items-center justify-between py-1.5">
                <span className="text-ink-secondary">VLM fallback triggered</span>
                <span className="font-mono text-ink">
                  {diagnostics?.fallback_triggered ? "Yes" : "No (fast path)"}
                </span>
              </li>
            </ul>

            {diagnostics && diagnostics.warnings.length > 0 && (
              <div className="p-3 rounded-md bg-warn-bg border border-amber-200 space-y-1">
                {diagnostics.warnings.map((w, i) => (
                  <p key={i} className="text-xs text-warn-text flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>
            )}

            <div
              className={cn(
                "px-3 py-2 rounded-md border flex items-center gap-2 text-xs font-medium",
                passed
                  ? "bg-diff-add-bg border-emerald-200 text-diff-add-text"
                  : "bg-warn-bg border-amber-200 text-warn-text"
              )}
            >
              {passed ? (
                <>
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Quality Gate: Passed — ready for verification</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Quality Gate flagged ({diagnostics?.flags.join(", ")}) — please inspect carefully
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="bg-surface border border-hairline rounded-lg p-5 space-y-2.5">
            <h2 className="text-sm font-semibold text-ink flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-accent" />
                Extracted Resume Facts
              </span>
              <span className="text-[10px] font-mono text-ink-muted font-normal">Pydantic v2</span>
            </h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-md bg-subtle/50 border border-hairline">
                <p className="text-ink-muted">Contact fields</p>
                <p className="text-base font-mono font-semibold text-ink mt-0.5">{contactCount}</p>
              </div>
              <div className="p-3 rounded-md bg-subtle/50 border border-hairline">
                <p className="text-ink-muted">Work roles</p>
                <p className="text-base font-mono font-semibold text-ink mt-0.5">
                  {profile?.experience.length ?? 0}
                </p>
              </div>
              <div className="p-3 rounded-md bg-subtle/50 border border-hairline">
                <p className="text-ink-muted">Verified skills</p>
                <p className="text-base font-mono font-semibold text-ink mt-0.5">
                  {profile?.skills.length ?? 0}
                </p>
              </div>
              <div className="p-3 rounded-md bg-subtle/50 border border-hairline">
                <p className="text-ink-muted">Education entries</p>
                <p className="text-base font-mono font-semibold text-ink mt-0.5">
                  {profile?.education.length ?? 0}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
