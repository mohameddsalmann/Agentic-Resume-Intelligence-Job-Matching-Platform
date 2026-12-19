"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SSEProgressRail } from "@/components/layout/SSEProgressRail";
import { ParseDiagnostics } from "@/components/stages/ParseDiagnostics";
import { ProfileVerifier } from "@/components/stages/ProfileVerifier";
import { GapAnalysis } from "@/components/stages/GapAnalysis";
import { ClarifierQA } from "@/components/stages/ClarifierQA";
import { SplitDiffWorkbench } from "@/components/stages/SplitDiffWorkbench";
import { TemplateStudio } from "@/components/stages/TemplateStudio";
import { ApplicationsHub } from "@/components/stages/ApplicationsHub";
import {
  exportCvFile,
  fetchSession,
  listSessions,
  persistVersionDecisions,
  submitClarifications,
  submitProfileReview,
} from "@/lib/api";
import { subscribeSessionEvents } from "@/lib/sse";
import { useWorkbenchStore, type WorkbenchStage } from "@/stores/workbenchStore";

export default function SessionPage() {
  const params = useParams<{ id: string }>();
  return <SessionPageInner key={params.id} sessionId={params.id} />;
}

function SessionPageInner({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    stage,
    setStage,
    decisions,
    hydrateDecisions,
    templateId,
    setTemplateId,
    layout,
    setLayout,
  } = useWorkbenchStore();

  const [completedNodes, setCompletedNodes] = useState<string[]>([]);
  const [activeNode, setActiveNode] = useState<string | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const lastSyncedPhaseRef = useRef<string | null>(null);

  const { data: session, isLoading, error } = useQuery({
    queryKey: ["session", sessionId],
    queryFn: () => fetchSession(sessionId),
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === "ingesting" || s === "matching" || s === "rewriting" ? 3000 : false;
    },
  });

  const { data: pipeline = [] } = useQuery({
    queryKey: ["sessions"],
    queryFn: listSessions,
  });

  // Compute strictly unlocked stages from real durable session state (prevents blank/corrupted views)
  const availableStages = useMemo<WorkbenchStage[]>(() => {
    const unlocked: WorkbenchStage[] = [1];
    if (!session) return unlocked;
    if (session.source_markdown || session.parse_diagnostics) unlocked.push(2);
    if (session.profile) unlocked.push(3);
    if (session.coverage_before) unlocked.push(4);
    if (
      session.pending_interrupt === "clarify_gaps" ||
      session.status === "awaiting_clarification" ||
      session.status === "rewriting" ||
      session.status === "completed" ||
      session.clarifying_questions.length > 0
    ) {
      unlocked.push(5);
    }
    if (session.tailored_cv) {
      unlocked.push(6, 7);
    }
    if (session.profile || pipeline.length > 0) unlocked.push(8);
    return unlocked;
  }, [session, pipeline.length]);

  const defaultStageForSession = useMemo<WorkbenchStage>(() => {
    if (!session) return 2;
    if (session.status === "completed" && session.tailored_cv) return 6;
    if (session.pending_interrupt === "clarify_gaps" || session.status === "awaiting_clarification") {
      return 5;
    }
    if (session.pending_interrupt === "review_profile" || session.status === "awaiting_profile_review") {
      return 3;
    }
    if (session.tailored_cv) return 6;
    if (session.coverage_before) return 4;
    if (session.profile) return 3;
    return 2;
  }, [session]);

  // Sync stage, decisions, template & layout directly from durable LangGraph/Postgres state
  useEffect(() => {
    if (!session) return;
    setTemplateId(session.template_id);
    setLayout(session.layout_settings);

    if (session.tailored_cv) {
      const decMap: Record<string, { decision: "pending" | "accepted" | "rejected" | "edited"; edited_text?: string | null }> = {};
      for (const b of session.tailored_cv.bullet_rewrites) {
        decMap[b.id] = { decision: b.decision, edited_text: b.edited_text };
      }
      hydrateDecisions(decMap);
    }

    const phaseKey = `${session.session_id}:${session.status}:${session.pending_interrupt ?? ""}`;
    if (lastSyncedPhaseRef.current === phaseKey) return;
    lastSyncedPhaseRef.current = phaseKey;

    if (session.pending_interrupt === "review_profile" || session.status === "awaiting_profile_review") {
      setStage(3);
    } else if (
      session.pending_interrupt === "clarify_gaps" ||
      session.status === "awaiting_clarification"
    ) {
      setStage(5);
    } else if (session.status === "completed") {
      setStage(6);
    }
  }, [session, hydrateDecisions, setLayout, setStage, setTemplateId]);

  // Real SSE subscription whenever LangGraph is actively processing
  const isProcessing =
    session?.status === "ingesting" ||
    session?.status === "matching" ||
    session?.status === "rewriting";

  useEffect(() => {
    if (!isProcessing || !sessionId) return;
    const unsubscribe = subscribeSessionEvents(
      sessionId,
      (evt) => {
        if (evt.event === "node" && typeof evt.data.node === "string") {
          const node = evt.data.node;
          setCompletedNodes((prev) => (prev.includes(node) ? prev : [...prev, node]));
          setActiveNode(node);
        } else if (evt.event === "interrupt" || evt.event === "completed") {
          setActiveNode(null);
          queryClient.invalidateQueries({ queryKey: ["session", sessionId] });
          queryClient.invalidateQueries({ queryKey: ["sessions"] });
        } else if (evt.event === "error") {
          setStreamError(String(evt.data.message || "Workflow error occurred."));
          queryClient.invalidateQueries({ queryKey: ["session", sessionId] });
        }
      },
      (err) => setStreamError(err.message)
    );
    return unsubscribe;
  }, [isProcessing, sessionId, queryClient]);

  // Guard against stale stage pointing to an unavailable step (never render a blank screen)
  const effectiveStage: WorkbenchStage =
    !session || availableStages.includes(stage) ? stage : defaultStageForSession;

  const handleSelectStage = (next: WorkbenchStage) => {
    if (next === 1) {
      router.push("/workspace");
      return;
    }
    if (!availableStages.includes(next)) return;
    setStage(next);
  };

  const handleExport = async (format: "pdf" | "markdown") => {
    const isRtl = Boolean(session?.parse_diagnostics?.arabic_detected);
    const blob = await exportCvFile(sessionId, {
      format,
      template_id: templateId,
      layout_settings: layout,
      decisions,
      direction: isRtl ? "rtl" : "ltr",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      format === "pdf" ? `candidate-copilot-${templateId}.pdf` : `candidate-copilot-cv.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePersistDecision = (
    bulletId: string,
    decision: "pending" | "accepted" | "rejected" | "edited",
    editedText?: string | null
  ) => {
    if (!session?.version_id) return;
    void persistVersionDecisions(session.version_id, {
      decisions: { [bulletId]: { decision, edited_text: editedText } },
    });
  };

  const handlePersistStudio = () => {
    if (!session?.version_id) return;
    const latest = useWorkbenchStore.getState();
    void persistVersionDecisions(session.version_id, {
      template_id: latest.templateId,
      layout_settings: latest.layout,
    });
  };

  return (
    <AppShell
      activeStage={isProcessing ? (session?.status === "ingesting" ? 2 : session?.status === "matching" ? 4 : 6) : effectiveStage}
      availableStages={isProcessing ? [1] : availableStages}
      onSelectStage={handleSelectStage}
      sessionLabel={
        session
          ? [session.company_name, session.target_role].filter(Boolean).join(" — ") || "Session"
          : undefined
      }
    >
      {isLoading && (
        <div className="py-16 px-4">
          <SSEProgressRail phase="ingesting" completedNodes={[]} statusText="Loading session state..." />
        </div>
      )}

      {(error || streamError || session?.status === "failed") && (
        <div className="max-w-2xl mx-auto mt-10 px-4">
          <div
            role="alert"
            className="bg-diff-del-bg border border-rose-200 rounded-lg p-5 flex items-start gap-3 text-sm text-diff-del-text"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Session encountered an error</p>
              <p className="text-xs mt-1">
                {streamError || session?.last_error || (error as Error)?.message}
              </p>
            </div>
          </div>
        </div>
      )}

      {!isLoading && isProcessing && (
        <div className="py-16 px-4">
          <SSEProgressRail
            phase={session?.status || "ingesting"}
            completedNodes={completedNodes}
            activeNode={activeNode}
            statusText={`Running workflow step (${session?.status})...`}
          />
        </div>
      )}

      {!isLoading && !isProcessing && session && (
        <>
          {effectiveStage === 2 && (
            <ParseDiagnostics
              sourceMarkdown={session.source_markdown}
              diagnostics={session.parse_diagnostics}
              profile={session.profile}
              onContinue={() => setStage(3)}
            />
          )}

          {effectiveStage === 3 && session.profile && (
            <ProfileVerifier
              key={`${session.session_id}-${session.jd_raw_text.length}`}
              initialProfile={session.profile}
              completenessScore={session.completeness_score}
              initialRole={session.target_role}
              initialCompany={session.company_name}
              initialJdUrl={session.jd_source_url}
              initialJdText={session.jd_raw_text}
              hasPreParsedJd={Boolean(session.jd_analysis)}
              isInterruptActive={
                session.pending_interrupt === "review_profile" ||
                session.status === "awaiting_profile_review"
              }
              onApproveAndMatch={async (payload) => {
                setCompletedNodes([]);
                setActiveNode(null);
                setStreamError(null);
                await submitProfileReview(sessionId, payload);
                await queryClient.refetchQueries({ queryKey: ["session", sessionId] });
              }}
              onNextPreview={() => setStage(4)}
            />
          )}

          {effectiveStage === 4 && (
            <GapAnalysis
              jd={session.jd_analysis}
              coverageBefore={session.coverage_before}
              coverageAfter={session.coverage_after}
              onContinue={() => setStage(5)}
            />
          )}

          {effectiveStage === 5 && (
            <ClarifierQA
              questions={session.clarifying_questions}
              coverageBefore={session.coverage_before}
              isInterruptActive={
                session.pending_interrupt === "clarify_gaps" ||
                session.status === "awaiting_clarification"
              }
              onSubmitAnswers={async (answers) => {
                setCompletedNodes([]);
                setActiveNode(null);
                setStreamError(null);
                await submitClarifications(sessionId, answers);
                await queryClient.refetchQueries({ queryKey: ["session", sessionId] });
              }}
              onNextPreview={() => setStage(6)}
            />
          )}

          {effectiveStage === 6 && session.tailored_cv && (
            <SplitDiffWorkbench
              tailored={session.tailored_cv}
              questions={session.clarifying_questions}
              coverageBefore={session.coverage_before}
              coverageAfter={session.coverage_after}
              companyName={session.company_name}
              targetRole={session.target_role}
              onDecisionPersist={handlePersistDecision}
              onContinueToStudio={() => setStage(7)}
            />
          )}

          {effectiveStage === 7 && session.tailored_cv && (
            <TemplateStudio
              tailored={session.tailored_cv}
              onExport={handleExport}
              onSettingsChange={handlePersistStudio}
            />
          )}

          {effectiveStage === 8 && (
            <ApplicationsHub
              pipeline={pipeline}
              profile={session.profile}
              onOpenSession={(id) => router.push(`/session/${id}`)}
            />
          )}
        </>
      )}
    </AppShell>
  );
}
