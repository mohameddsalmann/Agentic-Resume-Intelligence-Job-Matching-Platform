"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const NODE_LABELS: Record<string, string> = {
  ingest_resume: "Parsing CV & running 8-check Quality Gate",
  extract_profile: "Extracting structured Master Profile (parallel JD if provided)",
  ingest_and_parse_jd: "Analyzing job description requirements",
  match_requirements: "Matching verbatim CV evidence",
  plan_clarifications: "Preparing anti-fabrication questions",
  rewrite_resume: "Drafting grounded CV tailoring",
  audit_rewrites: "Running 2-layer anti-fabrication audit",
  recompute_coverage: "Computing deterministic coverage delta",
};

const PHASE_STEPS: Record<string, string[]> = {
  ingesting: ["ingest_resume", "extract_profile"],
  matching: ["ingest_and_parse_jd", "match_requirements", "plan_clarifications"],
  rewriting: ["rewrite_resume", "audit_rewrites", "recompute_coverage"],
};

interface SSEProgressRailProps {
  phase?: string;
  completedNodes: string[];
  activeNode?: string | null;
  statusText?: string;
}

/** Ordered phase stepper: never shows both a checkmark and a spinner on the same node! */
export function SSEProgressRail({
  phase = "ingesting",
  completedNodes,
  statusText,
}: SSEProgressRailProps) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec((Date.now() - startedAt) / 1000);
    }, 200);
    return () => window.clearInterval(timer);
  }, [phase]);

  const orderedSteps = PHASE_STEPS[phase] ?? PHASE_STEPS.ingesting;
  const doneSet = new Set(completedNodes);
  // First step not yet emitted by LangGraph stream_mode="updates" is actively running
  const currentIdx = orderedSteps.findIndex((s) => !doneSet.has(s));
  const activeStep = currentIdx >= 0 ? orderedSteps[currentIdx] : null;
  const doneCount = orderedSteps.filter((s) => doneSet.has(s)).length;
  const pct = Math.min(95, Math.max(8, Math.round(((doneCount + (activeStep ? 0.35 : 0)) / orderedSteps.length) * 100)));

  const headline = activeStep
    ? NODE_LABELS[activeStep] || activeStep
    : statusText || "Finalizing checkpoint...";

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-surface border border-strong-border rounded-2xl p-6 max-w-2xl mx-auto shadow-sm space-y-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#0F766E]/10 border border-[#0F766E]/25 flex items-center justify-center shrink-0">
            <Loader2 className="w-4 h-4 text-[#0F766E] animate-spin" />
          </span>
          <div>
            <p className="text-base font-display font-bold text-ink">{headline}</p>
            <p className="text-xs text-ink-muted mt-0.5">
              Live LangGraph checkpoint stream · Gemini → Groq → OpenRouter failover
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-subtle border border-hairline text-xs font-mono font-semibold text-ink shrink-0">
          <Clock className="w-3 h-3 text-ink-muted" />
          {elapsedSec.toFixed(1)}s
        </span>
      </div>

      {/* Smooth phase progress bar */}
      <div className="h-2 rounded-full bg-subtle overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#1E3A5F] via-[#0F766E] to-[#047857] transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Strict mutually-exclusive Done / Running / Pending list */}
      <ol className="space-y-2.5">
        {orderedSteps.map((step, idx) => {
          const isDone = doneSet.has(step);
          const isRunning = !isDone && idx === currentIdx;
          return (
            <li
              key={step}
              className={cn(
                "flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs transition-colors",
                isDone
                  ? "bg-diff-add-bg/60 border-emerald-200 text-diff-add-text"
                  : isRunning
                    ? "bg-[#EBF1F8] border-[#BDD0E6] text-[#1E3A5F] font-semibold"
                    : "bg-subtle/40 border-hairline text-ink-muted"
              )}
            >
              <span className="flex items-center gap-2.5">
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" />
                ) : isRunning ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1E3A5F] animate-pulse shrink-0 mx-0.5" />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full border border-strong-border shrink-0 mx-0.5" />
                )}
                <span>{NODE_LABELS[step] || step}</span>
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider shrink-0">
                {isDone ? "Done" : isRunning ? "Running" : "Queued"}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
