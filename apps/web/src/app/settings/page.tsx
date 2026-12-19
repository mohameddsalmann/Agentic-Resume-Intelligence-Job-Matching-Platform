"use client";

import { useState } from "react";
import { Check, KeyRound, Loader2, Shield, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { deleteAllAccountData, loadByokConfig, saveByokConfig } from "@/lib/api";
import { clearLocalSupabaseSession, getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function SettingsPage() {
  const existing = loadByokConfig();
  const [apiKey, setApiKey] = useState(existing?.apiKey ?? "");
  const [baseUrl, setBaseUrl] = useState(existing?.baseUrl ?? "https://openrouter.ai/api/v1");
  const [model, setModel] = useState(existing?.model ?? "");
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);

  const [deleting, setDeleting] = useState(false);
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);

  const handleSaveByok = (e: React.FormEvent) => {
    e.preventDefault();
    saveByokConfig(apiKey.trim() ? { apiKey: apiKey.trim(), baseUrl: baseUrl.trim(), model: model.trim() } : null);
    setSavedMsg(
      apiKey.trim()
        ? "Saved in sessionStorage only — automatically cleared when this tab closes."
        : "Cleared BYOK key."
    );
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getSupabaseBrowserClient();
    if (!client) {
      setAuthMsg("Supabase is not configured in this environment.");
      return;
    }
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setAuthMsg(error ? error.message : "Magic link sent! Check your inbox to keep your sessions.");
  };

  const handleGoogleLink = async () => {
    const client = getSupabaseBrowserClient();
    if (!client) {
      setAuthMsg("Supabase is not configured in this environment.");
      return;
    }
    const { error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setAuthMsg(error.message);
  };

  const handleDeleteAll = async () => {
    const ok = window.confirm(
      "Permanently delete your Master Profile, tailored CV versions, LangGraph checkpoints, and uploaded files?"
    );
    if (!ok) return;
    setDeleting(true);
    setDeleteMsg(null);
    try {
      await deleteAllAccountData();
      saveByokConfig(null);
      clearLocalSupabaseSession();
      setDeleteMsg("All account data, checkpoints, and stored files were permanently deleted.");
    } catch (err) {
      setDeleteMsg(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setDeleting(false);
    }
  };

  const supabaseReady = isSupabaseConfigured();
  const googleAuthEnabled = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_AUTH === "true";
  const previewFlag = !supabaseReady;

  return (
    <AppShell activeStage={null} sessionLabel="Settings & Privacy" isPreview={previewFlag}>
      <div className="max-w-3xl mx-auto px-4 lg:px-8 py-8 space-y-6">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#1E3A5F] mb-1">
            Account, BYOK &amp; Privacy
          </p>
          <h1 className="text-3xl font-display font-extrabold tracking-tight text-ink">Settings</h1>
        </div>

        {/* BYOK */}
        <form
          onSubmit={handleSaveByok}
          className="bg-surface border border-hairline rounded-lg p-5 space-y-4"
        >
          <div className="flex items-start gap-2.5">
            <KeyRound className="w-4 h-4 text-accent mt-1 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-ink">Bring Your Own Key (BYOK)</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Optional override if free daily quotas run out. Stored only in this browser tab (cleared on close) — never sent to our database or checkpoints.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="byok-key" className="block text-xs text-ink-secondary mb-1">
                API Key
              </label>
              <input
                id="byok-key"
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-or-v1-... or gsk_..."
                className="w-full h-9 px-3 text-sm bg-surface border border-hairline rounded-md font-mono focus:border-accent focus:outline-none"
              />
            </div>
            <div className="space-y-3">
              <div>
                <label htmlFor="byok-url" className="block text-xs text-ink-secondary mb-1">
                  Base URL (HTTPS)
                </label>
                <input
                  id="byok-url"
                  type="url"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-surface border border-hairline rounded-md font-mono focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="byok-model" className="block text-xs text-ink-secondary mb-1">
                  Model Override (optional)
                </label>
                <input
                  id="byok-model"
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g. z-ai/glm-5.3:free"
                  className="w-full h-9 px-3 text-xs bg-surface border border-hairline rounded-md font-mono focus:border-accent focus:outline-none"
                />
              </div>
            </div>
          </div>

          {savedMsg && (
            <p className="text-xs text-diff-add-text flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> {savedMsg}
            </p>
          )}

          <button
            type="submit"
            className="h-9 px-4 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium"
          >
            Save Session Key
          </button>
        </form>

        {/* Auth upgrade */}
        <section className="bg-surface border border-hairline rounded-lg p-5 space-y-4">
          <div className="flex items-start gap-2.5">
            <Shield className="w-4 h-4 text-accent mt-1 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-ink">Upgrade Guest Account</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Guest sessions expire after 7 days (2 runs/day).{" "}
                {googleAuthEnabled
                  ? "Link Google or Email Magic Link to keep your Master Profile and unlock 5 runs/day."
                  : "Verify your email with a one-click Magic Link to keep your Master Profile and unlock 5 runs/day."}
              </p>
            </div>
          </div>

          {googleAuthEnabled && (
            <button
              type="button"
              disabled={!isSupabaseConfigured()}
              onClick={handleGoogleLink}
              className="w-full h-9 rounded-md border border-hairline bg-surface hover:bg-subtle text-xs font-medium text-ink disabled:opacity-50"
            >
              Continue with Google
            </button>
          )}

          <form onSubmit={handleMagicLink} className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="flex-1 h-9 px-3 text-sm bg-surface border border-hairline rounded-md focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={!isSupabaseConfigured()}
              className="min-h-9 py-1.5 px-4 rounded-md bg-subtle border border-hairline hover:bg-hover text-xs font-medium text-ink disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Send Magic Link
            </button>
          </form>

          {authMsg && <p className="text-xs text-ink-secondary">{authMsg}</p>}
        </section>

        {/* One-Click Delete My Data */}
        <section className="bg-surface border border-rose-200 rounded-lg p-5 space-y-3">
          <h2 className="text-sm font-semibold text-diff-del-text">Delete All My Data</h2>
          <p className="text-xs text-ink-secondary">
            Permanently removes your uploaded CV files from private storage, your Master Profile,
            saved CV versions, usage records, LangGraph checkpoints, your Supabase Auth identity,
            and any session BYOK key.
          </p>
          <button
            type="button"
            disabled={deleting || !isSupabaseConfigured()}
            onClick={handleDeleteAll}
            className="h-9 px-4 rounded-md bg-diff-del-bg border border-rose-300 text-diff-del-text text-xs font-medium inline-flex items-center gap-2 hover:bg-rose-100 disabled:opacity-50"
          >
            {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            Delete My Data Permanently
          </button>
          {deleteMsg && <p className="text-xs text-ink-secondary">{deleteMsg}</p>}
        </section>
      </div>
    </AppShell>
  );
}
