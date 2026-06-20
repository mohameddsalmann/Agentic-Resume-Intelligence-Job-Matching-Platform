"use client";

import { motion } from "framer-motion";
import { GitBranch, ArrowRight } from "lucide-react";
import type { ResumeVersion } from "@/lib/schemas/analysis";

interface VersionIntegrityPanelProps {
  versions: ResumeVersion[];
}

export default function VersionIntegrityPanel({ versions }: VersionIntegrityPanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-6"
    >
      <h3 className="text-lg font-semibold mb-4 text-gray-200 flex items-center gap-2">
        <GitBranch className="w-5 h-5 text-indigo-400" />
        Resume Version Integrity
      </h3>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {versions.map((version, i) => (
          <div key={i} className="relative">
            {i < versions.length - 1 && (
              <div className="hidden md:flex absolute top-1/2 -right-2 z-10">
                <ArrowRight className="w-4 h-4 text-gray-600" />
              </div>
            )}
            <div className="p-4 rounded-xl bg-black/20 border border-gray-800 h-full">
              <div className="flex items-center gap-2 mb-2">
                <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-xs text-indigo-300 font-mono">
                  {version.version}
                </span>
                <span className="text-sm text-gray-300 font-medium">{version.label}</span>
              </div>
              <p className="text-xs text-gray-400 mb-3">{version.summary}</p>
              <ul className="space-y-1">
                {version.changes.map((change, j) => (
                  <li key={j} className="text-xs text-gray-500">• {change}</li>
                ))}
              </ul>
              <p className="text-xs text-gray-600 mt-3">
                {new Date(version.created_at).toLocaleString()}
              </p>
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
