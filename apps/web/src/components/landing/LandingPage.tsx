"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { cn } from "@/lib/utils";

const ThreeResumePrism = dynamic(
  () => import("@/components/landing/ThreeResumePrism").then((m) => m.ThreeResumePrism),
  {
    ssr: false,
    loading: () => <div className="w-full h-[380px] sm:h-[430px] bg-[#0A1533] animate-pulse" />,
  }
);

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Parse & 8-check quality gate",
    body: "PyMuPDF and DOCX extraction keep embedded LinkedIn and GitHub links. Scanned PDFs, multi-column tables, or broken Arabic shaping automatically route to Gemini Vision.",
  },
  {
    num: "02",
    title: "Verify profile & clarify gaps",
    body: "Two durable LangGraph checkpoints pause for your review: confirm extracted roles at Gate 1, then check missing skills with multi-select boxes or skip reasons at Gate 2.",
  },
  {
    num: "03",
    title: "Audit split-diff & export A4",
    body: "Every rewrite is checked in Python against your EvidencePool. Accept, edit, or reject diffs, then export single-column Classic Harvard or Modern Minimal PDFs.",
  },
];

const ARCHITECTURE_SPECS = [
  {
    index: "01",
    name: "LangGraph",
    role: "Durable HITL StateGraph",
    detail:
      "AsyncPostgresSaver persisted in an isolated langgraph schema. Two real interrupt() gates let you close the tab and resume behind atomic 409 session locks.",
  },
  {
    index: "02",
    name: "Langfuse v5",
    role: "Privacy-Safe Observability",
    detail:
      "Logs node name, provider, model, token usage, latency, and error class on every LLM call without exposing raw CV text or candidate PII.",
  },
  {
    index: "03",
    name: "Gemini + Groq + OpenRouter",
    role: "Multi-Provider Failover",
    detail:
      "Google Gemini 3.1 Flash Lite primary (reasoning disabled, zero truncation on multi-page CVs), native Gemini Vision Tier 2 VLM, Groq failover, and sessionStorage-only BYOK.",
  },
  {
    index: "04",
    name: "FastAPI + Pydantic v2",
    role: "Strict Schema API",
    detail:
      "Structured JSON extraction with error-feedback repair loops, authenticated fetch SSE progress streaming, and parallel upfront JD parsing.",
  },
  {
    index: "05",
    name: "PyMuPDF + WeasyPrint",
    role: "ATS Ingestion & Bilingual PDF",
    detail:
      "Hyperlink-preserving parsing paired with deterministic single-column English LTR and Arabic RTL rendering using Noto Arabic and <bdi dir='ltr'> isolation.",
  },
  {
    index: "06",
    name: "Supabase RLS + Next.js 16 + Three.js",
    role: "Private Full-Stack Workbench",
    detail:
      "Postgres 17 with Row-Level Security, ES256 JWKS auth, private 5 MB bucket, One-Click Delete All My Data, React 19 split-diff UI, and interactive Three.js A4 view.",
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#010625] text-white overflow-x-hidden">
      {/* Clean Midnight Navigation */}
      <header className="sticky top-0 z-40 h-16 bg-[#010625]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <BrandLogo size={32} />
            <span className="font-display font-bold text-base tracking-tight text-white">
              Candidate Copilot
            </span>
          </Link>

          <nav
            aria-label="Landing navigation"
            className="hidden md:flex items-center gap-7 text-sm text-slate-300"
          >
            <a href="#how-it-works" className="hover:text-white transition-colors whitespace-nowrap">
              How it works
            </a>
            <a href="#output" className="hover:text-white transition-colors whitespace-nowrap">
              EN &amp; Arabic PDF
            </a>
            <a href="#architecture" className="hover:text-white transition-colors whitespace-nowrap">
              Architecture
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/preview"
              className="hidden sm:inline-flex items-center justify-center h-9 px-3.5 rounded-lg border border-white/20 text-xs font-semibold text-slate-100 hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              Preview UI
            </Link>
            <Link
              href="/workspace"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-white text-[#010625] text-xs font-bold hover:bg-[#C6D9E1] transition-colors whitespace-nowrap"
            >
              Start Free
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </Link>
          </div>
        </div>
      </header>

      {/* SECTION 1: Editorial Hero + Focused 3D ATS Scan */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pt-10 pb-14 lg:pt-14 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left: Clear Value Prop */}
          <div className="lg:col-span-5 space-y-5">
            <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#9BBCD8]">
              ATS-Safe Resume Tailoring
            </p>

            <h1 className="font-display font-extrabold text-4xl sm:text-5xl xl:text-[60px] leading-[1.04] tracking-[-0.03em] text-white">
              Tailor your CV.{" "}
              <span className="text-[#C6D9E1]">Keep every fact true.</span>
            </h1>

            <p className="text-base text-slate-300 leading-relaxed max-w-lg">
              Upload your PDF or DOCX once. Candidate Copilot parses your history, asks before
              claiming missing skills, audits every rewrite in Python, and exports clean
              single-column English or Arabic RTL A4 PDFs.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/workspace"
                className="inline-flex items-center justify-center gap-2 min-h-12 px-6 py-2.5 rounded-xl bg-white text-[#010625] font-display font-bold text-sm hover:bg-[#C6D9E1] transition-colors whitespace-nowrap shrink-0"
              >
                Upload Your CV
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
              <Link
                href="/preview"
                className="inline-flex items-center justify-center gap-2 min-h-12 px-5 py-2.5 rounded-xl border border-white/25 text-white font-semibold text-sm hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                Explore Live Preview
              </Link>
            </div>

            <p className="text-xs font-mono text-slate-400 pt-1">
              PDF &amp; DOCX up to 5 MB · English LTR &amp; Arabic RTL · One-click delete
            </p>
          </div>

          {/* Right: Dedicated Interactive 3D ATS Scan */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-white/12 bg-[#081031] overflow-hidden shadow-2xl shadow-black/40">
              <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-[#050B24]">
                <span className="text-xs font-semibold text-white whitespace-nowrap">
                  3D ATS Scan
                </span>
                <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
                  Single-Column A4 Reading Order
                </span>
              </div>

              <div className="h-[360px] sm:h-[420px] w-full">
                <ThreeResumePrism />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: Crisp White Architectural Bento (Ref #41 aesthetic + Real CV Output) */}
      <section id="how-it-works" className="bg-white text-[#0F172A] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left: 3-Step Editorial Process + Ref #41 Bento Cards */}
          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-3">
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#466D9B] font-semibold">
                How It Works
              </p>
              <h2 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-[42px] leading-[1.08] tracking-[-0.025em] text-[#0F172A]">
                Three checkpoints between your raw CV and an ATS-ready PDF.
              </h2>
            </div>

            <ol className="divide-y divide-slate-200 border-y border-slate-200">
              {WORKFLOW_STEPS.map((step) => (
                <li key={step.num} className="py-4 flex items-start gap-4">
                  <span className="font-mono text-sm font-bold text-[#1E3A5F] pt-0.5 shrink-0">
                    {step.num}
                  </span>
                  <div className="space-y-1">
                    <h3 className="font-display font-bold text-base text-[#0F172A]">
                      {step.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>

            {/* Ref #41 Bento Metric & Real Output Cards */}
            <div id="output" className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-[22px] bg-[#C6D9E1] p-6 space-y-1.5">
                  <p className="font-display font-extrabold text-3xl text-[#0F172A]">0</p>
                  <p className="text-sm text-[#0F172A]/85 leading-snug">
                    Unverified numbers, dates, or scope claims allowed past the 2-layer code
                    auditor. Violations auto-revert verbatim.
                  </p>
                </div>
                <div className="rounded-[22px] bg-[#F4F5F7] p-6 space-y-1.5 border border-slate-200">
                  <p className="font-display font-extrabold text-3xl text-[#0F172A]">2 Gates</p>
                  <p className="text-sm text-slate-700 leading-snug">
                    Durable LangGraph Postgres pauses — close your browser anytime and resume right
                    where you stopped.
                  </p>
                </div>
              </div>

              {/* Wide Bento Card featuring REAL WeasyPrint EN & Arabic RTL Output */}
              <div className="rounded-[22px] bg-[#F4F5F7] p-5 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center gap-5">
                <div className="space-y-1.5 flex-1">
                  <p className="font-display font-bold text-lg text-[#0F172A]">
                    Single-Column EN &amp; Arabic RTL Output
                  </p>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Zero skill bars, icons, or layout tables. Translated Arabic section headings
                    with Noto Arabic shaping and{" "}
                    <code className="font-mono text-xs bg-white px-1 py-0.5 rounded border border-slate-200">
                      &lt;bdi dir=&quot;ltr&quot;&gt;
                    </code>{" "}
                    isolation for URLs, phones, and stack terms.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2.5 w-full sm:w-64 shrink-0">
                  <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-white border border-slate-300 shadow-sm">
                    <Image
                      src="/images/cv-en-preview.png"
                      alt="English Classic Harvard A4 resume preview"
                      fill
                      loading="eager"
                      sizes="140px"
                      className="object-cover object-top"
                    />
                  </div>
                  <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-white border border-slate-300 shadow-sm">
                    <Image
                      src="/images/cv-ar-preview.png"
                      alt="Arabic Modern Minimal RTL A4 resume preview"
                      fill
                      loading="eager"
                      sizes="140px"
                      className="object-cover object-top"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Editorial Resume Desk Photo + Subtle Rotating Seal */}
          <div className="lg:col-span-5 relative lg:sticky lg:top-24">
            <div className="relative rounded-[24px] overflow-hidden border border-slate-200 shadow-xl shadow-slate-900/10 aspect-[4/5] w-full max-h-[600px]">
              <Image
                src="/images/resume-editorial-bento.jpg"
                alt="Printed single-column ATS resume on a sunlit desk beside a laptop and rollerball pen"
                fill
                sizes="(max-width: 1024px) 100vw, 480px"
                className="object-cover"
                priority
              />
            </div>

            <div
              className="hidden sm:flex absolute -bottom-5 -start-5 lg:-top-6 lg:bottom-auto lg:-start-8 w-32 h-32 rounded-full bg-white border border-slate-900 shadow-lg items-center justify-center"
              aria-hidden="true"
            >
              <svg viewBox="0 0 120 120" className="w-full h-full animate-spin-slow">
                <defs>
                  <path
                    id="stampCircle"
                    d="M 60, 60 m -44, 0 a 44,44 0 1,1 88,0 a 44,44 0 1,1 -88,0"
                  />
                </defs>
                <text
                  fill="#0F172A"
                  fontSize="7.8"
                  fontWeight="700"
                  letterSpacing="1.65"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  <textPath href="#stampCircle">
                    ZERO FABRICATION · ATS SAFE · VERIFIED ·
                  </textPath>
                </text>
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6 text-[#1E3A5F]" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: Clean Editorial Architecture Specification + Compact Footer */}
      <section id="architecture" className="bg-[#010625] text-white pt-14 pb-12 lg:pt-20 lg:pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#9BBCD8]">
                Under the hood
              </p>
              <h2 className="font-display font-extrabold text-3xl sm:text-4xl tracking-[-0.025em] leading-[1.1]">
                Built with LangGraph, Langfuse, and deterministic verification.
              </h2>
            </div>
            <p className="text-sm text-slate-400 max-w-sm">
              Every layer below runs live in the FastAPI + Next.js monorepo.
            </p>
          </div>

          <dl className="grid grid-cols-1 md:grid-cols-2 border-t border-white/12">
            {ARCHITECTURE_SPECS.map((spec, idx) => (
              <div
                key={spec.name}
                className={cn(
                  "py-6 border-b border-white/10 space-y-2",
                  idx % 2 === 0 ? "md:pe-8 md:border-e md:border-e-white/10" : "md:ps-8"
                )}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="font-display font-bold text-lg text-white flex items-baseline gap-2.5">
                    <span className="font-mono text-xs text-[#9BBCD8] font-normal">
                      {spec.index}
                    </span>
                    {spec.name}
                  </dt>
                  <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                    {spec.role}
                  </span>
                </div>
                <dd className="text-sm text-slate-300 leading-relaxed ps-7">{spec.detail}</dd>
              </div>
            ))}
          </dl>

          <footer className="pt-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <BrandLogo size={28} />
                <span className="font-display font-bold text-base text-white">
                  Candidate Copilot
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                Private Supabase bucket, sessionStorage-only BYOK keys, and One-Click Delete All My
                Data.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/workspace"
                className="inline-flex items-center justify-center gap-2 min-h-11 px-6 py-2.5 rounded-xl bg-white text-[#010625] font-display font-bold text-sm hover:bg-[#C6D9E1] transition-colors whitespace-nowrap"
              >
                Upload Your CV
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
              <Link
                href="/preview"
                className="inline-flex items-center justify-center min-h-11 px-5 py-2.5 rounded-xl border border-white/25 text-white text-sm font-semibold hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                Interactive Preview
              </Link>
            </div>
          </footer>
        </div>
      </section>
    </div>
  );
}
