"use client";

import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Play, Loader2, FileText, Briefcase, Target, Clock, Zap, AlertCircle, Rocket } from "lucide-react";
import ResumeUploader from "./ResumeUploader";
import ParsedPreview from "./ParsedPreview";
import AgentSteps from "./AgentSteps";
import ExportBar from "./ExportBar";
import SystemStatusCard from "./SystemStatusCard";
import RagEvidenceUsed from "./panels/RagEvidenceUsed";
import CandidateProfilePanel from "./panels/CandidateProfile";
import ATSResumePanel from "./panels/ATSResume";
import JobMatchReportPanel from "./panels/JobMatchReport";
import EmployerFormPanel from "./panels/EmployerForm";
import VersionIntegrityPanel from "./panels/VersionIntegrity";
import AuditTrailPanel from "./panels/AuditTrail";
import HumanApprovalPanel from "./panels/HumanApproval";
import MockEmployerPayloadPanel from "./panels/MockEmployerPayload";
import { sampleResume, sampleJobDescription, sampleTargetRole, sampleSeniority, sampleNoticePeriod } from "@/lib/sampleData";
import type { AnalysisResponse } from "@/lib/schemas/analysis";
import type { CandidateInput } from "@/lib/schemas/candidate";

interface DemoDashboardProps {
  demoMode: boolean;
}

