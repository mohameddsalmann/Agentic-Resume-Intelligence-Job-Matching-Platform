"use client";

import { ensureAuthSession } from "@/lib/supabase/client";
import {
  sessionStateSchema,
  sessionSummaryItemSchema,
  type BulletDecision,
  type CandidateProfile,
  type LayoutSettings,
  type SessionState,
  type SessionSummaryItem,
  type TemplateId,
} from "@/lib/schemas";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const BYOK_STORAGE_KEY = "cc_byok_config_v1";

export interface BYOKConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

/** BYOK keys live strictly in sessionStorage — cleared when the tab closes, never sent to DB. */
export function loadByokConfig(): BYOKConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BYOKConfig>;
    if (!parsed.apiKey) return null;
    return {
      apiKey: parsed.apiKey,
      baseUrl: parsed.baseUrl || "https://openrouter.ai/api/v1",
      model: parsed.model || "",
    };
  } catch {
    return null;
  }
}

export function saveByokConfig(cfg: BYOKConfig | null): void {
  if (typeof window === "undefined") return;
  if (!cfg || !cfg.apiKey.trim()) {
    window.sessionStorage.removeItem(BYOK_STORAGE_KEY);
    return;
  }
  window.sessionStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(cfg));
}

export async function buildAuthHeaders(): Promise<Record<string, string>> {
  const { token } = await ensureAuthSession();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  const byok = loadByokConfig();
  if (byok?.apiKey) {
    headers["X-BYOK-API-Key"] = byok.apiKey;
    if (byok.baseUrl) headers["X-BYOK-Base-URL"] = byok.baseUrl;
    if (byok.model) headers["X-BYOK-Model"] = byok.model;
  }
  return headers;
}

async function parseError(res: Response): Promise<Error> {
  try {
    const body = (await res.json()) as { detail?: string; error?: string };
    return new Error(body.detail || body.error || `Request failed (${res.status})`);
  } catch {
    return new Error(`Request failed (${res.status})`);
  }
}

export async function listSessions(): Promise<SessionSummaryItem[]> {
  const headers = await buildAuthHeaders();
  const res = await fetch(`${API_BASE}/api/v1/sessions`, { headers });
  if (!res.ok) throw await parseError(res);
  const data = (await res.json()) as { sessions?: unknown[] };
  return (data.sessions ?? []).map((s) => sessionSummaryItemSchema.parse(s));
}

export interface SavedMasterProfileSummary {
  exists: boolean;
  source_filename?: string;
  full_name?: string;
  completeness_score?: number;
  updated_at?: string;
}

export async function fetchSavedMasterProfile(): Promise<SavedMasterProfileSummary> {
  const headers = await buildAuthHeaders();
  const res = await fetch(`${API_BASE}/api/v1/sessions/master-profile`, { headers });
  if (!res.ok) return { exists: false };
  return (await res.json()) as SavedMasterProfileSummary;
}

export async function createSession(params: {
  file: File | null;
  useSavedMaster?: boolean;
  targetRole: string;
  companyName: string;
  jdSourceUrl: string;
  jdRawText: string;
  deepVision: boolean;
}): Promise<{ session_id: string; status: string; quota_remaining: number | null; reused_master?: boolean }> {
  const headers = await buildAuthHeaders();
  const form = new FormData();
  if (params.file) {
    form.append("file", params.file);
  }
  if (params.useSavedMaster) {
    form.append("use_saved_master", "true");
  }
  form.append("target_role", params.targetRole);
  form.append("company_name", params.companyName);
  form.append("jd_source_url", params.jdSourceUrl);
  form.append("jd_raw_text", params.jdRawText);
  form.append("deep_vision", String(params.deepVision));

  const res = await fetch(`${API_BASE}/api/v1/sessions`, {
    method: "POST",
    headers,
    body: form,
  });
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as {
    session_id: string;
    status: string;
    quota_remaining: number | null;
    reused_master?: boolean;
  };
}

export async function fetchSession(sessionId: string): Promise<SessionState> {
  const headers = await buildAuthHeaders();
  const res = await fetch(`${API_BASE}/api/v1/sessions/${sessionId}`, { headers });
  if (!res.ok) throw await parseError(res);
  return sessionStateSchema.parse(await res.json());
}

export async function submitProfileReview(
  sessionId: string,
  payload: {
    profile: CandidateProfile;
    jd_raw_text: string;
    jd_source_url: string;
    target_role: string;
    company_name: string;
  }
): Promise<void> {
  const headers = await buildAuthHeaders();
  const res = await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/resume-profile`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseError(res);
}

export async function submitClarifications(
  sessionId: string,
  answers: Array<{
    question_id: string;
    answer: string;
    skipped: boolean;
    skip_reason?: "none" | "no_experience" | "omit" | "unsure";
  }>
): Promise<void> {
  const headers = await buildAuthHeaders();
  const res = await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/resume-clarifications`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ answers }),
  });
  if (!res.ok) throw await parseError(res);
}

export async function persistVersionDecisions(
  versionId: string,
  payload: {
    template_id?: TemplateId;
    layout_settings?: LayoutSettings;
    decisions?: Record<string, { decision: BulletDecision; edited_text?: string | null }>;
  }
): Promise<void> {
  const headers = await buildAuthHeaders();
  const res = await fetch(`${API_BASE}/api/v1/versions/${versionId}/decisions`, {
    method: "PATCH",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseError(res);
}

export async function exportCvFile(
  sessionId: string,
  payload: {
    format: "pdf" | "markdown";
    template_id: TemplateId;
    layout_settings: LayoutSettings;
    decisions: Record<string, { decision: BulletDecision; edited_text?: string | null }>;
    direction?: "ltr" | "rtl";
  }
): Promise<Blob> {
  const headers = await buildAuthHeaders();
  const res = await fetch(`${API_BASE}/api/v1/sessions/${sessionId}/export`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseError(res);
  return await res.blob();
}

export async function deleteAllAccountData(): Promise<void> {
  const headers = await buildAuthHeaders();
  const res = await fetch(`${API_BASE}/api/v1/account/data`, {
    method: "DELETE",
    headers,
  });
  if (!res.ok) throw await parseError(res);
}

export function getApiBase(): string {
  return API_BASE;
}
