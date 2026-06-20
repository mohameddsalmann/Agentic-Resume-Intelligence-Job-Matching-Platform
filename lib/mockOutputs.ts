import type { AnalysisResponse } from "@/lib/schemas/analysis";
import type { ConfidenceField } from "@/lib/schemas/candidate";
import type { AuditEvent } from "@/lib/schemas/analysis";
import { hashEvent } from "@/lib/audit/tamper";

function cf<T>(value: T, confidence: number, source: string, status: "source_confirmed" | "inferred" | "missing" | "needs_review" | "externally_verified" = "source_confirmed"): ConfidenceField<T> {
  return { value, confidence, source, status };
}

// Build a tamper-valid demo audit trail using real SHA-256 hashes.
// Fixed event IDs and timestamps make it deterministic; real hashes make verifyChain() pass.
function buildDemoAuditTrail(): AuditEvent[] {
  const DEMO_EVENTS = [
    { id: "demo-evt-001", ts: "2026-06-18T10:30:00.000Z", action: "Resume uploaded",               fields: ["resume_text"] },
    { id: "demo-evt-002", ts: "2026-06-18T10:31:00.000Z", action: "Candidate profile extracted",   fields: ["candidate_profile"] },
    { id: "demo-evt-003", ts: "2026-06-18T10:32:00.000Z", action: "RAG rules retrieved",           fields: ["retrieved_evidence"] },
    { id: "demo-evt-004", ts: "2026-06-18T10:33:00.000Z", action: "Job description analyzed",      fields: ["jd_analysis"] },
    { id: "demo-evt-005", ts: "2026-06-18T10:33:30.000Z", action: "Fit score generated",           fields: ["fit_score"] },
    { id: "demo-evt-006", ts: "2026-06-18T10:34:00.000Z", action: "ATS resume generated",          fields: ["ats_resume"] },
    { id: "demo-evt-007", ts: "2026-06-18T10:34:30.000Z", action: "Employer form filled",          fields: ["employer_form"] },
    { id: "demo-evt-008", ts: "2026-06-18T10:35:00.000Z", action: "Resume versions created",       fields: ["version_history"] },
    { id: "demo-evt-009", ts: "2026-06-18T10:35:30.000Z", action: "Human approval required",       fields: ["human_review_required"] },
  ];

  const events: AuditEvent[] = [];
  let prevHash = "0".repeat(64);
  for (const e of DEMO_EVENTS) {
    const event_hash = hashEvent(e.id, e.ts, e.action, e.fields, prevHash);
    events.push({
      event_id: e.id,
      timestamp: e.ts,
      action: e.action,
      changed_fields: e.fields,
      previous_hash: prevHash,
      event_hash,
    });
    prevHash = event_hash;
  }
  return events;
}

