import { z } from "zod";

export const qualityFlagSchema = z.enum([
  "image_only_or_scanned",
  "low_text_density",
  "broken_arabic_shaping",
  "reversed_rtl_order",
  "multi_column_interleaving",
  "garbled_encoding",
  "graphic_heavy_layout",
  "user_requested_deep_vision",
]);

export const parseDiagnosticsSchema = z.object({
  tier_used: z.enum(["tier1_pymupdf", "tier1_docx", "tier2_vlm", "tier3_local_ocr"]),
  fallback_triggered: z.boolean().default(false),
  fallback_reason: z.string().nullable().optional(),
  page_count: z.number().default(1),
  char_count: z.number().default(0),
  chars_per_page: z.number().default(0),
  hyperlink_count: z.number().default(0),
  quality_passed: z.boolean().default(true),
  flags: z.array(qualityFlagSchema).default([]),
  arabic_detected: z.boolean().default(false),
  latency_ms: z.number().default(0),
  warnings: z.array(z.string()).default([]),
});

export const sourceSpanSchema = z.object({
  page: z.number().nullable().optional(),
  line: z.number().nullable().optional(),
  quote: z.string().default(""),
});

export const contactInfoSchema = z.object({
  full_name: z.string().default(""),
  headline: z.string().default(""),
  email: z.string().default(""),
  phone: z.string().default(""),
  location: z.string().default(""),
  linkedin: z.string().default(""),
  github: z.string().default(""),
  portfolio: z.string().default(""),
  status: z.record(z.string(), z.enum(["source_confirmed", "user_edited", "missing", "needs_review"])).default({}),
});

export const bulletItemSchema = z.object({
  id: z.string(),
  text: z.string(),
  source_span: sourceSpanSchema.default({ quote: "" }),
  verified: z.boolean().default(true),
});

export const experienceItemSchema = z.object({
  id: z.string(),
  company: z.string(),
  title: z.string(),
  location: z.string().default(""),
  start_date: z.string().default(""),
  end_date: z.string().default(""),
  bullets: z.array(bulletItemSchema).default([]),
  verified: z.boolean().default(true),
  source_span: sourceSpanSchema.default({ quote: "" }),
});

export const projectItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string().default(""),
  description: z.string().default(""),
  technologies: z.array(z.string()).default([]),
  bullets: z.array(bulletItemSchema).default([]),
  verified: z.boolean().default(true),
});

export const educationItemSchema = z.object({
  id: z.string(),
  institution: z.string(),
  degree: z.string(),
  field: z.string().default(""),
  start_date: z.string().default(""),
  end_date: z.string().default(""),
  gpa: z.string().default(""),
  verified: z.boolean().default(true),
});

export const candidateProfileSchema = z.object({
  contact: contactInfoSchema.default({
    full_name: "",
    headline: "",
    email: "",
    phone: "",
    location: "",
    linkedin: "",
    github: "",
    portfolio: "",
    status: {},
  }),
  summary: z.string().default(""),
  skills: z.array(z.string()).default([]),
  experience: z.array(experienceItemSchema).default([]),
  projects: z.array(projectItemSchema).default([]),
  education: z.array(educationItemSchema).default([]),
  certifications: z.array(z.string()).default([]),
  languages: z.array(z.string()).default([]),
  years_experience: z.number().nullable().optional(),
  missing_fields: z.array(z.string()).default([]),
});

export const jdRequirementSchema = z.object({
  id: z.string(),
  label: z.string(),
  category: z.string().default("skill"),
  priority: z.enum(["must_have", "nice_to_have"]).default("must_have"),
  jd_quote: z.string().default(""),
});

export const jdAnalysisSchema = z.object({
  role_title: z.string().default(""),
  company_name: z.string().default(""),
  seniority: z.string().default(""),
  location_note: z.string().default(""),
  requirements: z.array(jdRequirementSchema).default([]),
});

export const requirementEvidenceSchema = z.object({
  requirement_id: z.string(),
  label: z.string(),
  category: z.string().default("skill"),
  priority: z.enum(["must_have", "nice_to_have"]).default("must_have"),
  status: z.enum(["matched", "partial", "missing"]).default("missing"),
  verbatim_quote: z.string().default(""),
  quote_verified: z.boolean().default(false),
  gap_note: z.string().default(""),
  recommended_action: z.string().default(""),
});

export const coverageReportSchema = z.object({
  score: z.number().min(0).max(100),
  must_have_matched: z.number().default(0),
  must_have_partial: z.number().default(0),
  must_have_total: z.number().default(0),
  nice_to_have_matched: z.number().default(0),
  nice_to_have_partial: z.number().default(0),
  nice_to_have_total: z.number().default(0),
  evidence: z.array(requirementEvidenceSchema).default([]),
  unverified_quotes_rejected: z.number().default(0),
});

export const clarifyingQuestionSchema = z.object({
  id: z.string(),
  requirement_id: z.string().nullable().optional(),
  target_section: z.string().default(""),
  question: z.string(),
  reason: z.string().default(""),
  input_type: z.enum(["single_select", "multi_select", "short_text"]).default("short_text"),
  options: z.array(z.string()).default([]),
  answer: z.string().default(""),
  skipped: z.boolean().default(false),
  skip_reason: z.enum(["none", "no_experience", "omit", "unsure"]).default("none"),
});

