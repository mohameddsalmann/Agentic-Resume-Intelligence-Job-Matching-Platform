"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { UploadHub } from "@/components/stages/UploadHub";
import { createSession, fetchSavedMasterProfile, listSessions } from "@/lib/api";
import { ensureAuthSession, isSupabaseConfigured } from "@/lib/supabase/client";
import { PREVIEW_PIPELINE } from "@/lib/previewFixture";

const PREVIEW_FLAG = process.env.NEXT_PUBLIC_ENABLE_PREVIEW_MODE === "true";

export default function WorkspacePage() {
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [quotaLabel, setQuotaLabel] = useState<string | undefined>(undefined);
  const supabaseReady = isSupabaseConfigured();

  useEffect(() => {
    let active = true;
    (async () => {
      if (!supabaseReady) {
        if (active) setAuthReady(true);
        return;
      }
      try {
        const res = await ensureAuthSession();
        if (active) {
          setQuotaLabel(res.isAnonymous ? "Guest · 2/day" : res.email || "Signed in · 5/day");
          setAuthReady(true);
        }
      } catch (err) {
        if (active) {
          setAuthError(err instanceof Error ? err.message : "Auth initialization failed.");
          setAuthReady(true);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [supabaseReady]);

  const { data: sessions = [] } = useQuery({
    queryKey: ["sessions"],
    queryFn: listSessions,
    enabled: authReady && supabaseReady,
  });

  const { data: savedMaster } = useQuery({
    queryKey: ["master-profile"],
    queryFn: fetchSavedMasterProfile,
    enabled: authReady && supabaseReady,
  });

  const handleStart = async (params: {
    file: File | null;
    useSavedMaster?: boolean;
    targetRole: string;
    companyName: string;
    jdSourceUrl: string;
    jdRawText: string;
    deepVision: boolean;
  }) => {
    if (!supabaseReady) {
      throw new Error(
        "Supabase & FastAPI are not configured yet. Configure apps/web/.env.local or open the UI Preview."
      );
    }
    const created = await createSession(params);
    router.push(`/session/${created.session_id}`);
  };

  return (
    <AppShell
      activeStage={1}
      availableStages={supabaseReady ? [1] : undefined}
      quotaLabel={quotaLabel}
      isPreview={!supabaseReady && PREVIEW_FLAG}
      onSelectStage={
        !supabaseReady && PREVIEW_FLAG
          ? (stage) => router.push(`/preview?stage=${stage}`)
          : undefined
      }
    >
      <UploadHub
        pipeline={supabaseReady ? sessions : PREVIEW_FLAG ? PREVIEW_PIPELINE : []}
        savedMaster={savedMaster?.exists ? savedMaster : null}
        onStartSession={supabaseReady ? handleStart : undefined}
        onOpenSession={(id) =>
          router.push(supabaseReady ? `/session/${id}` : `/preview?stage=6`)
        }
        previewEnabled={PREVIEW_FLAG || !supabaseReady}
        error={authError}
      />
    </AppShell>
  );
}
