"use client";

import { useState, useCallback } from "react";
import { motion } from "framer-motion";
import { Sparkles, Zap, Shield, FileText, Brain, Target } from "lucide-react";

interface HeroProps {
  onRunDemo: () => void;
  onViewArchitecture: () => void;
}

export default function Hero({ onRunDemo, onViewArchitecture }: HeroProps) {
  return (
    <section className="relative min-h-screen flex items-center justify-center grid-bg overflow-hidden">
      {/* Animated background orbs */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl float" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/20 rounded-full blur-3xl float" style={{ animationDelay: "2s" }} />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-pink-500/10 rounded-full blur-3xl" />

      <div className="relative z-10 max-w-5xl mx-auto px-6 text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass mb-6"
        >
          <Sparkles className="w-4 h-4 text-indigo-400" />
          <span className="text-sm text-gray-300">Agentic Resume Intelligence Platform</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.1 }}
          className="text-5xl md:text-7xl font-bold mb-6 leading-tight"
        >
          <span className="gradient-text">AI-Powered</span>
          <br />
          Resume & Job Matching
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="text-lg md:text-xl text-gray-400 mb-10 max-w-2xl mx-auto"
        >
          Transform messy resumes into ATS-ready profiles, auto-fill employer forms, compute fit scores, and maintain versioned audit trails — with human approval at every step.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="flex flex-col sm:flex-row gap-4 justify-center"
        >
          <button
            onClick={onRunDemo}
            className="px-8 py-4 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-semibold glow-accent hover:glow-accent-strong transition-all flex items-center justify-center gap-2"
          >
            <Zap className="w-5 h-5" />
            Run Recruiter Demo
          </button>
          <button
            onClick={onViewArchitecture}
            className="px-8 py-4 rounded-xl glass text-gray-200 font-semibold hover:bg-white/10 transition-all flex items-center justify-center gap-2"
          >
            <Brain className="w-5 h-5" />
            View Architecture
          </button>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.6 }}
          className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-16 max-w-3xl mx-auto"
        >
          {[
            { icon: FileText, label: "ATS Resume" },
            { icon: Target, label: "Job Fit Score" },
            { icon: Shield, label: "Audit Trail" },
            { icon: Brain, label: "RAG Evidence" },
          ].map((item, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, delay: 0.7 + i * 0.1 }}
              className="glass rounded-xl p-4 flex flex-col items-center gap-2"
            >
              <item.icon className="w-6 h-6 text-indigo-400" />
              <span className="text-sm text-gray-400">{item.label}</span>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
