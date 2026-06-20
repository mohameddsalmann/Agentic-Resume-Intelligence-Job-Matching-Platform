"use client";

import { motion } from "framer-motion";
import { Target, Check, X, AlertTriangle } from "lucide-react";
import type { JobMatchReport } from "@/lib/schemas/analysis";
import EvidenceView from "@/components/EvidenceView";

interface JobMatchReportPanelProps {
  report: JobMatchReport;
}

export default function JobMatchReportPanel({ report }: JobMatchReportPanelProps) {
  const scoreColor = report.fit_score >= 80 ? "text-green-400" : report.fit_score >= 65 ? "text-amber-400" : "text-red-400";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-6"
    >
      <h3 className="text-lg font-semibold mb-4 text-gray-200 flex items-center gap-2">
        <Target className="w-5 h-5 text-indigo-400" />
        Job Match Report
      </h3>

      {/* Fit Score Gauge */}
      <div className="flex items-center gap-4 mb-4">
        <div className="relative w-24 h-24">
          <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
            <circle
              cx="50" cy="50" r="40" fill="none" stroke="url(#fitGradient)" strokeWidth="8"
              strokeDasharray={`${(report.fit_score / 100) * 251.2} 251.2`}
              strokeLinecap="round"
            />
            <defs>
              <linearGradient id="fitGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#22c55e" />
                <stop offset="100%" stopColor="#6366f1" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className={`text-2xl font-bold ${scoreColor}`}>{report.fit_score}</span>
          </div>
        </div>
        <div>
          <p className="text-sm text-gray-400">Fit Score</p>
          <span className={`text-sm font-medium ${scoreColor}`}>{report.recommendation}</span>
        </div>
      </div>

      {/* Matched / Missing Skills */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <div>
          <h4 className="text-sm font-medium text-green-400 mb-2 flex items-center gap-1">
            <Check className="w-4 h-4" /> Matched Skills
          </h4>
          <div className="flex flex-wrap gap-2">
            {report.matched_skills.map((s, i) => (
              <span key={i} className="px-3 py-1 rounded-full bg-green-500/10 border border-green-500/20 text-xs text-green-300">
                {s}
              </span>
            ))}
          </div>
        </div>
        <div>
          <h4 className="text-sm font-medium text-red-400 mb-2 flex items-center gap-1">
            <X className="w-4 h-4" /> Missing Skills
          </h4>
          <div className="flex flex-wrap gap-2">
            {report.missing_skills.length > 0 ? (
              report.missing_skills.map((s, i) => (
                <span key={i} className="px-3 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-xs text-red-300">
                  {s}
                </span>
              ))
            ) : (
              <span className="text-xs text-gray-600">No missing skills</span>
            )}
          </div>
        </div>
      </div>

      {/* Alignment & Relevance */}
      <div className="space-y-2 mb-4">
        <div className="p-3 rounded-lg bg-black/20">
          <p className="text-xs text-gray-500 mb-1">Experience Alignment</p>
          <p className="text-sm text-gray-300">{report.experience_alignment}</p>
        </div>
        <div className="p-3 rounded-lg bg-black/20">
          <p className="text-xs text-gray-500 mb-1">Project Relevance</p>
          <p className="text-sm text-gray-300">{report.project_relevance}</p>
        </div>
      </div>

      {/* Risk Flags */}
      {report.risk_flags.length > 0 && (
        <div className="mb-4">
          <h4 className="text-sm font-medium text-amber-400 mb-2 flex items-center gap-1">
            <AlertTriangle className="w-4 h-4" /> Risk Flags
          </h4>
          <ul className="space-y-1">
            {report.risk_flags.map((flag, i) => (
              <li key={i} className="text-xs text-amber-300">• {flag}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Skill Evidence */}
      {report.skill_evidence && report.skill_evidence.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-gray-400 mb-2">Skill Evidence</h4>
          <div className="space-y-2">
            {report.skill_evidence.map((ev, i) => (
              <div key={i} className="p-3 rounded-lg bg-black/20">
                <p className="text-sm text-gray-200 font-medium">{ev.skill}</p>
                <EvidenceView title={ev.reason || ev.skill} evidence={ev} />
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
