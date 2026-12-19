"use client";

import { useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, Plus, X } from "lucide-react";
import type { CandidateProfile } from "@/lib/schemas";
import { STAGE_THEMES } from "@/lib/stageThemes";
import { cn } from "@/lib/utils";

type ProfileTab = "experience" | "skills" | "projects" | "education";

interface ProfileVerifierProps {
  initialProfile: CandidateProfile;
  completenessScore: number;
  initialJdText?: string;
  initialJdUrl?: string;
  initialRole?: string;
  initialCompany?: string;
  hasPreParsedJd?: boolean;
  isInterruptActive?: boolean;
  onApproveAndMatch?: (payload: {
    profile: CandidateProfile;
    jd_raw_text: string;
    jd_source_url: string;
    target_role: string;
    company_name: string;
  }) => Promise<void>;
  onNextPreview?: () => void;
}

export function ProfileVerifier({
  initialProfile,
  completenessScore,
  initialJdText = "",
  initialJdUrl = "",
  initialRole = "",
  initialCompany = "",
  hasPreParsedJd = false,
  isInterruptActive = false,
  onApproveAndMatch,
  onNextPreview,
}: ProfileVerifierProps) {
  const theme = STAGE_THEMES[3];
  const [profile, setProfile] = useState<CandidateProfile>(initialProfile);
  const [tab, setTab] = useState<ProfileTab>("experience");
  const [newSkill, setNewSkill] = useState("");
  const [jdText, setJdText] = useState(initialJdText);
  const [jdUrl, setJdUrl] = useState(initialJdUrl);
  const [role, setRole] = useState(initialRole);
  const [company, setCompany] = useState(initialCompany);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editedBullets, setEditedBullets] = useState<Record<string, boolean>>({});
  const [confirmedRoles, setConfirmedRoles] = useState<Record<string, boolean>>({});

  const confirmedCount = profile.experience.filter((e) => confirmedRoles[e.id]).length;
  const allRolesConfirmed =
    profile.experience.length > 0 && confirmedCount === profile.experience.length;

  const toggleAllRoles = () => {
    const nextVal = !allRolesConfirmed;
    const map: Record<string, boolean> = {};
    for (const exp of profile.experience) map[exp.id] = nextVal;
    setConfirmedRoles(map);
  };

  const updateBullet = (expIdx: number, bulIdx: number, bulletId: string, text: string) => {
    setEditedBullets((prev) => ({ ...prev, [bulletId]: true }));
    setProfile((prev) => ({
      ...prev,
      experience: prev.experience.map((exp, i) =>
        i === expIdx
          ? {
              ...exp,
              bullets: exp.bullets.map((b, j) => (j === bulIdx ? { ...b, text } : b)),
            }
          : exp
      ),
    }));
  };

  const addSkill = () => {
    const trimmed = newSkill.trim();
    if (!trimmed || profile.skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) return;
    setProfile((prev) => ({ ...prev, skills: [...prev.skills, trimmed] }));
    setNewSkill("");
  };

  const removeSkill = (skill: string) => {
    setProfile((prev) => ({ ...prev, skills: prev.skills.filter((s) => s !== skill) }));
  };

  const handleContinue = async () => {
    if (!isInterruptActive) {
      onNextPreview?.();
      return;
    }
    if (jdText.trim().length < 40 && !jdUrl.trim() && !hasPreParsedJd) {
      setError("Paste a job description (at least 40 chars) or provide a job posting URL.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onApproveAndMatch?.({
        profile,
        jd_raw_text: jdText,
        jd_source_url: jdUrl,
        target_role: role,
        company_name: company,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resume workflow.");
    } finally {
      setSubmitting(false);
    }
  };

  const tabs: Array<{ id: ProfileTab; label: string; count: number }> = [
    { id: "experience", label: "Work History", count: profile.experience.length },
    { id: "skills", label: "Skills & Stack", count: profile.skills.length },
    { id: "projects", label: "Projects", count: profile.projects.length },
    { id: "education", label: "Education", count: profile.education.length },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className={cn("text-[11px] font-mono uppercase tracking-wider font-bold mb-1", theme.eyebrowClass)}>
            03 / Master Profile Verification · Human-in-the-Loop Gate 1
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-ink">
            Verify Your Source of Truth
          </h1>
          <p className="text-sm text-ink-secondary mt-1">
            Check off each role or edit any bullet inline. Downstream tailoring treats this profile
            as immutable ground truth.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            className={cn(
              "inline-flex items-center px-2.5 py-1 rounded-md text-xs font-mono font-bold border whitespace-nowrap shrink-0",
              theme.badgeClass
            )}
          >
            {confirmedCount}/{profile.experience.length} roles checked
          </span>
          {isInterruptActive && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-subtle text-ink border border-strong-border whitespace-nowrap shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8]" aria-hidden="true" />
              Paused · awaiting approval
            </span>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Master profile sections"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline"
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "px-3.5 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5",
                tab === t.id
                  ? "border-[#1D4ED8] text-[#1D4ED8]"
                  : "border-transparent text-ink-muted hover:text-ink"
              )}
            >
              {t.label}
              <span className="text-[11px] font-mono text-ink-muted">{t.count}</span>
            </button>
          ))}
        </div>

        {tab === "experience" && profile.experience.length > 0 && (
          <label className="inline-flex items-center gap-2 px-3 py-1.5 mb-1 rounded-lg bg-surface border border-strong-border text-xs font-semibold text-ink cursor-pointer hover:bg-subtle whitespace-nowrap shrink-0">
            <input
              type="checkbox"
              checked={allRolesConfirmed}
              onChange={toggleAllRoles}
              className="w-4 h-4 rounded accent-[#1D4ED8]"
            />
            Confirm all roles
          </label>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main inline-editable section */}
        <section className="lg:col-span-8 space-y-4">
          {tab === "experience" && (
            <div className="space-y-4">
              {profile.experience.map((exp, expIdx) => {
                const isChecked = Boolean(confirmedRoles[exp.id]);
                return (
                  <article
                    key={exp.id}
                    className={cn(
                      "bg-surface border rounded-xl p-5 space-y-3 shadow-sm transition-colors",
                      isChecked ? "border-emerald-300 bg-emerald-50/20" : "border-hairline"
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-display font-bold text-ink">
                          {exp.title} <span className="text-ink-muted font-normal">at</span>{" "}
                          {exp.company}
                        </h2>
                        <p className="text-xs font-mono text-ink-muted mt-0.5">
                          {exp.start_date} – {exp.end_date || "Present"}
                          {exp.location ? ` · ${exp.location}` : ""}
                        </p>
                      </div>
                      <label
                        className={cn(
                          "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0",
                          isChecked
                            ? "bg-diff-add-bg text-diff-add-text border-emerald-300"
                            : "bg-subtle text-ink border-strong-border hover:bg-hover"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            setConfirmedRoles((prev) => ({ ...prev, [exp.id]: !prev[exp.id] }))
                          }
                          className="w-4 h-4 rounded accent-[#047857]"
                        />
                        {isChecked ? "Verified" : "Verify role"}
                      </label>
                    </div>

                    <div className="space-y-3">
                      {exp.bullets.map((b, bulIdx) => (
                        <div key={b.id}>
                          <textarea
                            aria-label={`${exp.company} bullet ${bulIdx + 1}`}
                            value={b.text}
                            onChange={(e) => updateBullet(expIdx, bulIdx, b.id, e.target.value)}
                            rows={2}
                            className="w-full px-3.5 py-2.5 text-sm text-ink bg-subtle/40 border border-strong-border rounded-lg resize-y focus:bg-surface focus:border-[#1D4ED8] focus:outline-none"
                          />
                          <div className="flex items-center justify-between mt-1">
                            {b.source_span.line ? (
                              <p className="text-[11px] font-mono text-ink-secondary">
                                Source: CV P{b.source_span.page ?? 1}:L{b.source_span.line}
                              </p>
                            ) : (
                              <span />
                            )}
                            {editedBullets[b.id] && (
                              <span className="text-[10px] font-bold text-[#1D4ED8]">Edited by you</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {tab === "skills" && (
            <div className="bg-surface border border-hairline rounded-xl p-5 space-y-4 shadow-sm">
              <h2 className="text-sm font-display font-bold text-ink">Verified Skills Matrix</h2>
              <div className="flex flex-wrap gap-2">
                {profile.skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#EAF0FE] border border-[#B6CBFA] text-[#1D4ED8]"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => removeSkill(skill)}
                      aria-label={`Remove ${skill}`}
                      className="text-[#1D4ED8]/70 hover:text-diff-del-text"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSkill();
                    }
                  }}
                  placeholder="Add a skill you genuinely know..."
                  className="flex-1 h-9 px-3 text-sm bg-surface border border-strong-border rounded-lg focus:border-[#1D4ED8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addSkill}
                  className="min-h-9 py-1.5 px-3.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>
          )}

          {tab === "projects" && (
            <div className="space-y-3">
              {profile.projects.length === 0 ? (
                <p className="text-sm text-ink-muted bg-surface border border-hairline rounded-xl p-5">
                  No projects extracted from your CV.
                </p>
              ) : (
                profile.projects.map((proj) => (
                  <article
                    key={proj.id}
                    className="bg-surface border border-hairline rounded-xl p-5 space-y-2 shadow-sm"
                  >
                    <h2 className="text-sm font-display font-bold text-ink">{proj.name}</h2>
                    {proj.description && (
                      <p className="text-sm text-ink-secondary">{proj.description}</p>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {proj.technologies.map((t) => (
                        <span
                          key={t}
                          className="px-2 py-0.5 rounded bg-subtle border border-hairline text-[11px] font-mono text-ink-secondary"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </article>
                ))
              )}
            </div>
          )}

          {tab === "education" && (
            <div className="space-y-3">
              {profile.education.map((edu) => (
                <article
                  key={edu.id}
                  className="bg-surface border border-hairline rounded-xl p-5 flex items-center justify-between gap-3 shadow-sm"
                >
                  <div>
                    <h2 className="text-sm font-display font-bold text-ink">
                      {edu.degree}
                      {edu.field ? `, ${edu.field}` : ""}
                    </h2>
                    <p className="text-xs text-ink-secondary mt-0.5">
                      {edu.institution} · {edu.start_date} – {edu.end_date}
                      {edu.gpa ? ` · GPA ${edu.gpa}` : ""}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-subtle text-ink-secondary border border-hairline">
                    <CheckCircle2 className="w-3 h-3 text-[#047857]" /> Extracted
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Sticky right-side Profile Completeness & Target JD confirmation */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
          <div className={cn("bg-surface border border-hairline rounded-xl p-5 space-y-3 shadow-sm", theme.borderTopClass)}>
            <p className="text-xs font-semibold text-ink-secondary">Profile Completeness</p>
            <p className="text-3xl font-display font-extrabold text-[#1D4ED8]">
              {completenessScore}%
            </p>
            <div className="h-2 rounded-full bg-subtle overflow-hidden">
              <div
                className="h-full bg-[#1D4ED8] rounded-full transition-all"
                style={{ width: `${Math.min(100, completenessScore)}%` }}
              />
            </div>
            {profile.missing_fields.length > 0 && (
              <p className="text-xs text-ink-muted">
                Missing: {profile.missing_fields.join(", ")}
              </p>
            )}
          </div>

          <div className="bg-surface border border-hairline rounded-xl p-5 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-display font-bold text-ink">Target Job Description</h3>
              {hasPreParsedJd && (
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-diff-add-bg text-diff-add-text whitespace-nowrap shrink-0">
                  Pre-parsed
                </span>
              )}
            </div>
            <div>
              <label htmlFor="pv-role" className="block text-[11px] font-medium text-ink-secondary mb-1">
                Target Role
              </label>
              <input
                id="pv-role"
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Senior AI Engineer"
                className="w-full h-9 px-3 text-xs bg-surface border border-strong-border rounded-lg focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="pv-company" className="block text-[11px] font-medium text-ink-secondary mb-1">
                Company
              </label>
              <input
                id="pv-company"
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Veroke"
                className="w-full h-9 px-3 text-xs bg-surface border border-strong-border rounded-lg focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="pv-url" className="block text-[11px] font-medium text-ink-secondary mb-1">
                Job Posting URL (optional)
              </label>
              <input
                id="pv-url"
                type="url"
                value={jdUrl}
                onChange={(e) => setJdUrl(e.target.value)}
                placeholder="https://company.com/careers/..."
                className="w-full h-9 px-3 text-xs bg-surface border border-strong-border rounded-lg focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="pv-jd" className="block text-[11px] font-medium text-ink-secondary mb-1">
                Job Description Text
              </label>
              <textarea
                id="pv-jd"
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                rows={4}
                placeholder="Paste the full job description here..."
                className="w-full px-3 py-2 text-xs bg-surface border border-strong-border rounded-lg resize-y focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-diff-del-text flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </p>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={handleContinue}
              className={cn(
                "w-full min-h-11 py-2.5 px-4 rounded-lg text-sm font-display font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap",
                theme.btnClass
              )}
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Matching requirements...
                </>
              ) : (
                <>
                  {isInterruptActive ? "Approve & Analyze Fit" : "View Gap Analysis"}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
