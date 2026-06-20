"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, FileText } from "lucide-react";

interface EvidenceViewProps {
  title: string;
  evidence: {
    resume_snippet?: string;
    jd_requirement?: string;
    rag_rule?: string;
    reason?: string;
    original?: string;
    improved?: string;
  };
}

export default function EvidenceView({ title, evidence }: EvidenceViewProps) {
  const [open, setOpen] = useState(false);

  const items: { label: string; value?: string }[] = [
    { label: "Resume Snippet", value: evidence.resume_snippet },
    { label: "JD Requirement", value: evidence.jd_requirement },
    { label: "RAG Rule Applied", value: evidence.rag_rule },
    { label: "Reason", value: evidence.reason },
    { label: "Original", value: evidence.original },
    { label: "Improved", value: evidence.improved },
  ].filter((i) => i.value);

  if (items.length === 0) return null;

  return (
    <div className="mt-2">
      <button
        onClick={() => setOpen(!open)}
        className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
      >
        {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        <FileText className="w-3 h-3" />
        Evidence: {title}
      </button>
      {open && (
        <div className="mt-2 p-3 rounded-lg bg-black/30 border border-gray-800 space-y-2">
          {items.map((item, i) => (
            <div key={i}>
              <span className="text-xs text-gray-500 font-medium">{item.label}: </span>
              <span className="text-xs text-gray-400">{item.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
