"use client";

import { motion } from "framer-motion";
import { Cpu, Database, ShieldCheck, UserCheck, Lock } from "lucide-react";
import type { SystemStatus } from "@/lib/schemas/analysis";

interface SystemStatusCardProps {
  status?: SystemStatus;
}

type Tone = "green" | "amber" | "red" | "indigo";

const toneStyles: Record<Tone, string> = {
  green: "bg-green-500/10 border-green-500/30 text-green-300",
  amber: "bg-amber-500/10 border-amber-500/30 text-amber-300",
  red: "bg-red-500/10 border-red-500/30 text-red-300",
  indigo: "bg-indigo-500/10 border-indigo-500/30 text-indigo-300",
};

const dotStyles: Record<Tone, string> = {
  green: "bg-green-400",
  amber: "bg-amber-400",
  red: "bg-red-400",
  indigo: "bg-indigo-400",
};

export default function SystemStatusCard({ status }: SystemStatusCardProps) {
  if (!status) return null;

  const ragTone: Tone =
    status.rag === "live" ? "green" : status.rag === "demo" ? "amber" : "red";
  const ragLabel =
    status.rag === "live" ? "Live" : status.rag === "demo" ? "Demo" : "Not configured";

  const items: { icon: typeof Cpu; label: string; value: string; tone: Tone }[] = [
    {
      icon: Cpu,
      label: "LLM",
      value: status.llm === "live" ? "Live" : "Demo",
      tone: status.llm === "live" ? "green" : "amber",
    },
    { icon: Database, label: "RAG", value: ragLabel, tone: ragTone },
    {
      icon: ShieldCheck,
      label: "Audit Chain",
      value: status.audit_chain === "verified" ? "Verified" : "Not verified",
      tone: status.audit_chain === "verified" ? "green" : "red",
    },
    {
      icon: UserCheck,
      label: "Human Approval",
      value: status.human_approval === "enabled" ? "Enabled" : "Disabled",
      tone: status.human_approval === "enabled" ? "green" : "red",
    },
    {
      icon: Lock,
      label: "Employer Submission",
      value: status.employer_submission === "mock_only" ? "Mock Only" : "Live",
      tone: status.employer_submission === "mock_only" ? "indigo" : "red",
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-6"
    >
      <h3 className="text-lg font-semibold text-gray-200 mb-4 flex items-center gap-2">
        <Cpu className="w-5 h-5 text-indigo-400" />
        System Status
      </h3>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className={`rounded-xl border p-3 flex flex-col gap-2 ${toneStyles[item.tone]}`}
            >
              <div className="flex items-center gap-2 text-xs text-gray-400">
                <Icon className="w-4 h-4" />
                {item.label}
              </div>
              <div className="flex items-center gap-2 font-semibold text-sm">
                <span className={`w-2 h-2 rounded-full ${dotStyles[item.tone]} animate-pulse`} />
                {item.value}
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
