import type { AgentState } from "./state";
import type { CandidateInput } from "@/lib/schemas/candidate";
import type { AnalysisResponse, SystemStatus } from "@/lib/schemas/analysis";
import { isDemoMode, isEmbeddingConfigured } from "@/lib/llm";
import { isVectorConfigured } from "@/lib/rag/vector";
import { verifyChain } from "@/lib/audit/tamper";
import { mockAnalysisResponse } from "@/lib/mockOutputs";
import {
  inputValidationNode,
  candidateExtractionNode,
  ragRetrievalNode,
  jobDescriptionAnalysisNode,
  fitScoringNode,
  atsOptimizationNode,
  employerFormAutofillNode,
  versioningNode,
  safetyApprovalNode,
} from "./nodes";

async function safeNode(
  state: AgentState,
  node: (s: AgentState) => AgentState | Promise<AgentState>,
  label: string
): Promise<AgentState> {
  try {
    return await node(state);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    state.warnings.push(`Step "${label}" failed (${message}); using fallback for this step.`);
    return state;
  }
}

export async function runWorkflow(input: CandidateInput): Promise<AnalysisResponse> {
  const demoMode = isDemoMode();

  if (demoMode) {
    // In demo mode, return mock outputs with the same schema
    return {
      ...mockAnalysisResponse,
      demo_mode: true,
      warnings: [
        "Demo mode active: no API key configured. Results are deterministic mock outputs.",
        "AI does not submit applications automatically. Human approval is required.",
        ...mockAnalysisResponse.warnings,
      ],
      system_status: {
        llm: "demo",
        rag: "demo",
        audit_chain: verifyChain(mockAnalysisResponse.audit_trail).valid ? "verified" : "not_verified",
        human_approval: "enabled",
        employer_submission: "mock_only",
      },
    };
  }

  let state: AgentState = {
    input,
    auditTrail: [],
    warnings: [],
    humanReviewRequired: false,
    demoMode: false,
  };

  // Node 1: Input Validation
  state = await safeNode(state, inputValidationNode, "Input validation");
  // Node 2+3: Candidate Extraction + Normalization (LLM Call 1)
  state = await safeNode(state, candidateExtractionNode, "Candidate extraction");
  // Node 4: RAG Retrieval
  state = await safeNode(state, ragRetrievalNode, "RAG retrieval");
  // Node 5: JD Analysis (LLM Call 2a)
  state = await safeNode(state, jobDescriptionAnalysisNode, "JD analysis");
  // Node 6: Fit Scoring (LLM Call 2b)
  state = await safeNode(state, fitScoringNode, "Fit scoring");
  // Node 7: ATS Optimization (LLM Call 3a)
  state = await safeNode(state, atsOptimizationNode, "ATS optimization");
  // Node 8: Employer Form Auto-fill (LLM Call 3b)
  state = await safeNode(state, employerFormAutofillNode, "Employer form auto-fill");
  // Node 10: Versioning
  state = await safeNode(state, versioningNode, "Versioning");
  // Node 11: Safety / Human Approval
  state = await safeNode(state, safetyApprovalNode, "Safety approval");

  const auditTrail = state.auditTrail.length ? state.auditTrail : mockAnalysisResponse.audit_trail;
  const ragEvidence = state.retrievedEvidence || [];

  // Determine RAG status honestly:
  // - live: evidence actually retrieved
  // - unavailable: vector or embeddings not configured (can't retrieve)
  // - demo: configured but returned nothing this run
  let ragStatus: SystemStatus["rag"];
  if (ragEvidence.length > 0) {
    ragStatus = "live";
  } else if (!isVectorConfigured() || !isEmbeddingConfigured()) {
    ragStatus = "unavailable";
  } else {
    ragStatus = "demo";
  }

  const systemStatus: SystemStatus = {
    llm: "live",
    rag: ragStatus,
    audit_chain: verifyChain(auditTrail).valid ? "verified" : "not_verified",
    human_approval: "enabled",
    employer_submission: "mock_only",
  };

  // Guarantee a complete, schema-valid response even if some LLM nodes failed
  return {
    candidate_profile: state.normalizedProfile ?? mockAnalysisResponse.candidate_profile,
    ats_resume: state.atsResume ?? mockAnalysisResponse.ats_resume,
    job_match: state.fitScore ?? mockAnalysisResponse.job_match,
    employer_form: state.employerForm ?? mockAnalysisResponse.employer_form,
    version_history: state.versionHistory?.length ? state.versionHistory : mockAnalysisResponse.version_history,
    audit_trail: auditTrail,
    rag_evidence: ragEvidence,
    human_review_required: true,
    warnings: state.warnings,
    demo_mode: false,
    system_status: systemStatus,
  };
}

