import type { CandidateInput, CandidateProfile } from "@/lib/schemas/candidate";
import type {
  ATSResume,
  JobMatchReport,
  EmployerForm,
  ResumeVersion,
  AuditEvent,
  RAGEvidence,
} from "@/lib/schemas/analysis";

export interface AgentState {
  input: CandidateInput;
  extractedProfile?: CandidateProfile;
  normalizedProfile?: CandidateProfile;
  retrievedEvidence?: RAGEvidence[];
  jdAnalysis?: {
    required_skills: string[];
    seniority: string;
    keywords: string[];
    responsibilities: string[];
  };
  fitScore?: JobMatchReport;
  atsResume?: ATSResume;
  employerForm?: EmployerForm;
  versionHistory?: ResumeVersion[];
  auditTrail: AuditEvent[];
  warnings: string[];
  humanReviewRequired: boolean;
  demoMode: boolean;
}

export const AGENT_STEPS = [
  { id: 1, label: "Parse Candidate Profile", node: "inputValidation" },
  { id: 2, label: "Normalize Resume Data", node: "candidateExtraction" },
  { id: 3, label: "Retrieve ATS & Hiring Rules (RAG)", node: "resumeNormalization" },
  { id: 4, label: "Match Profile Against JD", node: "ragRetrieval" },
  { id: 5, label: "Generate ATS Resume", node: "jobDescriptionAnalysis" },
  { id: 6, label: "Auto-fill Employer Form", node: "fitScoring" },
  { id: 7, label: "Calculate Fit Score", node: "atsOptimization" },
  { id: 8, label: "Create Audit Trail", node: "employerFormAutofill" },
  { id: 9, label: "Await Human Approval", node: "versioning" },
  { id: 10, label: "Version Integrity", node: "auditTrail" },
  { id: 11, label: "Safety Check", node: "safetyApproval" },
] as const;
