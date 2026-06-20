import { z } from "zod";

export const atsBulletImprovementSchema = z.object({
  original: z.string(),
  improved: z.string(),
  reason: z.string(),
  rag_rule: z.string().optional(),
  resume_snippet: z.string().optional(),
});

export const atsResumeSchema = z.object({
  improved_summary: z.string(),
  original_summary: z.string().optional(),
  improved_bullets: z.array(atsBulletImprovementSchema),
  keywords_added: z.array(z.string()),
  ats_score: z.number().min(0).max(100),
});

export type ATSResume = z.infer<typeof atsResumeSchema>;
export type ATSBulletImprovement = z.infer<typeof atsBulletImprovementSchema>;

export const skillEvidenceSchema = z.object({
  skill: z.string(),
  resume_snippet: z.string().optional(),
  jd_requirement: z.string().optional(),
  rag_rule: z.string().optional(),
  reason: z.string().optional(),
});

export const jobMatchReportSchema = z.object({
  fit_score: z.number().min(0).max(100),
  recommendation: z.string(),
  matched_skills: z.array(z.string()),
  missing_skills: z.array(z.string()),
  experience_alignment: z.string(),
  project_relevance: z.string(),
  risk_flags: z.array(z.string()),
  skill_evidence: z.array(skillEvidenceSchema),
});

export type JobMatchReport = z.infer<typeof jobMatchReportSchema>;
export type SkillEvidence = z.infer<typeof skillEvidenceSchema>;

export const employerFormSchema = z.object({
  full_name: z.string(),
  email: z.string(),
  phone: z.string(),
  linkedin: z.string(),
  github: z.string(),
  portfolio: z.string(),
  current_location: z.string(),
  notice_period: z.string(),
  target_role: z.string(),
  years_of_experience: z.string(),
  top_skills: z.array(z.string()),
  work_preference: z.string(),
  candidate_summary: z.string(),
  needs_review_fields: z.array(z.string()),
});

export type EmployerForm = z.infer<typeof employerFormSchema>;

export const resumeVersionSchema = z.object({
  version: z.string(),
  label: z.string(),
  summary: z.string(),
  changes: z.array(z.string()),
  created_at: z.string(),
});

export type ResumeVersion = z.infer<typeof resumeVersionSchema>;

export const auditEventSchema = z.object({
  event_id: z.string(),
  timestamp: z.string(),
  action: z.string(),
  changed_fields: z.array(z.string()),
  previous_hash: z.string(),
  event_hash: z.string(),
});

export type AuditEvent = z.infer<typeof auditEventSchema>;

export const ragEvidenceSchema = z.object({
  content: z.string(),
  metadata: z.record(z.string(), z.string()).optional(),
  score: z.number().optional(),
  source_file: z.string().optional(),
});

export type RAGEvidence = z.infer<typeof ragEvidenceSchema>;

export const systemStatusSchema = z.object({
  llm: z.enum(["live", "demo"]),
  rag: z.enum(["live", "demo", "unavailable"]),
  audit_chain: z.enum(["verified", "not_verified"]),
  human_approval: z.enum(["enabled", "disabled"]),
  employer_submission: z.enum(["mock_only", "live"]),
});

export type SystemStatus = z.infer<typeof systemStatusSchema>;

export const analysisResponseSchema = z.object({
  candidate_profile: z.any(),
  ats_resume: atsResumeSchema,
  job_match: jobMatchReportSchema,
  employer_form: employerFormSchema,
  version_history: z.array(resumeVersionSchema),
  audit_trail: z.array(auditEventSchema),
  rag_evidence: z.array(ragEvidenceSchema),
  human_review_required: z.boolean(),
  warnings: z.array(z.string()),
  demo_mode: z.boolean(),
  system_status: systemStatusSchema.optional(),
});

export type AnalysisResponse = z.infer<typeof analysisResponseSchema>;
