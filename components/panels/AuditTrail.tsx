"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Shield, ShieldCheck, ShieldAlert, Loader2 } from "lucide-react";
import type { AuditEvent } from "@/lib/schemas/analysis";

interface AuditTrailPanelProps {
  events: AuditEvent[];
}

export default function AuditTrailPanel({ events }: AuditTrailPanelProps) {
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<{ valid: boolean; brokenAtIndex: number | null } | null>(null);

  const handleVerify = async () => {
    setVerifying(true);
    setResult(null);
    try {
      const response = await fetch("/api/verify-audit-chain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audit_events: events }),
      });
      const data = await response.json();
      setResult({ valid: data.valid, brokenAtIndex: data.brokenAtIndex ?? null });
    } catch {
      setResult({ valid: false, brokenAtIndex: null });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-6"
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-200 flex items-center gap-2">
          <Shield className="w-5 h-5 text-indigo-400" />
          Tamper-Evident Audit Trail
        </h3>
        <button
          onClick={handleVerify}
          disabled={verifying || events.length === 0}
          className="px-4 py-2 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/30 text-sm text-indigo-300 transition-all disabled:opacity-50 flex items-center gap-2"
        >
          {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
          Verify Chain
        </button>
      </div>

      {result && (
        <div className={`mb-4 p-3 rounded-lg flex items-center gap-2 ${
          result.valid
            ? "bg-green-500/10 border border-green-500/20"
            : "bg-red-500/10 border border-red-500/20"
        }`}>
          {result.valid ? (
            <>
              <ShieldCheck className="w-4 h-4 text-green-400" />
              <span className="text-sm text-green-300">Audit chain verified — all hashes valid.</span>
            </>
          ) : (
            <>
              <ShieldAlert className="w-4 h-4 text-red-400" />
              <span className="text-sm text-red-300">
                Chain broken{result.brokenAtIndex !== null ? ` at event ${result.brokenAtIndex + 1}` : ""}.
              </span>
            </>
          )}
        </div>
      )}

      <div className="space-y-2 max-h-96 overflow-y-auto">
        {events.map((event, i) => (
          <div key={i} className="p-3 rounded-lg bg-black/20 border border-gray-800">
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm text-gray-200 font-medium">{event.action}</span>
              <span className="text-xs text-gray-600">{new Date(event.timestamp).toLocaleString()}</span>
            </div>
            <div className="flex flex-wrap gap-1 mb-2">
              {event.changed_fields.map((field, j) => (
                <span key={j} className="px-2 py-0.5 rounded bg-indigo-500/10 text-xs text-indigo-400 font-mono">
                  {field}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs text-gray-600 font-mono">
              <span className="text-gray-500">prev:</span>
              <span className="truncate max-w-[120px]">{event.previous_hash.slice(0, 16)}...</span>
              <span className="text-gray-500">hash:</span>
              <span className="truncate max-w-[120px]">{event.event_hash.slice(0, 16)}...</span>
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
