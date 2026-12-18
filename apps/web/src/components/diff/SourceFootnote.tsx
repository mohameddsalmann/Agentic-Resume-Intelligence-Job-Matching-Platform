"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpenCheck, X } from "lucide-react";

interface SourceFootnoteProps {
  sourceQuote: string;
  clarificationIds?: string[];
  clarificationText?: string;
  rationale?: string;
}

export function SourceFootnote({
  sourceQuote,
  clarificationIds = [],
  clarificationText,
  rationale,
}: SourceFootnoteProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div className="relative inline-block" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-accent transition-colors"
      >
        <BookOpenCheck className="w-3 h-3" />
        Source
        {clarificationIds.length > 0 && (
          <span className="font-mono text-[10px] text-accent">+{clarificationIds.join(",")}</span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Anti-fabrication source citation"
          className="absolute z-40 start-0 bottom-full mb-2 w-72 sm:w-80 bg-surface border border-hairline rounded-lg p-3 shadow-lg text-start"
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
              Grounded Evidence
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close source citation"
              className="text-ink-muted hover:text-ink"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {sourceQuote && (
            <div className="mb-2">
              <p className="text-[10px] font-medium text-ink-muted mb-0.5">Original CV line</p>
              <blockquote className="text-xs text-ink bg-subtle border-s-2 border-accent ps-2 py-1 rounded-e">
                {sourceQuote}
              </blockquote>
            </div>
          )}
          {clarificationText && (
            <div className="mb-2">
              <p className="text-[10px] font-medium text-ink-muted mb-0.5">Clarifier answer</p>
              <p className="text-xs text-diff-add-text bg-diff-add-bg px-2 py-1 rounded">
                {clarificationText}
              </p>
            </div>
          )}
          {rationale && <p className="text-[11px] text-ink-secondary">{rationale}</p>}
        </div>
      )}
    </div>
  );
}