export default function DemoDashboard({ demoMode }: DemoDashboardProps) {
  const [resumeText, setResumeText] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [targetRole, setTargetRole] = useState("Software Engineer");
  const [seniority, setSeniority] = useState("Mid");
  const [noticePeriod, setNoticePeriod] = useState("30 days");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<AnalysisResponse | null>(null);
  const [approved, setApproved] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const dashboardRef = useRef<HTMLDivElement>(null);

  const scrollToDashboard = () => {
    dashboardRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const loadDemo = () => {
    setResumeText(sampleResume);
    setJobDescription(sampleJobDescription);
    setTargetRole(sampleTargetRole);
    setSeniority(sampleSeniority);
    setNoticePeriod(sampleNoticePeriod);
    scrollToDashboard();
  };

  const runAnalysis = async (override?: Partial<CandidateInput>) => {
    const input: CandidateInput = {
      resume_text: override?.resume_text ?? resumeText,
      job_description: override?.job_description ?? jobDescription,
      target_role: override?.target_role ?? targetRole,
      seniority: override?.seniority ?? seniority,
      notice_period: override?.notice_period ?? noticePeriod,
    };

    if (input.resume_text.trim().length < 10) {
      setError("Please provide resume text (paste or upload).");
      return;
    }
    if (input.job_description.trim().length < 10) {
      setError("Please provide a job description.");
      return;
    }

    setError(null);
    setLoading(true);
    setResponse(null);
    setApproved(false);
    setCurrentStep(0);

    // Animate steps
    const stepInterval = setInterval(() => {
      setCurrentStep((prev) => {
        if (prev >= 10) {
          clearInterval(stepInterval);
          return 11;
        }
        return prev + 1;
      });
    }, 400);

    try {
      const res = await fetch("/api/analyze-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Analysis failed.");
        clearInterval(stepInterval);
        setLoading(false);
        return;
      }

      // Complete all steps
      clearInterval(stepInterval);
      setCurrentStep(11);
      setResponse(data as AnalysisResponse);
    } catch (err) {
      setError("Failed to run analysis. Please try again.");
      clearInterval(stepInterval);
    } finally {
      setLoading(false);
    }
  };

  // One-click CTO demo: load sample data, run the full workflow, scroll to results.
  const runCtoDemo = () => {
    setResumeText(sampleResume);
    setJobDescription(sampleJobDescription);
    setTargetRole(sampleTargetRole);
    setSeniority(sampleSeniority);
    setNoticePeriod(sampleNoticePeriod);
    scrollToDashboard();
    runAnalysis({
      resume_text: sampleResume,
      job_description: sampleJobDescription,
      target_role: sampleTargetRole,
      seniority: sampleSeniority,
      notice_period: sampleNoticePeriod,
    });
  };

  return (
    <section ref={dashboardRef} className="relative min-h-screen py-20 grid-bg">
      <div className="max-w-7xl mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-10"
        >
          <h2 className="text-3xl md:text-4xl font-bold mb-3">
            <span className="gradient-text">Recruiter Dashboard</span>
          </h2>
          <p className="text-gray-400">Paste a resume, add a job description, and run the agentic workflow.</p>
        </motion.div>

        {demoMode && (
          <div className="mb-6 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0" />
            <p className="text-sm text-amber-300">
              <strong>Demo mode active:</strong> Missing AI/vector credentials. Results will be deterministic mock outputs with the same schema.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Input Column */}
          <div className="lg:col-span-2 space-y-4">
            {/* Resume Input */}
            <div className="glass rounded-2xl p-6">
              <h3 className="text-lg font-semibold mb-4 text-gray-200 flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-400" />
                Resume Input
              </h3>
              <ResumeUploader onTextExtracted={(text) => setResumeText(text)} />
              <div className="mt-4">
                <textarea
                  value={resumeText}
                  onChange={(e) => setResumeText(e.target.value)}
                  placeholder="Or paste resume text here..."
                  className="w-full h-48 bg-black/30 rounded-lg p-3 text-sm text-gray-300 font-mono resize-none border border-gray-700 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              {resumeText && <ParsedPreview text={resumeText} onTextChange={setResumeText} />}
            </div>

            {/* Job Description */}
            <div className="glass rounded-2xl p-6">
              <h3 className="text-lg font-semibold mb-4 text-gray-200 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-indigo-400" />
                Job Description
              </h3>
              <textarea
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste job description here..."
                className="w-full h-40 bg-black/30 rounded-lg p-3 text-sm text-gray-300 resize-none border border-gray-700 focus:border-indigo-500 focus:outline-none"
              />
              <button
                onClick={() => setJobDescription(sampleJobDescription)}
                className="mt-2 text-xs text-indigo-400 hover:text-indigo-300"
              >
                Load Sample JD
              </button>
            </div>

            {/* Parameters */}
            <div className="glass rounded-2xl p-6">
              <h3 className="text-lg font-semibold mb-4 text-gray-200">Analysis Parameters</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs text-gray-500 flex items-center gap-1 mb-1">
                    <Target className="w-3 h-3" /> Target Role
                  </label>
                  <select
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    className="w-full bg-black/30 rounded-lg p-2 text-sm text-gray-300 border border-gray-700 focus:border-indigo-500 focus:outline-none"
                  >
                    <option>Software Engineer</option>
                    <option>Junior Developer</option>
                    <option>AI Engineer</option>
                    <option>Backend Engineer</option>
                    <option>Full Stack Developer</option>
                    <option>Data Scientist</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Seniority</label>
                  <select
                    value={seniority}
                    onChange={(e) => setSeniority(e.target.value)}
                    className="w-full bg-black/30 rounded-lg p-2 text-sm text-gray-300 border border-gray-700 focus:border-indigo-500 focus:outline-none"
                  >
                    <option>Junior</option>
                    <option>Mid</option>
                    <option>Senior</option>
                    <option>Lead</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-500 flex items-center gap-1 mb-1">
                    <Clock className="w-3 h-3" /> Notice Period
                  </label>
                  <input
                    type="text"
                    value={noticePeriod}
                    onChange={(e) => setNoticePeriod(e.target.value)}
                    className="w-full bg-black/30 rounded-lg p-2 text-sm text-gray-300 border border-gray-700 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={runCtoDemo}
                disabled={loading}
                className="flex-1 px-6 py-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold glow-accent hover:glow-accent-strong transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Rocket className="w-5 h-5" />}
                {loading ? "Running Full Demo..." : "Run CTO Demo"}
              </button>
              <button
                onClick={() => runAnalysis()}
                disabled={loading}
                className="flex-1 px-6 py-4 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-semibold glow-accent hover:glow-accent-strong transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5" />}
                {loading ? "Running Agentic Workflow..." : "Run Agentic Matching"}
              </button>
              <button
                onClick={loadDemo}
                disabled={loading}
                className="px-6 py-4 rounded-xl glass text-gray-200 font-semibold hover:bg-white/10 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Zap className="w-5 h-5 text-amber-400" />
                Load Sample Only
              </button>
            </div>

            {error && (
              <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400" />
                <p className="text-sm text-red-300">{error}</p>
              </div>
            )}
          </div>

          {/* Right: Agent Steps */}
          <div className="lg:col-span-1">
            <AgentSteps currentStep={currentStep} isRunning={loading} />
          </div>
        </div>

        {/* Output Panels */}
        <AnimatePresence>
          {response && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-10 space-y-6"
            >
              {/* System Status — CTO can read the whole system at a glance */}
              <SystemStatusCard status={response.system_status} />

              {/* Warnings */}
              {response.warnings.length > 0 && (
                <div className="glass rounded-xl p-4 space-y-1">
                  {response.warnings.map((w, i) => (
                    <p key={i} className="text-xs text-amber-300 flex items-start gap-1">
                      <AlertCircle className="w-3 h-3 mt-0.5 flex-shrink-0" />
                      {w}
                    </p>
                  ))}
                </div>
              )}

              {/* RAG Evidence Used — prominent, with source + what it influenced */}
              <RagEvidenceUsed
                evidence={response.rag_evidence}
                ragStatus={response.system_status?.rag}
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <CandidateProfilePanel profile={response.candidate_profile} />
                <ATSResumePanel ats={response.ats_resume} />
                <JobMatchReportPanel report={response.job_match} />
                <EmployerFormPanel form={response.employer_form} />
              </div>

              <VersionIntegrityPanel versions={response.version_history} />
              <AuditTrailPanel events={response.audit_trail} />

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <HumanApprovalPanel approved={approved} onToggle={setApproved} />
                <div className="lg:col-span-2">
                  <MockEmployerPayloadPanel response={response} approved={approved} />
                </div>
              </div>

              <ExportBar response={response} disabled={!approved} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
