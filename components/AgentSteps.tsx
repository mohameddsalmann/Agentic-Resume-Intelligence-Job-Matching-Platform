"use client";

import { motion } from "framer-motion";
import { Check, Loader2, Circle } from "lucide-react";

interface AgentStepsProps {
  currentStep: number;
  isRunning: boolean;
}

const STEPS = [
  "Parse Candidate Profile",
  "Normalize Resume Data",
  "Retrieve ATS & Hiring Rules (RAG)",
  "Match Profile Against JD",
  "Generate ATS Resume",
  "Auto-fill Employer Form",
  "Calculate Fit Score",
  "Create Audit Trail",
  "Await Human Approval",
  "Version Integrity",
  "Safety Check",
];

export default function AgentSteps({ currentStep, isRunning }: AgentStepsProps) {
  return (
    <div className="glass rounded-2xl p-6">
      <h3 className="text-lg font-semibold mb-4 text-gray-200">Agentic Workflow Timeline</h3>
      <div className="space-y-1">
        {STEPS.map((step, i) => {
          const isComplete = i < currentStep;
          const isActive = i === currentStep && isRunning;
          const isPending = i > currentStep || (!isRunning && i >= currentStep);

          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.3, delay: i * 0.05 }}
              className="flex items-center gap-3 py-2"
            >
              <div className="relative flex items-center justify-center">
                {isComplete && (
                  <div className="w-8 h-8 rounded-full bg-green-500/20 flex items-center justify-center">
                    <Check className="w-4 h-4 text-green-400" />
                  </div>
                )}
                {isActive && (
                  <div className="w-8 h-8 rounded-full bg-indigo-500/30 flex items-center justify-center pulse-glow">
                    <Loader2 className="w-4 h-4 text-indigo-400 animate-spin" />
                  </div>
                )}
                {isPending && (
                  <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center">
                    <Circle className="w-3 h-3 text-gray-600" />
                  </div>
                )}
                {i < STEPS.length - 1 && (
                  <div
                    className={`absolute top-8 left-1/2 -translate-x-1/2 w-0.5 h-6 ${
                      isComplete ? "bg-green-500/40" : "bg-white/10"
                    }`}
                  />
                )}
              </div>
              <span
                className={`text-sm ${
                  isComplete
                    ? "text-gray-300"
                    : isActive
                    ? "text-indigo-300 font-medium"
                    : "text-gray-600"
                }`}
              >
                {step}
              </span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
