"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  FileDown,
  Pencil,
  RotateCcw,
  ShieldAlert,
  Undo2,
  X,
} from "lucide-react";
import type { ClarifyingQuestion, CoverageReport, TailoredCV } from "@/lib/schemas";
import { useWorkbenchStore } from "@/stores/workbenchStore";
import { WordDiffLine } from "@/components/diff/WordDiffLine";
import { SourceFootnote } from "@/components/diff/SourceFootnote";
import { LiveA4Preview } from "@/components/cv/LiveA4Preview";
import { STAGE_THEMES } from "@/lib/stageThemes";
import { cn } from "@/lib/utils";

interface SplitDiffWorkbenchProps {
  tailored: TailoredCV;
  questions: ClarifyingQuestion[];
  coverageBefore?: CoverageReport | null;
  coverageAfter?: CoverageReport | null;
  companyName?: string;
  targetRole?: string;
  onDecisionPersist?: (
    bulletId: string,
    decision: "pending" | "accepted" | "rejected" | "edited",
    editedText?: string | null
  ) => void;
  onContinueToStudio: () => void;
}

export function SplitDiffWorkbench({
  tailored,
  questions,
  coverageBefore,
  coverageAfter,
  companyName,
  targetRole,
  onDecisionPersist,
  onContinueToStudio,
}: SplitDiffWorkbenchProps) {
  const {
    decisions,
    setDecision,
    activeBulletId,
    setActiveBulletId,
    hoveredBulletId,
    setHoveredBulletId,
    templateId,
    layout,
    mobilePreviewOpen,
    setMobilePreviewOpen,
  } = useWorkbenchStore();

  const theme = STAGE_THEMES[6];
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  const items = useMemo(() => {
    const summaryItem = {
      id: "__summary__",
      parent_label: "Professional Summary",
      original: tailored.summary_original,
      proposed: tailored.summary_proposed,
      rationale: tailored.summary_rationale,
      source_cv_quote: tailored.summary_original,
      clarification_ids: [] as string[],
      audit_passed: tailored.summary_audit_passed,
      reverted_to_original: !tailored.summary_audit_passed,
      violations: tailored.summary_violations,
    };
    return [summaryItem, ...tailored.bullet_rewrites];
  }, [tailored]);

  const currentId = activeBulletId ?? items[0]?.id ?? null;
  const currentIdx = Math.max(
    0,
    items.findIndex((i) => i.id === currentId)
  );
  const currentItem = items[currentIdx];

  const reviewedCount = items.filter((it) => {
    const d = decisions[it.id]?.decision;
    return d && d !== "pending";
  }).length;
  const pendingCount = items.length - reviewedCount;

  const clarificationLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const q of questions) {
      if (q.answer) map.set(q.id, q.answer);
    }
    return map;
  }, [questions]);

  const applyDecision = (
    id: string,
    dec: "pending" | "accepted" | "rejected" | "edited",
    text?: string
  ) => {
    setDecision(id, dec, text ?? null);
    onDecisionPersist?.(id, dec, text ?? null);
  };

  const eligibleIds = items.filter((i) => !i.reverted_to_original).map((i) => i.id);
  const checkedIds = eligibleIds.filter((id) => selectedIds[id]);
  const allEligibleChecked = eligibleIds.length > 0 && checkedIds.length === eligibleIds.length;

  const applyBulk = (ids: string[], dec: "accepted" | "rejected") => {
    for (const id of ids) {
      applyDecision(id, dec);
    }
    setSelectedIds({});
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (e.key === "Escape") {
        setEditingId(null);
        setMobilePreviewOpen(false);
        return;
      }
      if (inInput || e.metaKey || e.ctrlKey || e.altKey) return;
      if (items.length === 0) return;

      const key = e.key.toLowerCase();
      if (key === "j") {
        e.preventDefault();
        const next = items[Math.min(items.length - 1, currentIdx + 1)];
        if (next) setActiveBulletId(next.id);
      } else if (key === "k") {
        e.preventDefault();
        const prev = items[Math.max(0, currentIdx - 1)];
        if (prev) setActiveBulletId(prev.id);
      } else if (key === "a" && currentItem && !currentItem.reverted_to_original) {
        e.preventDefault();
        applyDecision(currentItem.id, "accepted");
      } else if (key === "r" && currentItem && !currentItem.reverted_to_original) {
        e.preventDefault();
        applyDecision(currentItem.id, "rejected");
      } else if (key === "e" && currentItem) {
        e.preventDefault();
        const curText = decisions[currentItem.id]?.edited_text ?? currentItem.proposed;
        setEditDraft(curText);
        setEditingId(currentItem.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const delta =
    coverageBefore && coverageAfter ? coverageAfter.score - coverageBefore.score : null;

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-4">
      {/* Header strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className={cn("text-[11px] font-mono uppercase tracking-wider font-bold", theme.eyebrowClass)}>
            06 / Interactive Split-Diff Workbench
          </p>
          <div className="flex items-center gap-2.5 flex-wrap mt-0.5">
            <h1 className="text-2xl font-display font-extrabold tracking-tight text-ink">
              {companyName || "Tailored Review"}
              {targetRole ? ` — ${targetRole}` : ""}
            </h1>
            {coverageAfter && (
              <span
                className={cn(
                  "inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-mono font-bold whitespace-nowrap shrink-0",
                  theme.badgeClass
                )}
              >
                {coverageAfter.score}% last saved
                {delta !== null && delta >= 0 ? ` (+${delta})` : ""}
              </span>
            )}
            <span className="text-xs font-mono font-semibold text-ink-secondary whitespace-nowrap shrink-0">
              {reviewedCount}/{items.length} reviewed
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap shrink-0">
          <div className="hidden xl:flex items-center gap-1.5 text-xs text-ink-secondary whitespace-nowrap">
            <kbd className="kbd-chip text-ink">J</kbd>
            <kbd className="kbd-chip text-ink">K</kbd>
            <span>move</span>
            <kbd className="kbd-chip text-ink ms-1">A</kbd>
            <span>accept</span>
            <kbd className="kbd-chip text-ink ms-1">R</kbd>
            <span>reject</span>
            <kbd className="kbd-chip text-ink ms-1">E</kbd>
            <span>edit</span>
          </div>
          <button
            type="button"
            onClick={onContinueToStudio}
            className={cn(
              "min-h-10 py-2 px-4 sm:px-5 rounded-lg text-sm font-display font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0",
              theme.btnClass
            )}
          >
            Open Template Studio
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>

      {/* Desktop 45/55 split workbench / Mobile focused single column */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Start: Grouped Review Queue (~45%) */}
        <section
          aria-label="Bullet review queue"
          className="lg:col-span-5 space-y-3 pb-32 md:pb-20 lg:pb-6"
        >
          {/* Bulk checkbox toolbar + compact diff legend */}
          <div className={cn("rounded-xl bg-surface border border-hairline p-3 space-y-2.5 shadow-sm", theme.borderTopClass)}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={allEligibleChecked}
                  onChange={() => {
                    const next: Record<string, boolean> = {};
                    if (!allEligibleChecked) {
                      for (const id of eligibleIds) next[id] = true;
                    }
                    setSelectedIds(next);
                  }}
                  className="w-4 h-4 rounded accent-[#047857]"
                />
                Select audited ({checkedIds.length}/{eligibleIds.length})
              </label>

              <div className="flex flex-wrap items-center gap-1.5">
                {checkedIds.length > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => applyBulk(checkedIds, "accepted")}
                      className="min-h-7 py-1 px-2.5 rounded-md bg-[#047857] text-white text-[11px] font-semibold hover:bg-[#065F46] whitespace-nowrap shrink-0"
                    >
                      Accept selected ({checkedIds.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => applyBulk(checkedIds, "rejected")}
                      className="min-h-7 py-1 px-2.5 rounded-md bg-rose-700 text-white text-[11px] font-semibold hover:bg-rose-800 whitespace-nowrap shrink-0"
                    >
                      Reject selected
                    </button>
                  </>
                ) : (
                  eligibleIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => applyBulk(eligibleIds, "accepted")}
                      className="min-h-7 py-1 px-2.5 rounded-md border border-emerald-300 bg-diff-add-bg text-diff-add-text text-[11px] font-bold hover:bg-emerald-100 whitespace-nowrap shrink-0"
                    >
                      Accept all audited
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-hairline text-[11px] text-ink-secondary">
              <span className="px-1.5 py-0.5 rounded bg-diff-add-bg text-diff-add-text font-semibold">
                Added
              </span>
              <span className="px-1.5 py-0.5 rounded bg-diff-del-bg text-diff-del-text line-through font-semibold">
                Removed
              </span>
              <span className="px-1.5 py-0.5 rounded bg-warn-bg text-warn-text font-semibold">
                Reverted (kept original)
              </span>
            </div>
          </div>

          {items.map((item, idx) => {
            const dec = decisions[item.id]?.decision ?? "pending";
            const editedText = decisions[item.id]?.edited_text;
            const isSelected = currentItem?.id === item.id;
            const isEditing = editingId === item.id;
            const clarText = item.clarification_ids
              .map((cid) => clarificationLookup.get(cid))
              .filter(Boolean)
              .join(" · ");
            const clarLabels = item.clarification_ids.map((cid) => cid.toUpperCase().replace("Q-", "Q"));

            return (
              <article
                key={item.id}
                onClick={() => setActiveBulletId(item.id)}
                onMouseEnter={() => setHoveredBulletId(item.id)}
                onMouseLeave={() => setHoveredBulletId(null)}
                className={cn(
                  "bg-surface border rounded-lg p-4 space-y-3 transition-colors cursor-pointer",
                  isSelected
                    ? "border-accent ring-1 ring-accent-border"
                    : "border-hairline hover:border-strong-border"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {!item.reverted_to_original && (
                      <input
                        type="checkbox"
                        aria-label={`Select bullet ${idx + 1} for bulk action`}
                        checked={Boolean(selectedIds[item.id])}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() =>
                          setSelectedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                        }
                        className="w-4 h-4 rounded accent-[#047857] shrink-0"
                      />
                    )}
                    <p className="text-[11px] font-semibold text-ink-secondary truncate">
                      <span className="font-mono text-ink-muted me-1.5">#{idx + 1}</span>
                      {item.parent_label}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.reverted_to_original && dec !== "edited" && (
                      <span
                        title="Automatically reverted by anti-fabrication auditor"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-warn-bg text-warn-text border border-amber-200"
                      >
                        <RotateCcw className="w-2.5 h-2.5" /> Reverted
                      </span>
                    )}
                    {dec !== "pending" && (
                      <span
                        className={cn(
                          "px-1.5 py-0.5 rounded text-[10px] font-medium border capitalize",
                          dec === "accepted" &&
                            "bg-diff-add-bg text-diff-add-text border-emerald-200",
                          dec === "rejected" &&
                            "bg-diff-del-bg text-diff-del-text border-rose-200",
                          dec === "edited" && "bg-accent-soft text-accent border-accent-border"
                        )}
                      >
                        {dec}
                      </span>
                    )}
                  </div>
                </div>

                {/* Inline editor or clean accepted text or word-level diff */}
                {isEditing ? (
                  <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                    <textarea
                      aria-label="Edit bullet wording"
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      rows={3}
                      autoFocus
                      className="w-full px-3 py-2 text-sm text-ink bg-surface border border-accent rounded-md focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="h-8 px-3 rounded text-xs text-ink-secondary border border-hairline hover:bg-subtle"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          applyDecision(item.id, "edited", editDraft);
                          setEditingId(null);
                        }}
                        className="h-8 px-3 rounded text-xs font-medium bg-accent text-white hover:bg-accent-hover"
                      >
                        Save edit
                      </button>
                    </div>
                  </div>
                ) : dec === "edited" && editedText ? (
                  <p className="text-sm leading-relaxed text-ink">{editedText}</p>
                ) : dec === "accepted" ? (
                  <p className="text-sm leading-relaxed text-ink">{item.proposed}</p>
                ) : dec === "rejected" ? (
                  <p className="text-sm leading-relaxed text-ink-secondary">{item.original}</p>
                ) : (
                  <WordDiffLine original={item.original} proposed={item.proposed} />
                )}

                {/* Anti-fabrication violation details */}
                {item.violations.length > 0 && (
                  <div className="p-2.5 rounded-md bg-warn-bg/70 border border-amber-200 space-y-1">
                    {item.violations.map((v, vi) => (
                      <p key={vi} className="text-[11px] text-warn-text flex items-start gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          <strong className="font-mono">{v.code}</strong>: {v.explanation}
                        </span>
                      </p>
                    ))}
                  </div>
                )}

                {/* Action strip + quiet Source footnote */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-hairline"
                  onClick={(e) => e.stopPropagation()}
                >
                  {item.reverted_to_original && dec !== "edited" ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-medium text-ink-secondary whitespace-nowrap">
                        Kept original wording
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditDraft(editedText ?? item.original);
                          setEditingId(item.id);
                        }}
                        className="min-h-7 py-1 px-2.5 rounded text-xs font-medium inline-flex items-center gap-1 border bg-surface text-ink border-hairline hover:bg-subtle whitespace-nowrap shrink-0"
                      >
                        <Pencil className="w-3 h-3 shrink-0" /> Override with my wording
                      </button>
                    </div>
                  ) : dec === "accepted" || dec === "rejected" || dec === "edited" ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyDecision(item.id, "pending")}
                        className="min-h-7 py-1 px-2.5 rounded text-xs font-medium inline-flex items-center gap-1 border bg-surface text-ink-secondary border-hairline hover:bg-subtle hover:text-ink whitespace-nowrap shrink-0"
                      >
                        <Undo2 className="w-3 h-3 shrink-0" /> Undo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditDraft(editedText ?? item.proposed);
                          setEditingId(item.id);
                        }}
                        className="min-h-7 py-1 px-2.5 rounded text-xs font-medium inline-flex items-center gap-1 border bg-surface text-ink-secondary border-hairline hover:bg-subtle hover:text-ink whitespace-nowrap shrink-0"
                      >
                        <Pencil className="w-3 h-3 shrink-0" /> Edit
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyDecision(item.id, "accepted")}
                        className="min-h-7 py-1 px-2.5 rounded text-xs font-medium inline-flex items-center gap-1 border bg-surface text-ink-secondary border-hairline hover:bg-diff-add-bg hover:text-diff-add-text transition-colors whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3 h-3 shrink-0" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditDraft(editedText ?? item.proposed);
                          setEditingId(item.id);
                        }}
                        className="min-h-7 py-1 px-2.5 rounded text-xs font-medium inline-flex items-center gap-1 border bg-surface text-ink-secondary border-hairline hover:bg-subtle hover:text-ink whitespace-nowrap shrink-0"
                      >
                        <Pencil className="w-3 h-3 shrink-0" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDecision(item.id, "rejected")}
                        className="min-h-7 py-1 px-2.5 rounded text-xs font-medium inline-flex items-center gap-1 border bg-surface text-ink-secondary border-hairline hover:bg-diff-del-bg hover:text-diff-del-text transition-colors whitespace-nowrap shrink-0"
                      >
                        <X className="w-3 h-3 shrink-0" /> Reject
                      </button>
                    </div>
                  )}

                  <SourceFootnote
                    sourceQuote={item.source_cv_quote}
                    clarificationIds={clarLabels.map((l) => `From ${l}`)}
                    clarificationText={clarText || undefined}
                    rationale={item.rationale}
                  />
                </div>
              </article>
            );
          })}
        </section>

        {/* End: Live Scaled A4 Preview (~55%, desktop sticky) */}
        <section
          aria-label="Live A4 sheet preview"
          className="hidden lg:block lg:col-span-7 sticky top-20 bg-subtle/60 border border-hairline rounded-lg p-5 overflow-hidden"
        >
          <div className="flex items-center justify-between mb-3 text-xs text-ink-secondary gap-2">
            <span className="font-mono uppercase tracking-wider">Live A4 Sheet</span>
            <span className="text-[11px]">
              {pendingCount > 0 ? (
                <span className="text-warn-text font-medium">
                  Dashed amber = {pendingCount} pending (showing original until accepted)
                </span>
              ) : (
                <span className="text-diff-add-text font-medium">All changes finalized</span>
              )}
            </span>
          </div>
          <LiveA4Preview
            tailored={tailored}
            templateId={templateId}
            layout={layout}
            decisions={decisions}
            highlightedBulletId={hoveredBulletId ?? currentItem?.id}
            scale={0.72}
          />
        </section>
      </div>

      {/* Mobile & Tablet sticky review bar (flush with bottom nav on <md, flush at bottom on md..lg) */}
      <div className="lg:hidden fixed bottom-14 md:bottom-0 start-0 md:start-[70px] end-0 z-20 bg-surface/95 backdrop-blur-md border-t border-hairline shadow-lg px-3 py-2 flex items-center justify-between gap-2">
        <div className="min-w-0 shrink-0">
          <p className="text-[10px] font-mono text-ink-muted leading-none">
            #{currentIdx + 1} active
          </p>
          <p className="text-[11px] font-mono font-medium text-ink leading-tight mt-0.5">
            {reviewedCount}/{items.length} rev.
          </p>
        </div>

        {currentItem && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentItem.reverted_to_original}
              onClick={() => applyDecision(currentItem.id, "accepted")}
              className="h-11 px-3 rounded-md bg-diff-add-bg text-diff-add-text border border-emerald-200 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40"
            >
              <Check className="w-3.5 h-3.5" /> Accept
            </button>
            <button
              type="button"
              onClick={() => {
                setEditDraft(decisions[currentItem.id]?.edited_text ?? currentItem.proposed);
                setEditingId(currentItem.id);
              }}
              className="h-11 px-3 rounded-md bg-surface text-ink border border-hairline text-xs font-medium"
            >
              Edit
            </button>
            <button
              type="button"
              disabled={currentItem.reverted_to_original}
              onClick={() => applyDecision(currentItem.id, "rejected")}
              className="h-11 px-3 rounded-md bg-diff-del-bg text-diff-del-text border border-rose-200 text-xs font-medium disabled:opacity-40"
            >
              Reject
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setMobilePreviewOpen(true)}
          aria-label="Preview and export PDF"
          className="h-11 px-3 rounded-md bg-accent text-white text-xs font-medium inline-flex items-center gap-1 shrink-0"
        >
          <FileDown className="w-3.5 h-3.5" /> Export
        </button>
      </div>

      {/* Mobile Full-Height A4 Preview Bottom Sheet */}
      {mobilePreviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile A4 PDF Preview"
          className="lg:hidden fixed inset-0 z-50 bg-black/40 flex flex-col justify-end"
          onClick={() => setMobilePreviewOpen(false)}
        >
          <div
            className="bg-canvas rounded-t-2xl border-t border-hairline h-[88vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-hairline bg-surface rounded-t-2xl">
              <span className="text-sm font-semibold text-ink">A4 Preview</span>
              <button
                type="button"
                onClick={() => setMobilePreviewOpen(false)}
                aria-label="Close preview"
                className="p-2 text-ink-muted hover:text-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-3 flex justify-center">
              <LiveA4Preview
                tailored={tailored}
                templateId={templateId}
                layout={layout}
                decisions={decisions}
                scale={0.46}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
