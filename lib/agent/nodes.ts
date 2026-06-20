import type { AgentState } from "./state";
import type { CandidateProfile, ConfidenceField } from "@/lib/schemas/candidate";
import type {
  ATSResume,
  JobMatchReport,
  EmployerForm,
  ResumeVersion,
  RAGEvidence,
} from "@/lib/schemas/analysis";
import { callLLM, isDemoMode } from "@/lib/llm";
import { retrieveMultipleQueries } from "@/lib/rag/retriever";
import { createAuditEvent } from "@/lib/audit/tamper";
import {
  EXTRACTION_PROMPT,
  JD_ANALYSIS_PROMPT,
  FIT_SCORING_PROMPT,
  ATS_OPTIMIZATION_PROMPT,
  EMPLOYER_FORM_PROMPT,
} from "./prompts";

function safeParseJSON(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    // Try to extract JSON from markdown code blocks
    const match = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (match) {
      try {
        return JSON.parse(match[1]);
      } catch {}
    }
    // Try to find the first { and last }
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end !== -1) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {}
    }
    throw new Error("Failed to parse LLM JSON output");
  }
}

function prevHash(state: AgentState): string | undefined {
  return state.auditTrail.length > 0
    ? state.auditTrail[state.auditTrail.length - 1].event_hash
    : undefined;
}

// Node 1: Input Validation
export function inputValidationNode(state: AgentState): AgentState {
  const { resume_text, job_description } = state.input;
  if (!resume_text || resume_text.trim().length < 10) {
    state.warnings.push("Resume text is too short or empty.");
  }
  if (!job_description || job_description.trim().length < 10) {
    state.warnings.push("Job description is too short or empty.");
  }
  const event = createAuditEvent("Resume uploaded", ["resume_text"], prevHash(state));
  state.auditTrail.push(event);
  return state;
}

// Node 2+3: Candidate Extraction + Normalization (LLM Call 1)
export async function candidateExtractionNode(state: AgentState): Promise<AgentState> {
  if (isDemoMode()) {
    return state;
  }

  const { resume_text } = state.input;
  const { content } = await callLLM({
    system: EXTRACTION_PROMPT,
    prompt: `Extract the structured candidate profile from this resume text:\n\n${resume_text}`,
    temperature: 0.1,
  });

  const profile = safeParseJSON(content) as CandidateProfile;
  state.extractedProfile = profile;

  // Normalization: normalize skills, titles, links
  if (profile.skills?.value) {
    profile.skills.value = profile.skills.value.map((s: string) =>
      s.trim().replace(/\s+/g, " ").replace(/^./, (c: string) => c.toUpperCase())
    );
  }
  if (profile.linkedin?.value && !profile.linkedin.value.startsWith("http")) {
    profile.linkedin.value = `https://${profile.linkedin.value}`;
  }
  if (profile.github?.value && !profile.github.value.startsWith("http")) {
    profile.github.value = `https://${profile.github.value}`;
  }
  if (profile.portfolio?.value && !profile.portfolio.value.startsWith("http")) {
    profile.portfolio.value = `https://${profile.portfolio.value}`;
  }

  state.normalizedProfile = profile;
  const event = createAuditEvent("Candidate profile extracted", ["candidate_profile"], prevHash(state));
  state.auditTrail.push(event);
  return state;
}

// Node 4: RAG Retrieval
export async function ragRetrievalNode(state: AgentState): Promise<AgentState> {
  const queries = [
    `ATS resume rules for ${state.input.target_role}`,
    `job matching scoring rubric for ${state.input.seniority} ${state.input.target_role}`,
    `resume bullet writing rules`,
    `employer form mapping rules`,
    `${state.input.target_role} hiring criteria`,
  ];

  const evidence = await retrieveMultipleQueries(queries, 3);
  state.retrievedEvidence = evidence;

  const event = createAuditEvent("RAG rules retrieved", ["retrieved_evidence"], prevHash(state));
  state.auditTrail.push(event);
  return state;
}

// Node 5+6: JD Analysis + Fit Scoring (LLM Call 2)
export async function jobDescriptionAnalysisNode(state: AgentState): Promise<AgentState> {
  if (isDemoMode()) {
    return state;
  }

  const { job_description } = state.input;
  const { content } = await callLLM({
    system: JD_ANALYSIS_PROMPT,
    prompt: `Analyze this job description:\n\n${job_description}`,
    temperature: 0.1,
  });

  state.jdAnalysis = safeParseJSON(content);
  const event = createAuditEvent("Job description analyzed", ["jd_analysis"], prevHash(state));
  state.auditTrail.push(event);
  return state;
}

