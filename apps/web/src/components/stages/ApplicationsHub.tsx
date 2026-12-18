"use client";

import { ArrowRight, CheckCircle2, Database, FolderKanban } from "lucide-react";
import type { CandidateProfile, SessionSummaryItem } from "@/lib/schemas";
import { STAGE_THEMES } from "@/lib/stageThemes";
import { getStatusBadge } from "@/lib/status";
import { cn, formatRelativeDate } from "@/lib/utils";

interface ApplicationsHubProps {
  pipeline: SessionSummaryItem[];
  profile?: CandidateProfile | null;
  onOpenSession?: (sessionId: string) => void;
}

export function ApplicationsHub({ pipeline, profile, onOpenSession }: ApplicationsHubProps) {
  const theme = STAGE_THEMES[8];
  const verifiedBullets = (profile?.experience ?? []).flatMap((exp) =>
    exp.bullets.map((b) => ({
      id: b.id,
      company: exp.company,
      title: exp.title,
      text: b.text,
      anchor: b.source_span.line ? `P${b.source_span.page ?? 1}:L${b.source_span.line}` : "",
    }))
  );

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-5">
      <div>
        <p className={cn("text-[11px] font-mono uppercase tracking-wider font-bold mb-1", theme.eyebrowClass)}>
          08 / Applications Hub &amp; Achievement Bank
        </p>
        <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-ink">
          Saved Versions &amp; Verified Repository
        </h1>
        <p className="text-sm text-ink-secondary mt-1">
          Every tailored CV version linked back to verified accomplishments. Hybrid{" "}
          <code className="font-mono text-xs bg-subtle px-1 py-0.5 rounded">pgvector</code> + BM25
          retrieval across your full history ships in Phase 3 (v3).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className={cn("lg:col-span-6 bg-surface border border-hairline rounded-xl p-5 space-y-3 shadow-sm", theme.borderTopClass)}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-accent" />
              Tailored Applications Pipeline
            </h2>
            <span className="text-[11px] font-mono text-ink-muted">v2 full tracking</span>
          </div>

          <ul className="divide-y divide-hairline border border-hairline rounded-md overflow-hidden">
            {pipeline.length === 0 ? (
              <li className="p-4 text-xs text-ink-muted">No saved applications yet.</li>
            ) : (
              pipeline.map((item) => {
                const badge = getStatusBadge(item.status);
                return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onOpenSession?.(item.id)}
                    className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-start hover:bg-subtle/70"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">
                        {item.company_name ? `${item.company_name} — ` : ""}
                        {item.target_role || "Untitled"}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <span
                          className={cn(
                            "px-1.5 py-0.5 rounded text-[10px] font-medium border",
                            badge.cls
                          )}
                        >
                          {badge.label}
                        </span>
                        <span className="text-[11px] text-ink-muted">
                          {formatRelativeDate(item.created_at)}
                        </span>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "text-xs font-mono shrink-0 inline-flex items-center gap-1",
                        item.status === "completed" ? "text-diff-add-text" : "text-ink-muted"
                      )}
                    >
                      {typeof item.coverage_after === "number" ? `${item.coverage_after}%` : ""}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                </li>
                );
              })
            )}
          </ul>
        </section>

        <section className={cn("lg:col-span-6 bg-surface border border-hairline rounded-xl p-5 space-y-3 shadow-sm", theme.borderTopClass)}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Database className="w-4 h-4 text-accent" />
              Achievement Repository
            </h2>
            <span className="text-[11px] font-mono text-ink-muted">
              pgvector hybrid search · v3
            </span>
          </div>

          <div className="space-y-2.5">
            {verifiedBullets.length === 0 ? (
              <p className="text-xs text-ink-muted border border-dashed border-hairline rounded-md p-4">
                Verified bullets from your Master Profile will appear here automatically.
              </p>
            ) : (
              verifiedBullets.map((item) => (
                <article
                  key={item.id}
                  className="p-3.5 rounded-md bg-subtle/40 border border-hairline space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-ink-secondary">
                      {item.title} · {item.company}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-diff-add-text whitespace-nowrap shrink-0">
                      {item.anchor && (
                        <span className="font-mono text-ink-muted bg-surface border border-hairline px-1.5 py-0.5 rounded whitespace-nowrap">
                          CV {item.anchor}
                        </span>
                      )}
                      <CheckCircle2 className="w-3 h-3 shrink-0" /> Source fact
                    </span>
                  </div>
                  <p className="text-xs text-ink leading-relaxed">{item.text}</p>
                </article>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
