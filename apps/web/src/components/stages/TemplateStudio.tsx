"use client";

import { useState } from "react";
import { Check, Copy, Download, FileCode2, Loader2, Printer } from "lucide-react";
import type { TailoredCV, TemplateId } from "@/lib/schemas";
import { useWorkbenchStore } from "@/stores/workbenchStore";
import { LiveA4Preview } from "@/components/cv/LiveA4Preview";
import { STAGE_THEMES } from "@/lib/stageThemes";
import { cn } from "@/lib/utils";

interface TemplateStudioProps {
  tailored: TailoredCV;
  onExport?: (format: "pdf" | "markdown") => Promise<void>;
  onSettingsChange?: () => void;
  isPreview?: boolean;
}

const TEMPLATES: Array<{ id: TemplateId; name: string; subtitle: string; previewFont: string }> = [
  {
    id: "classic_harvard",
    name: "Classic Harvard",
    subtitle: "Serif headings · crisp horizontal rules · single column",
    previewFont: "font-serif",
  },
  {
    id: "modern_minimal",
    name: "Modern Minimal",
    subtitle: "Clean sans-serif · subtle slate rule · single column",
    previewFont: "font-sans",
  },
];

export function TemplateStudio({
  tailored,
  onExport,
  onSettingsChange,
  isPreview = false,
}: TemplateStudioProps) {
  const theme = STAGE_THEMES[7];
  const { templateId, setTemplateId, layout, setLayout, decisions } = useWorkbenchStore();
  const [exporting, setExporting] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleExport = async (format: "pdf" | "markdown") => {
    setNotice(null);
    if (isPreview || !onExport) {
      if (format === "pdf") {
        window.print();
        return;
      }
      setNotice("Connect Supabase & FastAPI to export server-rendered files.");
      return;
    }
    setExporting(format);
    try {
      await onExport(format);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(null);
    }
  };

  const handleCopyMarkdown = async () => {
    const p = tailored.profile;
    const mdLines = [
      `# ${p.contact.full_name}`,
      p.contact.headline ? `**${p.contact.headline}**` : "",
      [p.contact.email, p.contact.phone, p.contact.location, p.contact.linkedin, p.contact.github]
        .filter(Boolean)
        .join(" | "),
      "",
      "## Summary",
      decisions.__summary__?.decision === "rejected"
        ? tailored.summary_original
        : decisions.__summary__?.edited_text || tailored.summary_proposed,
      "",
      "## Skills",
      (tailored.reordered_skills.length ? tailored.reordered_skills : p.skills).join(", "),
    ];
    await navigator.clipboard.writeText(mdLines.filter((l) => l !== undefined).join("\n"));
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1800);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-4">
      <div className="no-print">
        <p className={cn("text-[11px] font-mono uppercase tracking-wider font-bold", theme.eyebrowClass)}>
          07 / Live A4 Preview &amp; Template Studio
        </p>
        <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-ink mt-0.5">
          Finalize &amp; Export ATS-Safe CV
        </h1>
        <p className="text-sm text-ink-secondary mt-1">
          Every template is strictly single-column with zero skill bars, icons, or layout tables so
          ATS parsers read your CV cleanly.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Control Rail */}
        <aside className="no-print lg:col-span-4 space-y-4">
          <div className="bg-surface border border-hairline rounded-lg p-5 space-y-3">
            <h2 className="text-sm font-semibold text-ink">Templates</h2>
            <div className="grid grid-cols-2 gap-3">
              {TEMPLATES.map((tpl) => {
                const selected = templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setTemplateId(tpl.id);
                      onSettingsChange?.();
                    }}
                    className={cn(
                      "rounded-lg border p-2.5 text-start transition-colors",
                      selected
                        ? "border-accent bg-accent-soft/50 ring-1 ring-accent-border"
                        : "border-hairline bg-surface hover:bg-subtle/60"
                    )}
                  >
                    {/* Tiny honest wireframe thumbnail */}
                    <div className="aspect-[210/297] rounded border border-hairline bg-white p-2 mb-2 flex flex-col gap-1.5">
                      <div
                        className={cn(
                          "h-2 w-2/3 rounded-sm bg-zinc-800",
                          tpl.id === "classic_harvard" ? "mx-auto" : "border-s-2 border-accent"
                        )}
                      />
                      <div className="h-[1px] bg-zinc-300 w-full" />
                      <div className="h-1 w-full bg-zinc-200 rounded-sm" />
                      <div className="h-1 w-5/6 bg-zinc-200 rounded-sm" />
                      <div className="h-1 w-1/3 bg-zinc-400 rounded-sm mt-1" />
                      <div className="h-1 w-full bg-zinc-100 rounded-sm" />
                      <div className="h-1 w-11/12 bg-zinc-100 rounded-sm" />
                      <div className="h-1 w-4/5 bg-zinc-100 rounded-sm" />
                    </div>
                    <p className={cn("text-xs font-semibold text-ink", tpl.previewFont)}>
                      {tpl.name}
                    </p>
                    <p className="text-[10px] text-ink-muted leading-snug mt-0.5">{tpl.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-surface border border-hairline rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-semibold text-ink">Layout Controls</h2>

            <div className="space-y-1.5">
              <span className="text-xs text-ink-secondary">Spacing / Density</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(["compact", "normal", "relaxed"] as const).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setLayout({ density: val });
                      onSettingsChange?.();
                    }}
                    className={cn(
                      "h-8 rounded-md text-xs font-medium border capitalize",
                      layout.density === val
                        ? "bg-accent-soft text-accent border-accent-border"
                        : "bg-surface text-ink-secondary border-hairline hover:bg-subtle"
                    )}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs text-ink-secondary">Page Margins</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(["narrow", "normal", "wide"] as const).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setLayout({ margins: val });
                      onSettingsChange?.();
                    }}
                    className={cn(
                      "h-8 rounded-md text-xs font-medium border capitalize",
                      layout.margins === val
                        ? "bg-accent-soft text-accent border-accent-border"
                        : "bg-surface text-ink-secondary border-hairline hover:bg-subtle"
                    )}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="font-scale" className="text-ink-secondary">
                  Typography Scale
                </label>
                <span className="font-mono text-ink">{Math.round(layout.font_scale * 100)}%</span>
              </div>
              <input
                id="font-scale"
                type="range"
                min={0.85}
                max={1.15}
                step={0.05}
                value={layout.font_scale}
                onChange={(e) => {
                  setLayout({ font_scale: parseFloat(e.target.value) });
                  onSettingsChange?.();
                }}
                className="w-full accent-accent"
              />
            </div>
          </div>

          <div className="bg-surface border border-hairline rounded-lg p-5 space-y-2.5">
            <button
              type="button"
              disabled={exporting === "pdf"}
              onClick={() => handleExport("pdf")}
              className={cn(
                "w-full min-h-11 py-2.5 px-4 rounded-lg text-sm font-display font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap",
                theme.btnClass
              )}
            >
              {exporting === "pdf" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPreview ? (
                <Printer className="w-4 h-4" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Export PDF
            </button>
            <p className="text-[10px] font-mono text-ink-muted text-center">
              Rendered single-column A4 via WeasyPrint
            </p>

            <button
              type="button"
              disabled
              title="DOCX export lands in Phase 2 (v2)"
              className="w-full h-9 rounded-md bg-subtle text-ink-muted border border-hairline text-xs font-medium inline-flex items-center justify-center gap-2 cursor-not-allowed"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              Download DOCX (Phase 2)
            </button>

            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="w-full h-9 rounded-md bg-surface hover:bg-subtle text-ink border border-hairline text-xs font-medium inline-flex items-center justify-center gap-2"
            >
              {copiedMd ? (
                <>
                  <Check className="w-3.5 h-3.5 text-diff-add-text" /> Copied Markdown
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copy Markdown
                </>
              )}
            </button>

            {notice && <p className="text-xs text-warn-text pt-1">{notice}</p>}
          </div>
        </aside>

        {/* Right Live A4 Preview Sheet */}
        <section className="lg:col-span-8 bg-subtle/60 border border-hairline rounded-lg p-4 sm:p-6 overflow-auto">
          <div className="hidden xl:block">
            <LiveA4Preview
              tailored={tailored}
              templateId={templateId}
              layout={layout}
              decisions={decisions}
              scale={0.8}
            />
          </div>
          <div className="hidden sm:block xl:hidden">
            <LiveA4Preview
              tailored={tailored}
              templateId={templateId}
              layout={layout}
              decisions={decisions}
              scale={0.62}
            />
          </div>
          <div className="sm:hidden">
            <LiveA4Preview
              tailored={tailored}
              templateId={templateId}
              layout={layout}
              decisions={decisions}
              scale={0.42}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
