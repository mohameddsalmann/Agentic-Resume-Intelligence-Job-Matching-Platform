"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, MinusCircle, XCircle } from "lucide-react";
import type { CoverageReport, JDAnalysis } from "@/lib/schemas";
import { STAGE_THEMES } from "@/lib/stageThemes";
import { cn } from "@/lib/utils";

interface GapAnalysisProps {
  jd: JDAnalysis | null | undefined;
  coverageBefore: CoverageReport | null | undefined;
  coverageAfter?: CoverageReport | null;
  onContinue: () => void;
}

type StatusFilter = "all" | "missing" | "partial" | "matched";

export function GapAnalysis({
  jd,
  coverageBefore,
  coverageAfter,
  onContinue,
}: GapAnalysisProps) {
  const theme = STAGE_THEMES[4];
  const [filter, setFilter] = useState<StatusFilter>("all");

  const active = coverageBefore;
  const score = active?.score ?? 0;
  const radius = 56;
  const circ = 2 * Math.PI * radius;
  const dash = (score / 100) * circ;

  const allEvidence = active?.evidence ?? [];
  const missing = allEvidence.filter((e) => e.status === "missing");
  const partial = allEvidence.filter((e) => e.status === "partial");
  const matched = allEvidence.filter((e) => e.status === "matched");
  const visibleEvidence =
    filter === "all" ? allEvidence : allEvidence.filter((e) => e.status === filter);

  const earnedPoints =
    (active?.must_have_matched ?? 0) * 3 +
    (active?.must_have_partial ?? 0) * 1.5 +
    (active?.nice_to_have_matched ?? 0) * 1 +
    (active?.nice_to_have_partial ?? 0) * 0.5;
  const totalPoints =
    (active?.must_have_total ?? 0) * 3 + (active?.nice_to_have_total ?? 0) * 1;

  const filterOptions: Array<{ id: StatusFilter; label: string; count: number; cls: string }> = [
    { id: "all", label: "All", count: allEvidence.length, cls: "bg-[#6D28D9] text-white border-[#6D28D9]" },
    { id: "missing", label: "Missing", count: missing.length, cls: "bg-rose-700 text-white border-rose-700" },
    { id: "partial", label: "Partial", count: partial.length, cls: "bg-amber-700 text-white border-amber-700" },
    { id: "matched", label: "Matched", count: matched.length, cls: "bg-emerald-700 text-white border-emerald-700" },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className={cn("text-[11px] font-mono uppercase tracking-wider font-bold mb-1", theme.eyebrowClass)}>
            04 / Job Target &amp; Semantic Gap Analysis
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-ink">
            {jd?.company_name ? `${jd.company_name} — ` : ""}
            {jd?.role_title || "Requirement Coverage Report"}
          </h1>
          <p className="text-sm text-ink-secondary mt-1">
            Weighted score computed deterministically in code from verbatim quotes verified in your
            CV (must-have 3×, nice-to-have 1×).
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
          Open Clarifier Q&amp;A
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Sticky left coverage ring (eliminates dead empty void when scrolling!) */}
        <section
          className={cn(
            "lg:col-span-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto bg-surface border border-hairline rounded-xl p-6 space-y-5 shadow-sm",
            theme.borderTopClass
          )}
        >
          <h2 className="text-sm font-display font-bold text-ink">Requirement Coverage Matrix</h2>

          <div className="flex items-center gap-6">
            <div className="relative w-36 h-36 shrink-0">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#EDE9FE"
                  strokeWidth="13"
                />
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={theme.accentHex}
                  strokeWidth="13"
                  strokeDasharray={`${dash} ${circ}`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-display font-extrabold text-ink">{score}%</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">Before</span>
              </div>
            </div>

            <div className="space-y-2.5 text-xs flex-1">
              <div className="flex justify-between">
                <span className="text-ink-secondary font-medium">Must-have</span>
                <span className="font-mono font-bold text-ink">
                  {active?.must_have_matched ?? 0}/{active?.must_have_total ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary font-medium">Partial evidence</span>
                <span className="font-mono font-bold text-warn-text">
                  {(active?.must_have_partial ?? 0) + (active?.nice_to_have_partial ?? 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary font-medium">Nice-to-have</span>
                <span className="font-mono font-bold text-ink">
                  {active?.nice_to_have_matched ?? 0}/{active?.nice_to_have_total ?? 0}
                </span>
              </div>
              {coverageAfter && (
                <div className="pt-2 border-t border-hairline flex justify-between">
                  <span className="text-ink-secondary font-medium">Last saved version</span>
                  <span className="font-mono font-bold text-[#047857]">
                    {coverageAfter.score}% ({coverageAfter.score - score >= 0 ? "+" : ""}
                    {coverageAfter.score - score})
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-hairline space-y-1.5 text-xs">
            <p className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#6D28D9]">
              Deterministic Calculation
            </p>
            <p className="text-ink-secondary">
              Weights: <code className="font-mono font-semibold text-ink">matched = 1.0 · partial = 0.5 · missing = 0</code>
            </p>
            <p className="font-mono text-ink-secondary leading-relaxed">
              ({active?.must_have_matched ?? 0}×3) + ({active?.must_have_partial ?? 0}×3×0.5) + (
              {active?.nice_to_have_matched ?? 0}×1) + ({active?.nice_to_have_partial ?? 0}×0.5) + (
              {(active?.must_have_total ?? 0) -
                (active?.must_have_matched ?? 0) -
                (active?.must_have_partial ?? 0)}
              ×3×0) ={" "}
              <strong className="text-ink">
                {earnedPoints} / {totalPoints} = {score}%
              </strong>
            </p>
          </div>

          {/* Interactive quick filter pills directly inside sticky panel */}
          <div className="pt-3 border-t border-hairline space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider font-semibold text-ink-muted">
              Filter Evidence List
            </p>
            <div className="flex flex-wrap gap-1.5">
              {filterOptions.map((opt) => {
                const isSelected = filter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setFilter(opt.id)}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap shrink-0",
                      isSelected
                        ? opt.cls
                        : "bg-surface text-ink-secondary border-strong-border hover:bg-subtle"
                    )}
                  >
                    {opt.label} ({opt.count})
                  </button>
                );
              })}
            </div>
          </div>

          {active && active.unverified_quotes_rejected > 0 && (
            <div className="px-3 py-2.5 rounded-lg bg-amber-100 border border-amber-300 text-xs font-medium text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {active.unverified_quotes_rejected} AI-cited quote(s) failed verbatim verification
                and were downgraded to missing.
              </span>
            </div>
          )}
        </section>

        {/* End: Skills Gap & Verified Evidence Table */}
        <section className="lg:col-span-7 bg-surface border border-hairline rounded-xl p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-sm font-display font-bold text-ink">
              Skills Gap &amp; Verified Evidence
            </h2>
            <span className="text-[11px] font-mono font-semibold text-ink-muted">
              Showing {visibleEvidence.length} of {allEvidence.length}
            </span>
          </div>

          {visibleEvidence.length === 0 ? (
            <p className="text-xs text-ink-muted py-6 text-center border border-dashed border-strong-border rounded-lg">
              No requirements match the selected filter.
            </p>
          ) : (
            <div className="divide-y divide-hairline border border-hairline rounded-xl overflow-hidden">
              {visibleEvidence.map((ev) => (
                <div key={ev.requirement_id} className="p-4 space-y-2 hover:bg-subtle/30 transition-colors">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-ink flex items-center gap-2">
                      {ev.status === "matched" && (
                        <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" />
                      )}
                      {ev.status === "partial" && (
                        <MinusCircle className="w-4 h-4 text-[#B45309] shrink-0" />
                      )}
                      {ev.status === "missing" && (
                        <XCircle className="w-4 h-4 text-rose-700 shrink-0" />
                      )}
                      {ev.label}
                    </span>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border whitespace-nowrap shrink-0",
                        ev.priority === "must_have"
                          ? theme.badgeClass
                          : "bg-subtle text-ink-secondary border-hairline"
                      )}
                    >
                      {ev.priority === "must_have" ? "must-have · 3×" : "nice · 1×"}
                    </span>
                  </div>

                  {ev.quote_verified && ev.verbatim_quote ? (
                    <blockquote className="text-xs text-ink-secondary bg-subtle/70 border-s-[3px] border-[#047857] ps-3 py-1.5 rounded-e flex flex-col gap-1">
                      <span>“{ev.verbatim_quote}”</span>
                      <span className="text-[10px] font-mono font-semibold text-[#047857]">
                        Verified verbatim in source CV
                      </span>
                    </blockquote>
                  ) : (
                    <p className="text-xs text-ink-secondary">
                      {ev.gap_note || "No matching evidence found in verified profile."}
                    </p>
                  )}

                  {ev.recommended_action && (
                    <p className="text-[11px] font-medium text-[#6D28D9]">{ev.recommended_action}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
