"use client";

import { motion } from "framer-motion";
import { User, Mail, Phone, MapPin, Link as LinkIcon, GitBranch, Globe, Briefcase, GraduationCap, Award } from "lucide-react";
import type { CandidateProfile } from "@/lib/schemas/candidate";

const STATUS_CONFIG: Record<string, { color: string; label: string; icon: string }> = {
  source_confirmed: { color: "text-blue-400 bg-blue-500/10 border-blue-500/20", label: "Source Confirmed", icon: "✓" },
  inferred: { color: "text-amber-400 bg-amber-500/10 border-amber-500/20", label: "Inferred", icon: "~" },
  missing: { color: "text-red-400 bg-red-500/10 border-red-500/20", label: "Missing", icon: "✗" },
  needs_review: { color: "text-orange-400 bg-orange-500/10 border-orange-500/20", label: "Needs Review", icon: "!" },
  externally_verified: { color: "text-purple-400 bg-purple-500/10 border-purple-500/20", label: "Externally Verified", icon: "✓✓" },
};

function confidenceColor(conf: number): string {
  if (conf >= 0.8) return "text-green-400";
  if (conf >= 0.5) return "text-amber-400";
  return "text-red-400";
}

function FieldDisplay({ label, field, icon: Icon }: { label: string; field: any; icon: any }) {
  if (!field) return null;
  const status = STATUS_CONFIG[field.status] || STATUS_CONFIG.needs_review;
  const isEmpty = !field.value || (Array.isArray(field.value) && field.value.length === 0);

  return (
    <div className="flex items-start gap-3 py-2">
      <Icon className="w-4 h-4 text-gray-500 mt-0.5 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-gray-500">{label}:</span>
          <span className={`text-sm ${isEmpty ? "text-gray-600 italic" : "text-gray-200"}`}>
            {isEmpty ? "Not provided" : Array.isArray(field.value) ? field.value.join(", ") : String(field.value)}
          </span>
          <span className={`text-xs px-2 py-0.5 rounded-full border ${status.color}`}>
            {status.icon} {status.label}
          </span>
          <span className={`text-xs ${confidenceColor(field.confidence)}`}>
            {Math.round(field.confidence * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
}

interface CandidateProfilePanelProps {
  profile: CandidateProfile;
}

export default function CandidateProfilePanel({ profile }: CandidateProfilePanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-6"
    >
      <h3 className="text-lg font-semibold mb-4 text-gray-200 flex items-center gap-2">
        <User className="w-5 h-5 text-indigo-400" />
        Candidate Profile
      </h3>

      <div className="space-y-1">
        <FieldDisplay label="Name" field={profile.name} icon={User} />
        <FieldDisplay label="Title" field={profile.title} icon={Briefcase} />
        <FieldDisplay label="Email" field={profile.email} icon={Mail} />
        <FieldDisplay label="Phone" field={profile.phone} icon={Phone} />
        <FieldDisplay label="Location" field={profile.location} icon={MapPin} />
        <FieldDisplay label="LinkedIn" field={profile.linkedin} icon={LinkIcon} />
        <FieldDisplay label="GitHub" field={profile.github} icon={GitBranch} />
        <FieldDisplay label="Portfolio" field={profile.portfolio} icon={Globe} />
        <FieldDisplay label="Skills" field={profile.skills} icon={Award} />
        <FieldDisplay label="Experience (years)" field={profile.experience_years} icon={Briefcase} />
      </div>

      {profile.experience && profile.experience.length > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-medium text-gray-400 mb-2">Work Experience</h4>
          {profile.experience.map((exp, i) => (
            <div key={i} className="p-3 rounded-lg bg-black/20 mb-2">
              <p className="text-sm text-gray-200 font-medium">{exp.title} — {exp.company}</p>
              <p className="text-xs text-gray-500">{exp.start_date} - {exp.end_date || "Present"}</p>
              {exp.achievements && exp.achievements.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {exp.achievements.map((a, j) => (
                    <li key={j} className="text-xs text-gray-400">• {a}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {profile.education && profile.education.length > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-medium text-gray-400 mb-2 flex items-center gap-1">
            <GraduationCap className="w-4 h-4" /> Education
          </h4>
          {profile.education.map((edu, i) => (
            <div key={i} className="p-3 rounded-lg bg-black/20 mb-2">
              <p className="text-sm text-gray-200">{edu.degree}{edu.field ? `, ${edu.field}` : ""}</p>
              <p className="text-xs text-gray-500">{edu.institution}{edu.end_date ? ` (${edu.end_date})` : ""}</p>
            </div>
          ))}
        </div>
      )}

      {profile.missing_fields && profile.missing_fields.length > 0 && (
        <div className="mt-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20">
          <p className="text-xs text-red-300">
            <strong>Missing fields:</strong> {profile.missing_fields.join(", ")}
          </p>
        </div>
      )}
    </motion.div>
  );
}
