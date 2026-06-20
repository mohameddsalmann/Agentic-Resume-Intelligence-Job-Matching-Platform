"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Send, Eye, Loader2, CheckCircle } from "lucide-react";
import type { AnalysisResponse } from "@/lib/schemas/analysis";

interface MockEmployerPayloadPanelProps {
  response: AnalysisResponse;
  approved: boolean;
}

export default function MockEmployerPayloadPanel({ response, approved }: MockEmployerPayloadPanelProps) {
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<string | null>(null);

  const payload = {
    candidate: response.candidate_profile?.name?.value || "Unknown",
    email: response.candidate_profile?.email?.value || "",
    target_role: response.employer_form?.target_role || "",
    form: response.employer_form,
    ats_resume: response.ats_resume,
    submitted_at: new Date().toISOString(),
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setSubmitResult(null);
    try {
      const res = await fetch("/api/mock-employer-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload, human_approved: true }),
      });
      const data = await res.json();
      if (res.ok) {
        setSubmitResult("✓ Mock submission received. No real employer was contacted.");
      } else {
        setSubmitResult("✗ Submission rejected: " + (data.error || "Unknown error"));
      }
    } catch {
      setSubmitResult("✗ Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-6"
    >
      <h3 className="text-lg font-semibold mb-4 text-gray-200 flex items-center gap-2">
        <Send className="w-5 h-5 text-indigo-400" />
        Mock Employer Payload
      </h3>

      <div className="mb-4 p-3 rounded-lg bg-blue-500/10 border border-blue-500/20">
        <p className="text-xs text-blue-300 flex items-center gap-1">
          <Eye className="w-3 h-3" />
          Preview — this payload would be sent to an employer API. No real submission is made.
        </p>
      </div>

      <pre className="p-4 rounded-lg bg-black/40 text-xs text-gray-400 font-mono overflow-x-auto max-h-64 overflow-y-auto mb-4">
        {JSON.stringify(payload, null, 2)}
      </pre>

      {submitResult && (
        <div className={`mb-4 p-3 rounded-lg flex items-center gap-2 ${
          submitResult.startsWith("✓") ? "bg-green-500/10 border border-green-500/20" : "bg-red-500/10 border border-red-500/20"
        }`}>
          {submitResult.startsWith("✓") ? <CheckCircle className="w-4 h-4 text-green-400" /> : <Eye className="w-4 h-4 text-red-400" />}
          <span className={`text-sm ${submitResult.startsWith("✓") ? "text-green-300" : "text-red-300"}`}>{submitResult}</span>
        </div>
      )}

      <button
        onClick={handleSubmit}
        disabled={!approved || submitting}
        className="w-full px-4 py-3 rounded-xl font-medium transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed bg-gradient-to-r from-indigo-500 to-purple-600 text-white"
      >
        {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
        {approved ? "Submit to Mock Employer" : "Approval required to submit"}
      </button>
    </motion.div>
  );
}
