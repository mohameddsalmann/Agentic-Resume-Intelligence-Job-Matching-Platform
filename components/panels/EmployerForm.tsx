"use client";

import { motion } from "framer-motion";
import { FileEdit, AlertCircle } from "lucide-react";
import type { EmployerForm } from "@/lib/schemas/analysis";

interface EmployerFormPanelProps {
  form: EmployerForm;
}

export default function EmployerFormPanel({ form }: EmployerFormPanelProps) {
  const fields: { label: string; key: keyof EmployerForm; isList?: boolean }[] = [
    { label: "Full Name", key: "full_name" },
    { label: "Email", key: "email" },
    { label: "Phone", key: "phone" },
    { label: "LinkedIn", key: "linkedin" },
    { label: "GitHub", key: "github" },
    { label: "Portfolio", key: "portfolio" },
    { label: "Current Location", key: "current_location" },
    { label: "Notice Period", key: "notice_period" },
    { label: "Target Role", key: "target_role" },
    { label: "Years of Experience", key: "years_of_experience" },
    { label: "Work Preference", key: "work_preference" },
    { label: "Top Skills", key: "top_skills", isList: true },
    { label: "Candidate Summary", key: "candidate_summary" },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-6"
    >
      <h3 className="text-lg font-semibold mb-4 text-gray-200 flex items-center gap-2">
        <FileEdit className="w-5 h-5 text-indigo-400" />
        Employer Form Auto-Fill
      </h3>

      {form.needs_review_fields && form.needs_review_fields.length > 0 && (
        <div className="mb-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
          <p className="text-xs text-amber-300 flex items-center gap-1">
            <AlertCircle className="w-3 h-3" />
            Fields needing review: {form.needs_review_fields.join(", ")}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {fields.map((field) => {
          const value = form[field.key];
          const needsReview = form.needs_review_fields?.includes(field.key as string);
          const isEmpty = !value || (Array.isArray(value) && value.length === 0);

          return (
            <div
              key={field.key}
              className={`p-3 rounded-lg ${
                needsReview
                  ? "bg-amber-500/5 border border-amber-500/20"
                  : isEmpty
                  ? "bg-red-500/5 border border-red-500/10"
                  : "bg-black/20 border border-gray-800"
              }`}
            >
              <p className="text-xs text-gray-500 mb-1">{field.label}</p>
              {field.isList ? (
                <div className="flex flex-wrap gap-1">
                  {(value as string[]).map((s, i) => (
                    <span key={i} className="px-2 py-0.5 rounded bg-indigo-500/10 text-xs text-indigo-300">
                      {s}
                    </span>
                  ))}
                </div>
              ) : (
                <p className={`text-sm ${isEmpty ? "text-gray-600 italic" : "text-gray-200"}`}>
                  {isEmpty ? "Not provided" : String(value)}
                </p>
              )}
              {needsReview && (
                <span className="text-xs text-amber-400 mt-1 block">⚠ Needs review</span>
              )}
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
