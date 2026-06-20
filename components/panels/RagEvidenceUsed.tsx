"use client";

import { motion } from "framer-motion";
import { BookOpen, FileText, AlertCircle } from "lucide-react";
import type { RAGEvidence } from "@/lib/schemas/analysis";

interface RagEvidenceUsedProps {
  evidence: RAGEvidence[];
  ragStatus?: "live" | "demo" | "unavailable";
}

// Map each knowledge-base source file to what it influenced in the workflow.
function usedFor(sourceFile: string): string {
  const f = sourceFile.toLowerCase();
  if (f.includes("ats_resume")) return "ATS resume bullet improvements";
  if (f.includes("resume_bullet")) return "Resume bullet clarity & measurable impact";
  if (f.includes("job_matching") || f.includes("scoring")) return "Fit score calculation";
  if (f.includes("employer_form")) return "Employer form field mapping";
  if (f.includes("candidate_data_integrity")) return "Missing-field handling & anti-fabrication";
  if (f.includes("bias")) return "Bias mitigation / protected-trait exclusion";
  if (f.includes("hiring_criteria")) return "Role fit evaluation";
  return "Analysis guidance";
}

function prettyName(sourceFile: string): string {
  return sourceFile
    .replace(/\.md$/, "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function RagEvidenceUsed({ evidence, ragStatus }: RagEvidenceUsedProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-6"
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-200 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-indigo-400" />
          RAG Evidence Used
        </h3>
        {ragStatus && (
          <span
            className={`text-xs px-2 py-1 rounded-full border ${
              ragStatus === "live"
                ? "bg-green-500/10 border-green-500/30 text-green-300"
                : ragStatus === "demo"
                ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                : "bg-red-500/10 border-red-500/30 text-red-300"
            }`}
          >
            {ragStatus === "live" ? "Live retrieval" : ragStatus === "demo" ? "Demo evidence" : "Not configured"}
          </span>
        )}
      </div>

      {evidence.length === 0 ? (
        <p className="text-sm text-amber-400/80 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          RAG evidence unavailable — set EMBEDDING_API_KEY + EMBEDDING_BASE_URL and Upstash Vector
          credentials, then run <code className="font-mono bg-black/30 px-1 rounded">npm run seed:rag</code>.
        </p>
      ) : (
        <div className="space-y-3">
          {evidence.map((ev, i) => {
            const source = ev.source_file || "knowledge_base";
            return (
              <div key={i} className="p-4 rounded-xl bg-black/20 border border-gray-800">
                <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                  <span className="text-sm font-semibold text-gray-100 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-300 text-xs flex items-center justify-center">
                      {i + 1}
                    </span>
                    {prettyName(source)}
                  </span>
                  {typeof ev.score === "number" && (
                    <span className="text-xs text-gray-500 font-mono">
                      score {ev.score.toFixed(3)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 flex items-center gap-1 mb-2">
                  <FileText className="w-3 h-3" /> {source}
                </p>
                <p className="text-sm text-gray-400 mb-2">{ev.content}</p>
                <p className="text-xs text-indigo-300">
                  <span className="text-gray-500">Used for:</span> {usedFor(source)}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
