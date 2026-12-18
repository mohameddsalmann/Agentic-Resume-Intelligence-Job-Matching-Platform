"use client";

import { useState } from "react";
import { AlertCircle, ArrowRight, Check, Loader2 } from "lucide-react";
import type { ClarifyingQuestion, CoverageReport } from "@/lib/schemas";
import { STAGE_THEMES } from "@/lib/stageThemes";
import { cn } from "@/lib/utils";

type SkipReason = "none" | "no_experience" | "omit" | "unsure";

interface DraftState {
  selected: string[];
  detail: string;
  skipped: boolean;
  skip_reason: SkipReason;
}

interface ClarifierQAProps {
  questions: ClarifyingQuestion[];
  coverageBefore: CoverageReport | null | undefined;
  isInterruptActive?: boolean;
  onSubmitAnswers?: (
    answers: Array<{
      question_id: string;
      answer: string;
      skipped: boolean;
      skip_reason: SkipReason;
    }>
  ) => Promise<void>;
  onNextPreview?: () => void;
}

const SKIP_OPTIONS: Array<{ value: Exclude<SkipReason, "none">; label: string }> = [
  { value: "no_experience", label: "No experience" },
  { value: "omit", label: "Omit safely" },
  { value: "unsure", label: "Unsure" },
];

/** Treat multi_select OR tool/transport/channel choice questions as interactive checkboxes! */
function isMultiSelectQuestion(q: ClarifyingQuestion): boolean {
  if (q.input_type === "multi_select") return true;
  if (q.input_type === "single_select" && q.options.length >= 4) {
    return /\b(which|tools?|platforms?|pipelines?|transport|sources?|apply|technologies|services|frameworks?)\b/i.test(
      q.question
    );
  }
  return false;
}

function buildCombinedAnswer(draft: DraftState): string {
  const parts: string[] = [];
  if (draft.selected.length > 0) parts.push(draft.selected.join(", "));
  if (draft.detail.trim()) parts.push(draft.detail.trim());
  return parts.join(" — ");
}