export const auditViolationSchema = z.object({
  code: z.enum([
    "UNGROUNDED_METRIC",
    "UNGROUNDED_DATE",
    "UNGROUNDED_SKILL",
    "UNGROUNDED_ENTITY",
    "UNGROUNDED_QUALIFIER",
    "SCOPE_INFLATION",
    "ATTRIBUTION_SHIFT",
  ]),
  token: z.string().default(""),
  explanation: z.string(),
  layer: z.enum(["deterministic", "semantic"]).default("deterministic"),
});

export const bulletRewriteSchema = z.object({
  id: z.string(),
  section: z.enum(["summary", "experience", "project"]).default("experience"),
  parent_id: z.string().default(""),
  parent_label: z.string().default(""),
  original: z.string(),
  proposed: z.string(),
  rationale: z.string().default(""),
  source_cv_quote: z.string().default(""),
  clarification_ids: z.array(z.string()).default([]),
  matched_keywords: z.array(z.string()).default([]),
  audit_passed: z.boolean().default(true),
  reverted_to_original: z.boolean().default(false),
  retry_count: z.number().default(0),
  violations: z.array(auditViolationSchema).default([]),
  decision: z.enum(["pending", "accepted", "rejected", "edited"]).default("pending"),
  edited_text: z.string().nullable().optional(),
});

export const tailoredCvSchema = z.object({
  summary_original: z.string().default(""),
  summary_proposed: z.string().default(""),
  summary_rationale: z.string().default(""),
  summary_audit_passed: z.boolean().default(true),
  summary_violations: z.array(auditViolationSchema).default([]),
  bullet_rewrites: z.array(bulletRewriteSchema).default([]),
  reordered_skills: z.array(z.string()).default([]),
  profile: candidateProfileSchema,
  total_reverted: z.number().default(0),
  total_flagged: z.number().default(0),
});

export const layoutSettingsSchema = z.object({
  density: z.enum(["compact", "normal", "relaxed"]).default("normal"),
  margins: z.enum(["narrow", "normal", "wide"]).default("normal"),
  font_scale: z.number().min(0.85).max(1.15).default(1.0),
});

export const sessionStateSchema = z.object({
  session_id: z.string(),
  status: z.enum([
    "ingesting",
    "awaiting_profile_review",
    "matching",
    "awaiting_clarification",
    "rewriting",
    "completed",
    "failed",
  ]),
  target_role: z.string().default(""),
  company_name: z.string().default(""),
  jd_source_url: z.string().default(""),
  jd_raw_text: z.string().default(""),
  pending_interrupt: z.enum(["review_profile", "clarify_gaps"]).nullable().optional(),
  parse_diagnostics: parseDiagnosticsSchema.nullable().optional(),
  source_markdown: z.string().default(""),
  profile: candidateProfileSchema.nullable().optional(),
  completeness_score: z.number().default(0),
  jd_analysis: jdAnalysisSchema.nullable().optional(),
  coverage_before: coverageReportSchema.nullable().optional(),
  coverage_after: coverageReportSchema.nullable().optional(),
  clarifying_questions: z.array(clarifyingQuestionSchema).default([]),
  tailored_cv: tailoredCvSchema.nullable().optional(),
  version_id: z.string().nullable().optional(),
  template_id: z.enum(["classic_harvard", "modern_minimal"]).default("classic_harvard"),
  layout_settings: layoutSettingsSchema.default({ density: "normal", margins: "normal", font_scale: 1.0 }),
  token_usage: z.record(z.string(), z.unknown()).default({}),
  last_error: z.string().nullable().optional(),
  quota_remaining: z.number().nullable().optional(),
});

export const sessionSummaryItemSchema = z.object({
  id: z.string(),
  status: z.string(),
  target_role: z.string().default(""),
  company_name: z.string().default(""),
  coverage_before: z.number().nullable().optional(),
  coverage_after: z.number().nullable().optional(),
  parse_tier: z.string().nullable().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export type ParseDiagnostics = z.infer<typeof parseDiagnosticsSchema>;
export type CandidateProfile = z.infer<typeof candidateProfileSchema>;
export type ExperienceItem = z.infer<typeof experienceItemSchema>;
export type ProjectItem = z.infer<typeof projectItemSchema>;
export type EducationItem = z.infer<typeof educationItemSchema>;
export type JDAnalysis = z.infer<typeof jdAnalysisSchema>;
export type CoverageReport = z.infer<typeof coverageReportSchema>;
export type RequirementEvidence = z.infer<typeof requirementEvidenceSchema>;
export type ClarifyingQuestion = z.infer<typeof clarifyingQuestionSchema>;
export type BulletRewrite = z.infer<typeof bulletRewriteSchema>;
export type TailoredCV = z.infer<typeof tailoredCvSchema>;
export type LayoutSettings = z.infer<typeof layoutSettingsSchema>;
export type SessionState = z.infer<typeof sessionStateSchema>;
export type SessionSummaryItem = z.infer<typeof sessionSummaryItemSchema>;
export type TemplateId = "classic_harvard" | "modern_minimal";
export type BulletDecision = "pending" | "accepted" | "rejected" | "edited";