export const mockAnalysisResponse: AnalysisResponse = {
  candidate_profile: {
    name: cf("Mohamed Salman", 0.95, "resume", "source_confirmed"),
    title: cf("AI Engineer", 0.9, "resume", "source_confirmed"),
    email: cf("mohamed.salman.email@example.com", 0.95, "resume", "source_confirmed"),
    phone: cf("+20 123 456 7890", 0.85, "resume", "source_confirmed"),
    linkedin: cf("linkedin.com/in/mohameddsalman", 0.8, "resume", "source_confirmed"),
    github: cf("github.com/mohameddsalman", 0.8, "resume", "source_confirmed"),
    portfolio: cf("", 0.0, "none", "missing"),
    location: cf("Cairo, Egypt", 0.85, "resume", "source_confirmed"),
    skills: cf(
      ["Python", "LangGraph", "LangChain", "FastAPI", "Spring Boot", "PostgreSQL", "RAG", "OpenAI", "Docker", "Git", "AWS"],
      0.92,
      "resume",
      "source_confirmed"
    ),
    experience_years: cf(3, 0.85, "resume", "source_confirmed"),
    projects: [
      {
        name: "Resume Intelligence Engine",
        description: "Parses resumes, extracts structured profiles, scores job fit, and generates ATS-optimized versions.",
        technologies: ["Python", "LangGraph", "RAG"],
      },
    ],
    education: [
      {
        institution: "Cairo University",
        degree: "B.Sc.",
        field: "Computer Science",
        end_date: "2019",
      },
    ],
    experience: [
      {
        company: "TechFlow AI",
        title: "AI Engineer",
        start_date: "2022",
        end_date: "Present",
        description: "Designed and deployed a RAG-based support agent.",
        achievements: [
          "Improved response accuracy by 35% through prompt engineering and retrieval tuning.",
          "Built a REST API in Python/FastAPI handling 10k+ requests/day.",
        ],
      },
      {
        company: "DataStart",
        title: "Junior Software Engineer",
        start_date: "2020",
        end_date: "2022",
        description: "Developed backend services in Spring Boot and PostgreSQL.",
      },
    ],
    certifications: ["AWS Certified Cloud Practitioner", "Deep Learning Specialization (Coursera)"],
    missing_fields: ["portfolio", "salary_expectation", "work_authorization"],
  },
  ats_resume: {
    improved_summary:
      "AI Engineer with 3 years of production experience building Python-based RAG systems, FastAPI services, and agentic workflows using LangGraph. Delivered measurable impact: 35% accuracy improvement and 10k+ daily API requests.",
    original_summary: "AI engineer with 3 years building production systems using Python, LangGraph, Spring Boot, and RAG.",
    improved_bullets: [
      {
        original: "Designed and deployed a RAG-based support agent using LangGraph, OpenAI embeddings, and ChromaDB.",
        improved:
          "Architected and deployed a RAG-based support agent using LangGraph, OpenAI embeddings, and ChromaDB, automating responses for 50k+ users.",
        reason: "Added measurable impact and user scale to satisfy ATS impact-based bullet rule.",
        rag_rule: "Resume bullets should include measurable impact, scale, and strong action verbs.",
        resume_snippet: "Designed and deployed a RAG-based support agent",
      },
      {
        original: "Improved response accuracy by 35% through prompt engineering and retrieval tuning.",
        improved:
          "Increased support response accuracy by 35% through iterative prompt engineering, retrieval tuning, and evaluation loops.",
        reason: "Quantified result already present; added methodology to strengthen credibility.",
        rag_rule: "Keep the percentage impact and explain the method used.",
        resume_snippet: "Improved response accuracy by 35%",
      },
    ],
    keywords_added: ["FastAPI", "LangGraph", "RAG", "agentic workflows", "production systems", "REST API"],
    ats_score: 87,
  },
  job_match: {
    fit_score: 87,
    recommendation: "Strong Match",
    matched_skills: ["Python", "FastAPI", "RAG", "LangChain/LangGraph", "PostgreSQL", "Git", "Docker"],
    missing_skills: ["Kubernetes", "AWS production-scale", "React"],
    experience_alignment: "3 years align well with 1-3 years requirement; includes relevant AI/RAG experience.",
    project_relevance: "Resume Intelligence Engine project directly matches the RAG pipeline work in this role.",
    risk_flags: ["Portfolio URL missing", "No explicit salary expectation provided"],
    skill_evidence: [
      {
        skill: "Python",
        resume_snippet: "Strong Python and FastAPI experience",
        jd_requirement: "Strong Python and FastAPI experience",
        rag_rule: "Direct skill match scores highest.",
        reason: "Python explicitly mentioned in resume and JD.",
      },
      {
        skill: "RAG",
        resume_snippet: "Designed and deployed a RAG-based support agent",
        jd_requirement: "Experience with RAG, vector databases, and LangChain/LangGraph",
        rag_rule: "Direct skill match scores highest.",
        reason: "RAG experience explicitly matches JD requirement.",
      },
    ],
  },
  employer_form: {
    full_name: "Mohamed Salman",
    email: "mohamed.salman.email@example.com",
    phone: "+20 123 456 7890",
    linkedin: "linkedin.com/in/mohameddsalman",
    github: "github.com/mohameddsalman",
    portfolio: "",
    current_location: "Cairo, Egypt",
    notice_period: "30 days",
    target_role: "Junior Developer",
    years_of_experience: "3",
    top_skills: ["Python", "LangGraph", "FastAPI", "RAG", "PostgreSQL"],
    work_preference: "Remote",
    candidate_summary:
      "AI Engineer with 3 years of production experience building Python-based RAG systems, FastAPI services, and agentic workflows using LangGraph.",
    needs_review_fields: ["portfolio", "salary_expectation", "work_authorization"],
  },
  version_history: [
    {
      version: "v1",
      label: "Original Resume",
      summary: "Raw uploaded resume text",
      changes: ["Initial text as provided by candidate"],
      created_at: "2026-06-18T10:30:00.000Z",
    },
    {
      version: "v2",
      label: "ATS Optimized",
      summary: "ATS-friendly resume with measurable impact bullets",
      changes: [
        "Improved summary with measurable impact",
        "Added scale and action verbs to bullets",
        "Added missing ATS keywords",
      ],
      created_at: "2026-06-18T10:33:00.000Z",
    },
    {
      version: "v3",
      label: "Job-Specific Resume",
      summary: "Tailored resume for Junior Developer role",
      changes: [
        "Highlighted FastAPI and PostgreSQL experience",
        "Added RAG pipeline relevance",
        "Removed weak wording",
      ],
      created_at: "2026-06-18T10:34:00.000Z",
    },
  ],
  audit_trail: buildDemoAuditTrail(),
  rag_evidence: [
    {
      content: "Resume bullets should include measurable impact, scale, and strong action verbs.",
      metadata: { source_file: "resume_bullet_writing_rules.md" },
      score: 0.95,
      source_file: "resume_bullet_writing_rules.md",
    },
    {
      content: "Fit scoring should reward direct skill matches and penalize missing required skills.",
      metadata: { source_file: "job_matching_scoring_rubric.md" },
      score: 0.92,
      source_file: "job_matching_scoring_rubric.md",
    },
  ],
  human_review_required: true,
  warnings: [
    "AI does not submit applications automatically. Human approval is required.",
    "Missing fields: portfolio, salary_expectation, work_authorization.",
  ],
  demo_mode: true,
};