export function ClarifierQA({
  questions,
  coverageBefore,
  isInterruptActive = false,
  onSubmitAnswers,
  onNextPreview,
}: ClarifierQAProps) {
  const theme = STAGE_THEMES[5];
  const [drafts, setDrafts] = useState<Record<string, DraftState>>(() => {
    const init: Record<string, DraftState> = {};
    for (const q of questions) {
      const existing = q.answer || "";
      const matchedOpt = q.options.includes(existing);
      init[q.id] = {
        selected: matchedOpt ? [existing] : [],
        detail: matchedOpt ? "" : existing,
        skipped: q.skipped || false,
        skip_reason: q.skip_reason || "none",
      };
    }
    return init;
  });
  const [highlightedReqId, setHighlightedReqId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const missingItems = (coverageBefore?.evidence ?? []).filter(
    (e) => e.status === "missing" || e.status === "partial"
  );

  const toggleOption = (q: ClarifyingQuestion, opt: string) => {
    const multi = isMultiSelectQuestion(q);
    setDrafts((prev) => {
      const cur = prev[q.id] ?? { selected: [], detail: "", skipped: false, skip_reason: "none" };
      const exists = cur.selected.includes(opt);
      const nextSelected = multi
        ? exists
          ? cur.selected.filter((x) => x !== opt)
          : [...cur.selected, opt]
        : exists
          ? []
          : [opt];
      return {
        ...prev,
        [q.id]: { ...cur, selected: nextSelected, skipped: false, skip_reason: "none" },
      };
    });
  };

  const setDetail = (id: string, detail: string) => {
    setDrafts((prev) => {
      const cur = prev[id] ?? { selected: [], detail: "", skipped: false, skip_reason: "none" };
      return {
        ...prev,
        [id]: { ...cur, detail, skipped: false, skip_reason: "none" },
      };
    });
  };

  const setSkipReason = (id: string, reason: Exclude<SkipReason, "none">) => {
    setDrafts((prev) => {
      const cur = prev[id];
      const togglingOff = cur?.skipped && cur.skip_reason === reason;
      return {
        ...prev,
        [id]: togglingOff
          ? { selected: [], detail: "", skipped: false, skip_reason: "none" }
          : { selected: [], detail: "", skipped: true, skip_reason: reason },
      };
    });
  };

  const skipAllUnanswered = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const q of questions) {
        const d = next[q.id] ?? { selected: [], detail: "", skipped: false, skip_reason: "none" };
        if (!d.skipped && !buildCombinedAnswer(d)) {
          next[q.id] = { selected: [], detail: "", skipped: true, skip_reason: "omit" };
        }
      }
      return next;
    });
  };

  const resolvedCount = questions.filter((q) => {
    const d = drafts[q.id];
    return Boolean(d && (d.skipped || buildCombinedAnswer(d)));
  }).length;
  const allResolved = questions.length === 0 || resolvedCount === questions.length;
  const progressPct = questions.length === 0 ? 100 : Math.round((resolvedCount / questions.length) * 100);

  const handleSubmit = async () => {
    if (!isInterruptActive) {
      onNextPreview?.();
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const payload = questions.map((q) => {
        const d = drafts[q.id] ?? { selected: [], detail: "", skipped: false, skip_reason: "none" };
        return {
          question_id: q.id,
          answer: d.skipped ? "" : buildCombinedAnswer(d),
          skipped: d.skipped,
          skip_reason: d.skip_reason,
        };
      });
      await onSubmitAnswers?.(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit answers.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className={cn("text-[11px] font-mono uppercase tracking-wider font-bold mb-1", theme.eyebrowClass)}>
            05 / Anti-Fabrication Clarifier · Human-in-the-Loop Gate 2
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-ink">
            Clarify Gaps Before Tailoring
          </h1>
          <p className="text-sm text-ink-secondary mt-1 max-w-2xl">
            Every question starts unanswered so nothing is attributed without your explicit choice.
            Check every tool or fact that genuinely applies, or pick a skip reason.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {questions.length > 0 && resolvedCount < questions.length && (
            <button
              type="button"
              onClick={skipAllUnanswered}
              className="min-h-8 py-1.5 px-3 rounded-lg border border-strong-border bg-surface text-xs font-semibold text-ink-secondary hover:bg-subtle hover:text-ink whitespace-nowrap shrink-0"
            >
              Skip all unanswered
            </button>
          )}
          <span
            className={cn(
              "inline-flex items-center text-xs font-mono font-bold px-2.5 py-1 rounded-md border whitespace-nowrap shrink-0",
              theme.badgeClass
            )}
          >
            {resolvedCount}/{questions.length} resolved
          </span>
        </div>
      </div>

      {/* Clean Verification Progress Strip (no garish yellow or AI icons) */}
      <div className={cn("bg-surface border border-hairline rounded-xl p-4 space-y-3 shadow-sm", theme.borderTopClass)}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="space-y-0.5">
            <p className="text-sm font-display font-bold text-ink">
              Gap Verification — {missingItems.length} requirement{missingItems.length === 1 ? "" : "s"} to confirm
            </p>
            <p className="text-xs text-ink-secondary">
              Any claim not traced to your verified CV or confirmed below is omitted automatically
              before tailoring.
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-ink-muted whitespace-nowrap">
            {progressPct}% complete
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
          <div
            className="h-full rounded-full bg-[#0F4C81] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Sticky left Discrepancy Analysis */}
        <section className="lg:col-span-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto bg-surface border border-hairline rounded-xl p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-bold text-ink">Discrepancy Analysis</h2>
            <span className="text-[11px] font-mono text-ink-muted">{missingItems.length} items</span>
          </div>
          {missingItems.length === 0 ? (
            <p className="text-xs text-ink-muted">No gaps flagged.</p>
          ) : (
            <ul className="divide-y divide-hairline">
              {missingItems.map((item) => {
                const hasLinkedQ = questions.some((q) => q.requirement_id === item.requirement_id);
                const isSelected = highlightedReqId === item.requirement_id;
                return (
                  <li key={item.requirement_id}>
                    <button
                      type="button"
                      onClick={() =>
                        setHighlightedReqId(isSelected ? null : item.requirement_id)
                      }
                      className={cn(
                        "w-full text-start flex items-start justify-between gap-3 py-3 px-2 rounded-lg text-xs transition-colors",
                        isSelected ? "bg-[#EEF4FA]" : "hover:bg-subtle/60"
                      )}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={cn(
                            "w-2 h-2 rounded-full shrink-0 mt-1.5",
                            item.status === "missing" ? "bg-rose-600" : "bg-[#0F4C81]"
                          )}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-semibold text-ink">{item.label}</p>
                          <p className="text-ink-muted mt-0.5">
                            {item.gap_note || "Absent from source CV."}
                          </p>
                          {hasLinkedQ && (
                            <span className="inline-block mt-1 text-[10px] font-mono font-semibold text-[#0F4C81]">
                              Linked question →
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-md font-mono text-[10px] font-bold border whitespace-nowrap shrink-0",
                          item.status === "missing"
                            ? "bg-diff-del-bg text-diff-del-text border-rose-200"
                            : "bg-[#EEF4FA] text-[#0F4C81] border-[#C5D8EB]"
                        )}
                      >
                        {item.status}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* End: Multi-Select Checkbox Q&A Cards + Tri-State Skip */}
        <section className="lg:col-span-7 space-y-4">
          {questions.length === 0 ? (
            <div className="bg-surface border border-hairline rounded-xl p-5 text-sm text-ink-secondary">
              No clarifying questions needed — all requirements have verified source evidence.
            </div>
          ) : (
            questions.map((q, idx) => {
              const state = drafts[q.id] ?? { selected: [], detail: "", skipped: false, skip_reason: "none" };
              const multi = isMultiSelectQuestion(q);
              const combined = buildCombinedAnswer(state);
              const hasAnswer = Boolean(combined) && !state.skipped;
              const isHighlighted =
                highlightedReqId !== null && q.requirement_id === highlightedReqId;

              return (
                <article
                  key={q.id}
                  className={cn(
                    "bg-surface border rounded-xl p-5 space-y-3.5 transition-all shadow-sm",
                    isHighlighted
                      ? "border-[#0F4C81] ring-2 ring-[#C5D8EB]"
                      : hasAnswer
                        ? "border-emerald-300"
                        : state.skipped
                          ? "border-strong-border"
                          : "border-hairline"
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-mono font-bold text-[#0F4C81]">
                        Q{idx + 1}
                        {q.target_section ? ` · ${q.target_section}` : ""}
                        {multi ? " · select all that apply" : ""}
                      </p>
                      <h3 className="text-base font-display font-bold text-ink mt-0.5">{q.question}</h3>
                      {q.reason && <p className="text-xs text-ink-secondary mt-1">{q.reason}</p>}
                    </div>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap shrink-0 inline-flex items-center gap-1",
                        hasAnswer
                          ? "bg-diff-add-bg text-diff-add-text border-emerald-300"
                          : state.skipped
                            ? "bg-subtle text-ink-secondary border-strong-border"
                            : "bg-surface text-ink-muted border-strong-border"
                      )}
                    >
                      {hasAnswer && <Check className="w-2.5 h-2.5" />}
                      {hasAnswer ? "Ready" : state.skipped ? "Skipped" : "Unanswered"}
                    </span>
                  </div>

                  {!state.skipped && q.options.length > 0 && (
                    <div
                      role={multi ? "group" : "radiogroup"}
                      aria-label={q.question}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                    >
                      {q.options.map((opt) => {
                        const checked = state.selected.includes(opt);
                        return (
                          <button
                            key={opt}
                            type="button"
                            role={multi ? "checkbox" : "radio"}
                            aria-checked={checked}
                            onClick={() => toggleOption(q, opt)}
                            className={cn(
                              "px-3 py-2.5 rounded-lg text-xs font-semibold border transition-all text-start flex items-center gap-2.5",
                              checked
                                ? "bg-[#EEF4FA] text-[#0F172A] border-[#0F4C81] ring-1 ring-[#C5D8EB]"
                                : "bg-surface text-ink-secondary border-strong-border hover:bg-subtle hover:text-ink"
                            )}
                          >
                            <span
                              className={cn(
                                "w-4 h-4 shrink-0 border flex items-center justify-center transition-colors",
                                multi ? "rounded" : "rounded-full",
                                checked
                                  ? "bg-[#0F4C81] border-[#0F4C81] text-white"
                                  : "bg-white border-strong-border"
                              )}
                            >
                              {checked && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <span className="leading-snug">{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!state.skipped && (
                    <input
                      type="text"
                      aria-label={`Optional detail for question ${idx + 1}`}
                      value={state.detail}
                      onChange={(e) => setDetail(q.id, e.target.value)}
                      placeholder="Add optional factual detail (combines with your selection)..."
                      className="w-full h-10 px-3.5 text-sm bg-subtle/40 border border-strong-border rounded-lg focus:bg-surface focus:border-[#0F4C81] focus:outline-none"
                    />
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-hairline">
                    <span className="text-[11px] font-medium text-ink-muted me-1">Skip reason:</span>
                    {SKIP_OPTIONS.map((opt) => {
                      const active = state.skipped && state.skip_reason === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSkipReason(q.id, opt.value)}
                          className={cn(
                            "px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors",
                            active
                              ? "bg-[#0F172A] text-white border-[#0F172A]"
                              : "bg-surface text-ink-muted border-strong-border hover:text-ink hover:bg-subtle"
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })
          )}

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-diff-del-bg border border-rose-300 text-xs font-medium text-diff-del-text flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3 pt-1">
            {isInterruptActive && !allResolved && (
              <span className="text-xs text-ink-muted">
                Check an option, enter factual detail, or pick a skip reason for every question.
              </span>
            )}
            <button
              type="button"
              disabled={submitting || (isInterruptActive && !allResolved)}
              onClick={handleSubmit}
              className={cn(
                "min-h-11 py-2.5 px-6 rounded-lg text-sm font-display font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0",
                theme.btnClass
              )}
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Tailoring &amp; auditing bullets...
                </>
              ) : (
                <>
                  Proceed to Tailored Recommendations
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
