"use client";

import { Download, FileJson, FileText } from "lucide-react";
import type { AnalysisResponse } from "@/lib/schemas/analysis";
import { downloadJSON, downloadPDF } from "@/lib/export";

interface ExportBarProps {
  response: AnalysisResponse;
  disabled: boolean;
}

export default function ExportBar({ response, disabled }: ExportBarProps) {
  if (disabled) {
    return (
      <div className="glass rounded-xl p-4 text-center">
        <p className="text-sm text-gray-500">
          Human approval required to enable exports.
        </p>
      </div>
    );
  }

  return (
    <div className="glass rounded-xl p-4">
      <h4 className="text-sm font-medium text-gray-300 mb-3 flex items-center gap-2">
        <Download className="w-4 h-4 text-indigo-400" />
        Export
      </h4>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <button
          onClick={() => downloadPDF(response)}
          className="flex flex-col items-center gap-1 p-3 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 transition-all"
        >
          <FileText className="w-5 h-5 text-indigo-400" />
          <span className="text-xs text-gray-300">ATS Resume PDF</span>
        </button>
        <button
          onClick={() => downloadJSON(response.candidate_profile, `candidate-profile-${Date.now()}.json`)}
          className="flex flex-col items-center gap-1 p-3 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 transition-all"
        >
          <FileJson className="w-5 h-5 text-purple-400" />
          <span className="text-xs text-gray-300">Profile JSON</span>
        </button>
        <button
          onClick={() => downloadJSON(response.employer_form, `employer-form-${Date.now()}.json`)}
          className="flex flex-col items-center gap-1 p-3 rounded-lg bg-pink-500/10 hover:bg-pink-500/20 border border-pink-500/20 transition-all"
        >
          <FileJson className="w-5 h-5 text-pink-400" />
          <span className="text-xs text-gray-300">Form JSON</span>
        </button>
        <button
          onClick={() => downloadJSON(response.audit_trail, `audit-trail-${Date.now()}.json`)}
          className="flex flex-col items-center gap-1 p-3 rounded-lg bg-green-500/10 hover:bg-green-500/20 border border-green-500/20 transition-all"
        >
          <FileJson className="w-5 h-5 text-green-400" />
          <span className="text-xs text-gray-300">Audit JSON</span>
        </button>
      </div>
    </div>
  );
}
