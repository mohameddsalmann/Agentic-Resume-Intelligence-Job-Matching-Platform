"use client";

import { motion } from "framer-motion";
import { FileText, TrendingUp } from "lucide-react";
import type { ATSResume } from "@/lib/schemas/analysis";
import EvidenceView from "@/components/EvidenceView";

interface ATSResumePanelProps {
  ats: ATSResume;
}

export default function ATSResumePanel({ ats }: ATSResumePanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-6"
    >
      <h3 className="text-lg font-semibold mb-4 text-gray-200 flex items-center gap-2">
        <FileText className="w-5 h-5 text-indigo-400" />
        ATS Resume Improvements
      </h3>

      {/* ATS Score Gauge */}
      <div className="flex items-center gap-4 mb-4">
        <div className="relative w-24 h-24">
          <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
            <circle
              cx="50" cy="50" r="40" fill="none" stroke="url(#gradient)" strokeWidth="8"
              strokeDasharray={`${(ats.ats_score / 100) * 251.2} 251.2`}
              strokeLinecap="round"
            />
            <defs>
              <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#6366f1" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-2xl font-bold text-gray-200">{ats.ats_score}</span>
          </div>
        </div>
        <div>
          <p className="text-sm text-gray-400">ATS Compatibility Score</p>
          <p className="text-xs text-gray-500 flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-green-400" />
            Optimized for ATS parsing
          </p>
        </div>
      </div>

      {/* Summary */}
      <div className="mb-4">
        <h4 className="text-sm font-medium text-gray-400 mb-2">Improved Summary</h4>
        {ats.original_summary && (
          <div className="p-3 rounded-lg bg-red-500/5 border border-red-500/10 mb-2">
            <p className="text-xs text-gray-500 mb-1">Original:</p>
            <p className="text-sm text-gray-400 line-through">{ats.original_summary}</p>
          </div>
        )}
        <div className="p-3 rounded-lg bg-green-500/5 border border-green-500/10">
          <p className="text-xs text-gray-500 mb-1">Improved:</p>
          <p className="text-sm text-gray-200">{ats.improved_summary}</p>
        </div>
      </div>

      {/* Bullet Improvements */}
      <div className="mb-4">
        <h4 className="text-sm font-medium text-gray-400 mb-2">Bullet Improvements</h4>
        <div className="space-y-3">
          {ats.improved_bullets.map((bullet, i) => (
            <div key={i} className="p-3 rounded-lg bg-black/20">
              <div className="mb-2">
                <p className="text-xs text-gray-500 mb-1">Original:</p>
                <p className="text-sm text-gray-400">{bullet.original}</p>
              </div>
              <div className="mb-2">
                <p className="text-xs text-gray-500 mb-1">Improved:</p>
                <p className="text-sm text-gray-200">{bullet.improved}</p>
              </div>
              <EvidenceView title={bullet.reason} evidence={bullet} />
            </div>
          ))}
        </div>
      </div>

      {/* Keywords Added */}
      {ats.keywords_added.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-gray-400 mb-2">Keywords Added</h4>
          <div className="flex flex-wrap gap-2">
            {ats.keywords_added.map((kw, i) => (
              <span key={i} className="px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-300">
                {kw}
              </span>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
