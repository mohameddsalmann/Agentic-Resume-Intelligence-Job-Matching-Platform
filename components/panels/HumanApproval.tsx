"use client";

import { motion } from "framer-motion";
import { ShieldAlert, Lock, Unlock } from "lucide-react";

interface HumanApprovalPanelProps {
  approved: boolean;
  onToggle: (approved: boolean) => void;
}

export default function HumanApprovalPanel({ approved, onToggle }: HumanApprovalPanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`glass rounded-2xl p-6 ${approved ? "border-green-500/30" : "border-amber-500/20"}`}
    >
      <h3 className="text-lg font-semibold mb-4 text-gray-200 flex items-center gap-2">
        <ShieldAlert className={`w-5 h-5 ${approved ? "text-green-400" : "text-amber-400"}`} />
        Human Approval Required
      </h3>

      <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20 mb-4">
        <p className="text-sm text-amber-200">
          AI does not submit applications automatically. Human approval is required before any export, distribution, or mock employer submission.
        </p>
      </div>

      <button
        onClick={() => onToggle(!approved)}
        className={`w-full px-4 py-3 rounded-xl font-medium transition-all flex items-center justify-center gap-2 ${
          approved
            ? "bg-green-500/20 border border-green-500/30 text-green-300"
            : "bg-amber-500/10 border border-amber-500/20 text-amber-300 hover:bg-amber-500/20"
        }`}
      >
        {approved ? (
          <>
            <Unlock className="w-5 h-5" />
            Approved — exports and submission unlocked
          </>
        ) : (
          <>
            <Lock className="w-5 h-5" />
            Click to approve and unlock
          </>
        )}
      </button>
    </motion.div>
  );
}
