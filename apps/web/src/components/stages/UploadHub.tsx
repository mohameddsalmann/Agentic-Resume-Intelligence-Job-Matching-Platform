"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Eye,
  FileCheck2,
  FileText,
  Link2,
  Loader2,
  Upload,
} from "lucide-react";
import type { SavedMasterProfileSummary } from "@/lib/api";
import type { SessionSummaryItem } from "@/lib/schemas";
import { STAGE_THEMES } from "@/lib/stageThemes";
import { getStatusBadge } from "@/lib/status";
import { cn, formatRelativeDate } from "@/lib/utils";

interface UploadHubProps {
  pipeline: SessionSummaryItem[];
  savedMaster?: SavedMasterProfileSummary | null;
  onStartSession?: (params: {
    file: File | null;
    useSavedMaster?: boolean;
    targetRole: string;
    companyName: string;
    jdSourceUrl: string;
    jdRawText: string;
    deepVision: boolean;
  }) => Promise<void>;
  onOpenSession?: (sessionId: string) => void;
  previewEnabled?: boolean;
  error?: string | null;
}

export function UploadHub({
  pipeline,
  savedMaster = null,
  onStartSession,
  onOpenSession,
  previewEnabled = false,
  error,
}: UploadHubProps) {
  const theme = STAGE_THEMES[1];
  const [file, setFile] = useState<File | null>(null);
  const [useSavedMaster, setUseSavedMaster] = useState(false);
  const [deepVision, setDeepVision] = useState(false);
  const [targetRole, setTargetRole] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [jdSourceUrl, setJdSourceUrl] = useState("");
  const [jdRawText, setJdRawText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const onDrop = useCallback((accepted: File[]) => {
    const f = accepted[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      setLocalError("File exceeds the 5 MB limit.");
      return;
    }
    setLocalError(null);
    setUseSavedMaster(false);
    setFile(f);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: false,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file && !useSavedMaster) {
      setLocalError("Upload your PDF or DOCX resume (or select your saved Master Profile).");
      return;
    }
    if (!onStartSession) return;
    setLocalError(null);
    setSubmitting(true);
    try {
      await onStartSession({
        file: useSavedMaster ? null : file,
        useSavedMaster,
        targetRole,
        companyName,
        jdSourceUrl,
        jdRawText,
        deepVision,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const completedCount = pipeline.filter((s) => s.status === "completed").length;
  const activeCount = pipeline.filter(
    (s) => s.status !== "completed" && s.status !== "failed"
  ).length;
  const avgAfter = (() => {
    const vals = pipeline
      .map((s) => s.coverage_after)
      .filter((v): v is number => typeof v === "number");
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  })();

  const shownError = localError || error;

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className={cn("text-[11px] font-mono uppercase tracking-wider font-bold mb-1", theme.eyebrowClass)}>
            01 / Workspace &amp; Upload Hub
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-ink">
            Master CV Workspace
          </h1>
          <p className="text-sm text-ink-secondary mt-1 max-w-xl">
            Upload your resume once, reuse your verified Master Profile in 0ms for new roles, and
            tailor grounded versions with zero fabrication.
          </p>
        </div>
        {previewEnabled && (
          <Link
            href="/preview"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-surface border border-strong-border text-ink hover:bg-subtle transition-colors self-start md:self-auto whitespace-nowrap shrink-0"
          >
            <Eye className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0" />
            Explore 8-Stage UI Preview
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Start: Master CV Hub dropzone + JD input */}
        <form
          onSubmit={handleSubmit}
          className={cn("lg:col-span-7 bg-surface border border-hairline rounded-xl p-6 space-y-4 shadow-sm", theme.borderTopClass)}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-ink">Master CV Hub</h2>
            <span className={cn("text-[11px] font-mono px-2 py-0.5 rounded-md border font-semibold whitespace-nowrap shrink-0", theme.badgeClass)}>
              PDF / DOCX · max 5 MB
            </span>
          </div>

          {/* 0ms Saved Master Profile Reuse Card */}
          {savedMaster?.exists && (
            <button
              type="button"
              onClick={() => {
                const next = !useSavedMaster;
                setUseSavedMaster(next);
                if (next) setFile(null);
              }}
              aria-pressed={useSavedMaster}
              className={cn(
                "w-full p-3.5 rounded-xl border text-start flex items-center justify-between gap-3 transition-all",
                useSavedMaster
                  ? "bg-[#EAF0FE] border-[#1D4ED8] ring-1 ring-[#1D4ED8]/30"
                  : "bg-subtle/60 border-strong-border hover:bg-subtle"
              )}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span
                  className={cn(
                    "w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors",
                    useSavedMaster ? "bg-[#1D4ED8] border-[#1D4ED8] text-white" : "bg-white border-strong-border"
                  )}
                >
                  {useSavedMaster && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </span>
                <span className="min-w-0">
                  <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                    <FileCheck2 className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                    Reuse saved Master Profile (0ms parse skip)
                  </span>
                  <span className="block text-[11px] text-ink-secondary truncate mt-0.5">
                    {savedMaster.full_name || "Saved profile"} · {savedMaster.source_filename || "Verified CV"} · {savedMaster.completeness_score ?? 0}% complete
                  </span>
                </span>
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-white border border-hairline text-[#1D4ED8] font-bold shrink-0">
                Instant
              </span>
            </button>
          )}

          {!useSavedMaster && (
            <>
              <div
                {...getRootProps()}
                className={cn(
                  "border-2 border-dashed rounded-xl px-5 py-7 text-center cursor-pointer transition-colors",
                  isDragActive
                    ? "border-[#1E3A5F] bg-[#EBF1F8]"
                    : file
                      ? "border-emerald-400 bg-diff-add-bg/50"
                      : "border-strong-border bg-subtle/40 hover:bg-subtle hover:border-[#466D9B]"
                )}
              >
                <input {...getInputProps()} />
                {file ? (
                  <div className="flex flex-col items-center gap-1.5">
                    <FileText className="w-6 h-6 text-[#047857]" />
                    <p className="text-sm font-semibold text-ink">{file.name}</p>
                    <p className="text-xs text-ink-muted">
                      {(file.size / 1024).toFixed(0)} KB · Click or drop to replace
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1.5">
                    <span className="w-10 h-10 rounded-xl bg-[#EBF1F8] text-[#1E3A5F] flex items-center justify-center mb-1">
                      <Upload className="w-5 h-5" />
                    </span>
                    <p className="text-sm font-semibold text-ink">
                      {isDragActive ? "Drop your CV here" : "Drag & drop your CV, or click to browse"}
                    </p>
                    <p className="text-xs text-ink-muted">
                      Preserves embedded LinkedIn/GitHub hyperlinks + automatic 8-check quality gate
                    </p>
                  </div>
                )}
              </div>

              <label className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg bg-subtle/60 border border-hairline cursor-pointer hover:border-strong-border transition-colors">
                <input
                  type="checkbox"
                  checked={deepVision}
                  onChange={(e) => setDeepVision(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-strong-border accent-[#0F766E]"
                />
                <span className="text-xs leading-snug">
                  <strong className="font-semibold text-ink">Enhanced visual scan</strong>
                  <span className="block text-ink-muted">
                    Uses Gemini Vision{" "}
                    <span className="font-mono text-[10px]">(Tier 2 VLM)</span> for scanned, Canva,
                    or multi-column Arabic/English CVs.
                  </span>
                </span>
              </label>
            </>
          )}

          {/* Optional upfront JD details — triggers parallel JD parsing! */}
          <div className="pt-3 border-t border-hairline space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs font-semibold text-ink">
                Target Job (paste now for parallel parsing)
              </p>
              <span className="text-[10px] font-mono text-[#047857] bg-diff-add-bg px-2 py-0.5 rounded-md font-semibold whitespace-nowrap shrink-0">
                Saves 1 LLM round-trip
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="target-role" className="block text-[11px] font-medium text-ink-secondary mb-1">
                  Target Role
                </label>
                <input
                  id="target-role"
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="e.g. Senior AI Engineer"
                  className="w-full h-9 px-3 text-sm bg-surface border border-strong-border rounded-lg placeholder:text-ink-muted/70 focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="company-name" className="block text-[11px] font-medium text-ink-secondary mb-1">
                  Company
                </label>
                <input
                  id="company-name"
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Veroke"
                  className="w-full h-9 px-3 text-sm bg-surface border border-strong-border rounded-lg placeholder:text-ink-muted/70 focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="jd-url"
                className="flex items-center gap-1 text-[11px] font-medium text-ink-secondary mb-1"
              >
                <Link2 className="w-3 h-3" /> Job Posting URL
              </label>
              <input
                id="jd-url"
                type="url"
                value={jdSourceUrl}
                onChange={(e) => setJdSourceUrl(e.target.value)}
                placeholder="https://company.com/careers/..."
                className="w-full h-9 px-3 text-sm bg-surface border border-strong-border rounded-lg placeholder:text-ink-muted/70 focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="jd-text" className="block text-[11px] font-medium text-ink-secondary mb-1">
                Or paste Job Description text
              </label>
              <textarea
                id="jd-text"
                value={jdRawText}
                onChange={(e) => setJdRawText(e.target.value)}
                rows={3}
                placeholder="Paste responsibilities and requirements..."
                className="w-full px-3 py-2 text-sm bg-surface border border-strong-border rounded-lg resize-y placeholder:text-ink-muted/70 focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          </div>

          {shownError && (
            <div
              role="alert"
              className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-diff-del-bg border border-rose-300 text-xs font-medium text-diff-del-text"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{shownError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !onStartSession}
            className={cn(
              "w-full min-h-11 py-2.5 px-4 rounded-lg text-sm font-display font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap",
              theme.btnClass
            )}
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {useSavedMaster ? "Launching with saved profile..." : "Uploading & starting fast scan..."}
              </>
            ) : (
              <>
                {useSavedMaster ? "Reuse Profile & Analyze Job" : "Parse & Verify CV"}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* End: Target Applications Pipeline list */}
        <section className="lg:col-span-5 bg-surface border border-hairline rounded-xl p-6 flex flex-col shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-display font-bold text-ink">Target Applications Pipeline</h2>
            <span className="text-[11px] font-mono font-semibold text-ink-muted">{pipeline.length} items</span>
          </div>

          {pipeline.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 border border-dashed border-strong-border rounded-xl bg-subtle/40">
              <FileText className="w-6 h-6 text-[#1E3A5F] mb-2" />
              <p className="text-sm font-semibold text-ink">No tailored sessions yet</p>
              <p className="text-xs text-ink-muted mt-1 max-w-xs">
                Upload your CV to start your first verified tailoring session. Checkpoints persist
                across tabs and devices.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-hairline border border-hairline rounded-xl overflow-hidden">
              {pipeline.map((item) => {
                const badge = getStatusBadge(item.status);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onOpenSession?.(item.id)}
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-start hover:bg-subtle/80 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">
                          {item.company_name ? `${item.company_name} — ` : ""}
                          {item.target_role || "Untitled CV Review"}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className={cn(
                              "px-1.5 py-0.5 rounded text-[10px] font-semibold border",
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
                      <div className="text-end shrink-0">
                        {typeof item.coverage_after === "number" ? (
                          <span className="text-sm font-mono font-bold text-[#047857]">
                            {item.coverage_after}%
                          </span>
                        ) : typeof item.coverage_before === "number" ? (
                          <span className="text-sm font-mono font-semibold text-ink-secondary">
                            {item.coverage_before}%
                          </span>
                        ) : (
                          <ArrowRight className="w-4 h-4 text-ink-muted" />
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="pt-4">
            <div className="rounded-xl bg-[#010625] text-white p-4 space-y-2">
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#C6D9E1] font-semibold">
                Fast Grounded Pipeline
              </p>
              <ol className="space-y-1.5 text-xs text-slate-200 list-decimal ps-4">
                <li>Gemini 3.1 Flash Lite primary (~1–7s, non-truncating) + Groq + OpenRouter failover.</li>
                <li>Two durable LangGraph pauses let you verify facts &amp; select multi-choice checkboxes.</li>
                <li>2-layer audit verifies every number, skill &amp; verb in code — ungrounded edits auto-revert.</li>
              </ol>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Quick Stats Strip */}
      <section
        aria-label="Workspace quick stats"
        className="bg-surface border border-hairline rounded-xl px-5 sm:px-6 py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 shadow-sm"
      >
        <div>
          <p className="text-[11px] font-semibold text-ink-muted uppercase tracking-wide">Tailored exports</p>
          <p className="text-2xl font-display font-extrabold text-[#047857] mt-0.5">{completedCount}</p>
        </div>
        <div className="border-t sm:border-t-0 sm:border-s border-hairline pt-3 sm:pt-0 sm:ps-4">
          <p className="text-[11px] font-semibold text-ink-muted uppercase tracking-wide">Active sessions</p>
          <p className="text-2xl font-display font-extrabold text-[#1E3A5F] mt-0.5">{activeCount}</p>
        </div>
        <div className="border-t sm:border-t-0 sm:border-s border-hairline pt-3 sm:pt-0 sm:ps-4">
          <p className="text-[11px] font-semibold text-ink-muted uppercase tracking-wide">
            Avg. completed coverage
          </p>
          <p className="text-2xl font-display font-extrabold text-ink mt-0.5">
            {avgAfter !== null ? `${avgAfter}%` : "—"}
          </p>
          <p className="text-[10px] text-ink-muted">
            {completedCount} tailored {completedCount === 1 ? "session" : "sessions"}
          </p>
        </div>
      </section>
    </div>
  );
}
