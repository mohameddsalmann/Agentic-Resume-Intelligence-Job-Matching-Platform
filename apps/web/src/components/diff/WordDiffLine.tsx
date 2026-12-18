"use client";

import { useMemo, useState } from "react";
import { computeChangeRatio, computeWordDiff } from "@/lib/diff";

interface WordDiffLineProps {
  original: string;
  proposed: string;
  mode?: "inline" | "after";
}

const HEAVY_REWRITE_THRESHOLD = 0.42;

export function WordDiffLine({ original, proposed, mode = "inline" }: WordDiffLineProps) {
  const segments = useMemo(() => computeWordDiff(original, proposed), [original, proposed]);
  const changeRatio = useMemo(() => computeChangeRatio(original, proposed), [original, proposed]);
  const isHeavyRewrite = changeRatio > HEAVY_REWRITE_THRESHOLD;

  const [overrideView, setOverrideView] = useState<"stacked" | "inline" | null>(null);
  const activeView: "stacked" | "inline" = overrideView ?? (isHeavyRewrite ? "stacked" : "inline");

  if (original.trim() === proposed.trim() || mode === "after") {
    return <p className="text-sm leading-relaxed text-ink">{proposed}</p>;
  }

  return (
    <div className="space-y-2">
      {activeView === "stacked" ? (
        <div className="space-y-2">
          <div className="rounded-md bg-diff-del-bg/45 border border-rose-200/80 border-s-[3px] border-s-rose-400 px-3 py-2">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-diff-del-text">
                Original
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOverrideView("inline");
                }}
                className="text-[11px] font-medium text-ink-muted hover:text-ink underline underline-offset-2 whitespace-nowrap shrink-0"
              >
                Show word diff
              </button>
            </div>
            <p className="text-xs leading-relaxed text-ink-secondary">{original}</p>
          </div>

          <div className="rounded-md bg-diff-add-bg/55 border border-emerald-200/90 border-s-[3px] border-s-emerald-600 px-3 py-2.5">
            <span className="block text-[10px] font-mono uppercase tracking-wider font-bold text-diff-add-text mb-1">
              Proposed rewrite
            </span>
            <p className="text-sm leading-relaxed text-ink">{proposed}</p>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <p className="text-sm leading-relaxed text-ink">
            {segments.map((seg, i) => {
              if (seg.added) {
                return (
                  <ins
                    key={i}
                    className="no-underline rounded-[3px] px-0.5 bg-diff-add-bg text-diff-add-text"
                  >
                    {seg.value}
                  </ins>
                );
              }
              if (seg.removed) {
                return (
                  <del
                    key={i}
                    className="rounded-[3px] px-0.5 bg-diff-del-bg text-diff-del-text line-through decoration-rose-400/70"
                  >
                    {seg.value}
                  </del>
                );
              }
              return <span key={i}>{seg.value}</span>;
            })}
          </p>
          {isHeavyRewrite && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOverrideView("stacked");
                }}
                className="text-[11px] font-medium text-ink-muted hover:text-ink underline underline-offset-2 whitespace-nowrap shrink-0"
              >
                Switch to Before / After view
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