export async function fitScoringNode(state: AgentState): Promise<AgentState> {
  if (isDemoMode()) {
    return state;
  }

  const profile = state.normalizedProfile;
  const jd = state.input.job_description;
  const ragContext = (state.retrievedEvidence || []).map(e => e.content).join("\n\n");

  const { content } = await callLLM({
    system: FIT_SCORING_PROMPT,
    prompt: `Candidate profile:\n${JSON.stringify(profile, null, 2)}\n\nJob description:\n${jd}\n\nRAG rules:\n${ragContext}\n\nCompute the fit score.`,
    temperature: 0.1,
  });

  state.fitScore = safeParseJSON(content) as JobMatchReport;
  const event = createAuditEvent("Fit score generated", ["fit_score"], prevHash(state));
  state.auditTrail.push(event);
  return state;
}

// Node 7+8+9: ATS Optimization + Employer Form + Report (LLM Call 3)
export async function atsOptimizationNode(state: AgentState): Promise<AgentState> {
  if (isDemoMode()) {
    return state;
  }

  const profile = state.normalizedProfile;
  const jd = state.input.job_description;
  const ragContext = (state.retrievedEvidence || []).map(e => e.content).join("\n\n");

  const { content } = await callLLM({
    system: ATS_OPTIMIZATION_PROMPT,
    prompt: `Candidate profile:\n${JSON.stringify(profile, null, 2)}\n\nJob description:\n${jd}\n\nRAG rules:\n${ragContext}\n\nGenerate the ATS-optimized resume.`,
    temperature: 0.2,
  });

  state.atsResume = safeParseJSON(content) as ATSResume;
  const event = createAuditEvent("ATS resume generated", ["ats_resume"], prevHash(state));
  state.auditTrail.push(event);
  return state;
}

export async function employerFormAutofillNode(state: AgentState): Promise<AgentState> {
  if (isDemoMode()) {
    return state;
  }

  const profile = state.normalizedProfile;
  const atsSummary = state.atsResume?.improved_summary || "";

  const { content } = await callLLM({
    system: EMPLOYER_FORM_PROMPT,
    prompt: `Candidate profile:\n${JSON.stringify(profile, null, 2)}\n\nATS summary:\n${atsSummary}\n\nTarget role: ${state.input.target_role}\nNotice period: ${state.input.notice_period}\n\nFill the employer form.`,
    temperature: 0.1,
  });

  state.employerForm = safeParseJSON(content) as EmployerForm;
  const event = createAuditEvent("Employer form filled", ["employer_form"], prevHash(state));
  state.auditTrail.push(event);
  return state;
}

// Node 10: Versioning
export function versioningNode(state: AgentState): AgentState {
  const now = new Date().toISOString();
  const profile = state.normalizedProfile;
  const ats = state.atsResume;

  state.versionHistory = [
    {
      version: "v1",
      label: "Original Resume",
      summary: "Raw uploaded resume text",
      changes: ["Initial text as provided by candidate"],
      created_at: now,
    },
    {
      version: "v2",
      label: "ATS Optimized",
      summary: ats?.improved_summary || "ATS-friendly resume with measurable impact bullets",
      changes: [
        "Improved summary with measurable impact",
        "Added scale and action verbs to bullets",
        "Added missing ATS keywords",
      ],
      created_at: now,
    },
    {
      version: "v3",
      label: "Job-Specific Resume",
      summary: `Tailored resume for ${state.input.target_role} role`,
      changes: [
        `Highlighted ${state.input.target_role}-relevant experience`,
        "Added job-specific keywords",
        "Removed weak wording",
      ],
      created_at: now,
    },
  ];

  const event = createAuditEvent("Resume versions created", ["version_history"], prevHash(state));
  state.auditTrail.push(event);
  return state;
}

// Node 11: Safety / Human Approval
export function safetyApprovalNode(state: AgentState): AgentState {
  state.humanReviewRequired = true;
  state.warnings.push("AI does not submit applications automatically. Human approval is required before export or distribution.");

  const missingFields = state.normalizedProfile?.missing_fields || [];
  if (missingFields.length > 0) {
    state.warnings.push(`Missing fields: ${missingFields.join(", ")}.`);
  }

  const needsReview = state.employerForm?.needs_review_fields || [];
  if (needsReview.length > 0) {
    state.warnings.push(`Fields needing review: ${needsReview.join(", ")}.`);
  }

  const event = createAuditEvent("Human approval required", ["human_review_required"], prevHash(state));
  state.auditTrail.push(event);
  return state;
}
