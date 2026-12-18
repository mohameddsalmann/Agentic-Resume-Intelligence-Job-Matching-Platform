"use client";

import type { DecisionEntry } from "@/stores/workbenchStore";
import type { LayoutSettings, TailoredCV, TemplateId } from "@/lib/schemas";
import { cn } from "@/lib/utils";

interface LiveA4PreviewProps {
  tailored: TailoredCV;
  templateId: TemplateId;
  layout: LayoutSettings;
  decisions: Record<string, DecisionEntry>;
  highlightedBulletId?: string | null;
  scale?: number;
  direction?: "ltr" | "rtl";
}

function resolveText(
  id: string,
  original: string,
  proposed: string,
  decisions: Record<string, DecisionEntry>
): { text: string; isPending: boolean } {
  const entry = decisions[id];
  if (!entry || entry.decision === "pending") {
    return { text: original, isPending: original.trim() !== proposed.trim() };
  }
  if (entry.decision === "rejected") return { text: original, isPending: false };
  if (entry.decision === "edited" && entry.edited_text?.trim()) {
    return { text: entry.edited_text.trim(), isPending: false };
  }
  return { text: proposed, isPending: false };
}

function compactDisplayUrl(raw: string): string {
  return raw.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

const MARGIN_PAD: Record<LayoutSettings["margins"], string> = {
  narrow: "10mm",
  normal: "14mm",
  wide: "18mm",
};

const GAP_SIZE: Record<LayoutSettings["density"], string> = {
  compact: "0.7rem",
  normal: "1rem",
  relaxed: "1.3rem",
};

/** Single-column ATS-safe A4 preview mirroring WeasyPrint PDF HTML/CSS closely.
 * Zero skill bars, zero decorative icons inside the sheet body, zero layout tables. */
export function LiveA4Preview({
  tailored,
  templateId,
  layout,
  decisions,
  highlightedBulletId,
  scale = 0.72,
  direction = "ltr",
}: LiveA4PreviewProps) {
  const { profile } = tailored;
  const rewritesById = new Map(tailored.bullet_rewrites.map((b) => [b.id, b]));
  const summaryResolved = resolveText(
    "__summary__",
    tailored.summary_original,
    tailored.summary_proposed,
    decisions
  );
  const summaryText = summaryResolved.text;
  const contactParts = [
    profile.contact.email,
    profile.contact.phone,
    profile.contact.location,
    profile.contact.linkedin ? compactDisplayUrl(profile.contact.linkedin) : "",
    profile.contact.github ? compactDisplayUrl(profile.contact.github) : "",
    profile.contact.portfolio ? compactDisplayUrl(profile.contact.portfolio) : "",
  ].filter(Boolean);

  const isHarvard = templateId === "classic_harvard";
  const skills = tailored.reordered_skills.length > 0 ? tailored.reordered_skills : profile.skills;

  return (
    <div
      className="flex justify-center overflow-hidden"
      style={{
        height: `calc(297mm * ${scale})`,
      }}
    >
      <article
        dir={direction}
        aria-label="Live A4 resume preview"
        className={cn("a4-sheet origin-top shrink-0", isHarvard ? "font-serif" : "font-sans")}
        style={{
          transform: `scale(${scale})`,
          padding: MARGIN_PAD[layout.margins],
          fontSize: `${10 * layout.font_scale}pt`,
          lineHeight: layout.density === "compact" ? 1.28 : layout.density === "relaxed" ? 1.5 : 1.38,
        }}
      >
        <header
          className={cn(
            "mb-3",
            isHarvard
              ? "text-center border-b border-zinc-900 pb-2"
              : "text-start border-s-[3px] border-accent ps-3"
          )}
        >
          <h1 className="text-[18pt] font-bold tracking-tight text-zinc-900 leading-tight">
            {profile.contact.full_name || "Your Name"}
          </h1>
          {profile.contact.headline && (
            <p className="text-[10.5pt] text-zinc-700 mt-0.5">{profile.contact.headline}</p>
          )}
          <p className="text-[8.1pt] text-zinc-600 mt-1 whitespace-nowrap overflow-hidden text-ellipsis">
            {contactParts.join(" · ")}
          </p>
        </header>

        {summaryText && (
          <section style={{ marginBottom: GAP_SIZE[layout.density] }}>
            <h2
              className={cn(
                "text-[9pt] font-bold uppercase tracking-wider pb-0.5 mb-1.5 border-b",
                isHarvard
                  ? "text-zinc-900 border-zinc-900"
                  : "text-accent border-slate-300"
              )}
            >
              Summary
            </h2>
            <p
              className={cn(
                "text-[9.4pt] text-zinc-800",
                summaryResolved.isPending && "border-s-2 border-dashed border-amber-400 ps-2"
              )}
            >
              {summaryText}
            </p>
          </section>
        )}

        {!isHarvard && skills.length > 0 && (
          <section style={{ marginBottom: GAP_SIZE[layout.density] }}>
            <h2 className="text-[9pt] font-bold uppercase tracking-wider text-accent border-b border-slate-300 pb-0.5 mb-1.5">
              Core Skills
            </h2>
            <p className="text-[9.2pt] text-zinc-800">{skills.join(", ")}</p>
          </section>
        )}

        {profile.experience.length > 0 && (
          <section style={{ marginBottom: GAP_SIZE[layout.density] }}>
            <h2
              className={cn(
                "text-[9pt] font-bold uppercase tracking-wider pb-0.5 mb-1.5 border-b",
                isHarvard ? "text-zinc-900 border-zinc-900" : "text-accent border-slate-300"
              )}
            >
              Experience
            </h2>
            <div className="space-y-2.5">
              {profile.experience.map((exp) => (
                <div key={exp.id}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[9.8pt] font-bold text-zinc-900">
                      {isHarvard
                        ? `${exp.company}${exp.location ? ` — ${exp.location}` : ""}`
                        : `${exp.title} — ${exp.company}`}
                    </span>
                    <span className="text-[8.6pt] text-zinc-600 shrink-0">
                      {exp.start_date}
                      {exp.end_date ? ` – ${exp.end_date}` : ""}
                    </span>
                  </div>
                  <p className="text-[9pt] text-zinc-700">
                    {isHarvard ? exp.title : exp.location}
                  </p>
                  <ul className="list-disc ps-4 mt-1 space-y-0.5">
                    {exp.bullets.map((b) => {
                      const rw = rewritesById.get(b.id);
                      const resolved = rw
                        ? resolveText(b.id, rw.original, rw.proposed, decisions)
                        : { text: b.text, isPending: false };
                      const isHot = highlightedBulletId === b.id;
                      return (
                        <li
                          key={b.id}
                          className={cn(
                            "text-[9.2pt] text-zinc-800 rounded px-1 -mx-1 transition-colors",
                            isHot && "bg-accent-soft ring-1 ring-accent-border",
                            resolved.isPending && "border-s-2 border-dashed border-amber-400 ps-1.5"
                          )}
                        >
                          {resolved.text}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {profile.projects.length > 0 && (
          <section style={{ marginBottom: GAP_SIZE[layout.density] }}>
            <h2
              className={cn(
                "text-[9pt] font-bold uppercase tracking-wider pb-0.5 mb-1.5 border-b",
                isHarvard ? "text-zinc-900 border-zinc-900" : "text-accent border-slate-300"
              )}
            >
              Projects
            </h2>
            <div className="space-y-2">
              {profile.projects.map((proj) => (
                <div key={proj.id}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[9.6pt] font-bold text-zinc-900">{proj.name}</span>
                    {proj.url && (
                      <span className="text-[8.2pt] text-zinc-500">
                        {compactDisplayUrl(proj.url)}
                      </span>
                    )}
                  </div>
                  {proj.technologies.length > 0 && (
                    <p className="text-[8.6pt] text-zinc-600">{proj.technologies.join(", ")}</p>
                  )}
                  {proj.bullets.length > 0 ? (
                    <ul className="list-disc ps-4 mt-0.5 space-y-0.5">
                      {proj.bullets.map((b) => {
                        const rw = rewritesById.get(b.id);
                        const resolved = rw
                          ? resolveText(b.id, rw.original, rw.proposed, decisions)
                          : { text: b.text, isPending: false };
                        return (
                          <li key={b.id} className="text-[9.1pt] text-zinc-800">
                            {resolved.text}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-[9.1pt] text-zinc-800">{proj.description}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {isHarvard && skills.length > 0 && (
          <section style={{ marginBottom: GAP_SIZE[layout.density] }}>
            <h2 className="text-[9pt] font-bold uppercase tracking-wider text-zinc-900 border-b border-zinc-900 pb-0.5 mb-1.5">
              Skills
            </h2>
            <p className="text-[9.2pt] text-zinc-800">{skills.join(" · ")}</p>
          </section>
        )}

        {profile.education.length > 0 && (
          <section style={{ marginBottom: GAP_SIZE[layout.density] }}>
            <h2
              className={cn(
                "text-[9pt] font-bold uppercase tracking-wider pb-0.5 mb-1.5 border-b",
                isHarvard ? "text-zinc-900 border-zinc-900" : "text-accent border-slate-300"
              )}
            >
              Education
            </h2>
            {profile.education.map((edu) => (
              <div key={edu.id} className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-[9.6pt] font-bold text-zinc-900">{edu.institution}</span>
                  <p className="text-[9pt] text-zinc-700">
                    {edu.degree}
                    {edu.field ? `, ${edu.field}` : ""}
                    {edu.gpa ? ` · GPA ${edu.gpa}` : ""}
                  </p>
                </div>
                <span className="text-[8.6pt] text-zinc-600 shrink-0">
                  {edu.start_date}
                  {edu.end_date ? ` – ${edu.end_date}` : ""}
                </span>
              </div>
            ))}
          </section>
        )}

        {profile.certifications.length > 0 && (
          <section>
            <h2
              className={cn(
                "text-[9pt] font-bold uppercase tracking-wider pb-0.5 mb-1.5 border-b",
                isHarvard ? "text-zinc-900 border-zinc-900" : "text-accent border-slate-300"
              )}
            >
              Certifications
            </h2>
            <p className="text-[9.2pt] text-zinc-800">{profile.certifications.join(" · ")}</p>
          </section>
        )}
      </article>
    </div>
  );
}
