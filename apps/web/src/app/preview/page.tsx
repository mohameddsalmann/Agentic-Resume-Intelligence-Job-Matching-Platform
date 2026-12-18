"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { UploadHub } from "@/components/stages/UploadHub";
import { ParseDiagnostics } from "@/components/stages/ParseDiagnostics";
import { ProfileVerifier } from "@/components/stages/ProfileVerifier";
import { GapAnalysis } from "@/components/stages/GapAnalysis";
import { ClarifierQA } from "@/components/stages/ClarifierQA";
import { SplitDiffWorkbench } from "@/components/stages/SplitDiffWorkbench";
import { TemplateStudio } from "@/components/stages/TemplateStudio";
import { ApplicationsHub } from "@/components/stages/ApplicationsHub";
import { PREVIEW_PIPELINE, PREVIEW_SESSION } from "@/lib/previewFixture";
import { useWorkbenchStore, type WorkbenchStage } from "@/stores/workbenchStore";

function PreviewInner() {
  const searchParams = useSearchParams();
  const { stage, setStage } = useWorkbenchStore();

  useEffect(() => {
    const raw = Number(searchParams.get("stage"));
    if (raw >= 1 && raw <= 8) {
      setStage(raw as WorkbenchStage);
    }
  }, [searchParams, setStage]);

  return (
    <AppShell
      activeStage={stage}
      onSelectStage={setStage}
      sessionLabel="Arrow Electronics — Senior AI Engineer"
      quotaLabel="Preview · 2/day"
      isPreview
    >
      {stage === 1 && (
        <UploadHub
          pipeline={PREVIEW_PIPELINE}
          onOpenSession={() => setStage(6)}
          previewEnabled={false}
        />
      )}
      {stage === 2 && (
        <ParseDiagnostics
          sourceMarkdown={PREVIEW_SESSION.source_markdown}
          diagnostics={PREVIEW_SESSION.parse_diagnostics}
          profile={PREVIEW_SESSION.profile}
          onContinue={() => setStage(3)}
        />
      )}
      {stage === 3 && PREVIEW_SESSION.profile && (
        <ProfileVerifier
          initialProfile={PREVIEW_SESSION.profile}
          completenessScore={PREVIEW_SESSION.completeness_score}
          initialRole={PREVIEW_SESSION.target_role}
          initialCompany={PREVIEW_SESSION.company_name}
          initialJdUrl={PREVIEW_SESSION.jd_source_url}
          isInterruptActive={false}
          onNextPreview={() => setStage(4)}
        />
      )}
      {stage === 4 && (
        <GapAnalysis
          jd={PREVIEW_SESSION.jd_analysis}
          coverageBefore={PREVIEW_SESSION.coverage_before}
          coverageAfter={PREVIEW_SESSION.coverage_after}
          onContinue={() => setStage(5)}
        />
      )}
      {stage === 5 && (
        <ClarifierQA
          questions={PREVIEW_SESSION.clarifying_questions}
          coverageBefore={PREVIEW_SESSION.coverage_before}
          isInterruptActive={false}
          onNextPreview={() => setStage(6)}
        />
      )}
      {stage === 6 && PREVIEW_SESSION.tailored_cv && (
        <SplitDiffWorkbench
          tailored={PREVIEW_SESSION.tailored_cv}
          questions={PREVIEW_SESSION.clarifying_questions}
          coverageBefore={PREVIEW_SESSION.coverage_before}
          coverageAfter={PREVIEW_SESSION.coverage_after}
          companyName={PREVIEW_SESSION.company_name}
          targetRole={PREVIEW_SESSION.target_role}
          onContinueToStudio={() => setStage(7)}
        />
      )}
      {stage === 7 && PREVIEW_SESSION.tailored_cv && (
        <TemplateStudio tailored={PREVIEW_SESSION.tailored_cv} isPreview />
      )}
      {stage === 8 && (
        <ApplicationsHub
          pipeline={PREVIEW_PIPELINE}
          profile={PREVIEW_SESSION.profile}
          onOpenSession={() => setStage(6)}
        />
      )}
    </AppShell>
  );
}

/** Isolated 8-stage UI showcase route (never mixed into live API sessions). */
export default function PreviewPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <PreviewInner />
    </Suspense>
  );
}
