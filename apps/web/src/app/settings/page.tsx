"use client";

import { useEffect, useState } from "react";
import { Check, KeyRound, Loader2, LogOut, Mail, Shield, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { deleteAllAccountData, loadByokConfig, saveByokConfig } from "@/lib/api";
import {
  clearLocalSupabaseSession,
  ensureAuthSession,
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";

type OtpVerifyMode = "email" | "email_change";

export default function SettingsPage() {
  const existing = loadByokConfig();
  const [apiKey, setApiKey] = useState(existing?.apiKey ?? "");
  const [baseUrl, setBaseUrl] = useState(existing?.baseUrl ?? "https://openrouter.ai/api/v1");
  const [model, setModel] = useState(existing?.model ?? "");
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [isAnonymous, setIsAnonymous] = useState<boolean>(true);
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otpMode, setOtpMode] = useState<OtpVerifyMode>("email");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [deleting, setDeleting] = useState(false);
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);

  const supabaseReady = isSupabaseConfigured();
  const googleAuthEnabled = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_AUTH === "true";
  const microsoftAuthEnabled = process.env.NEXT_PUBLIC_ENABLE_MICROSOFT_AUTH === "true";
  const otpCodeEnabled = process.env.NEXT_PUBLIC_ENABLE_EMAIL_OTP_CODE === "true";
  const previewFlag = !supabaseReady;

  useEffect(() => {
    if (!supabaseReady) return;
    let active = true;
    (async () => {
      try {
        const res = await ensureAuthSession();
        if (!active) return;
        setIsAnonymous(res.isAnonymous);
        setAccountEmail(res.email || null);
      } catch {
        // Ignore silent auth check error on settings page
      }
    })();
    return () => {
      active = false;
    };
  }, [supabaseReady]);

  const handleSaveByok = (e: React.FormEvent) => {
    e.preventDefault();
    saveByokConfig(
      apiKey.trim()
        ? { apiKey: apiKey.trim(), baseUrl: baseUrl.trim(), model: model.trim() }
        : null
    );
    setSavedMsg(
      apiKey.trim()
        ? "Saved in sessionStorage only — automatically cleared when this tab closes."
        : "Cleared BYOK key."
    );
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getSupabaseBrowserClient();
    if (!client) {
      setAuthError("Supabase is not configured in this environment.");
      return;
    }
    const targetEmail = email.trim().toLowerCase();
    if (!targetEmail) return;

    setSendingOtp(true);
    setAuthError(null);
    setAuthMsg(null);

    try {
      const { data: userData } = await client.auth.getUser();
      const currentlyAnon = Boolean(userData.user?.is_anonymous);
      const redirectTo = `${window.location.origin}/auth/callback`;

      if (currentlyAnon) {
        // Prefer linking email onto the existing anonymous user_id so saved Master Profile & sessions stay intact
        const { error: linkErr } = await client.auth.updateUser(
          { email: targetEmail },
          { emailRedirectTo: redirectTo }
        );
        if (!linkErr) {
          setOtpSentTo(targetEmail);
          setOtpMode("email_change");
          setOtpCode("");
          setAuthMsg(
            `Confirmation link sent to ${targetEmail}. Open your inbox and click "Confirm new email address" to unlock 5 runs/day.`
          );
          return;
        }
        // If email already belongs to an existing account, fall back cleanly to standard Email OTP sign-in
        const msgLower = linkErr.message.toLowerCase();
        if (!msgLower.includes("already") && !msgLower.includes("registered") && !msgLower.includes("exists")) {
          setAuthError(linkErr.message);
          return;
        }
      }

      const { error } = await client.auth.signInWithOtp({
        email: targetEmail,
        options: { emailRedirectTo: redirectTo },
      });
      if (error) {
        setAuthError(error.message);
        return;
      }
      setOtpSentTo(targetEmail);
      setOtpMode("email");
      setOtpCode("");
      setAuthMsg(
        `Sign-in link sent to ${targetEmail}. Open your inbox and click the link to sign in and unlock 5 runs/day.`
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Could not send verification code.");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getSupabaseBrowserClient();
    if (!client || !otpSentTo) return;
    const cleaned = otpCode.replace(/\D/g, "").trim();
    if (cleaned.length < 6) {
      setAuthError("Enter the 6-digit code from your email.");
      return;
    }

    setVerifyingOtp(true);
    setAuthError(null);
    setAuthMsg(null);
    try {
      const { data, error } = await client.auth.verifyOtp({
        email: otpSentTo,
        token: cleaned,
        type: otpMode,
      });
      if (error) {
        setAuthError(error.message);
        return;
      }
      const verifiedEmail = data.user?.email || otpSentTo;
      setAccountEmail(verifiedEmail);
      setIsAnonymous(false);
      setOtpSentTo(null);
      setOtpCode("");
      setEmail("");
      setAuthMsg(`Verified! Signed in as ${verifiedEmail} — 5 runs/day unlocked.`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "OTP verification failed.");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleOAuthProvider = async (provider: "google" | "azure") => {
    const client = getSupabaseBrowserClient();
    if (!client) {
      setAuthError("Supabase is not configured in this environment.");
      return;
    }
    setAuthError(null);
    const { error } = await client.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        ...(provider === "azure" ? { scopes: "email" } : {}),
      },
    });
    if (error) setAuthError(error.message);
  };

  const handleSignOut = async () => {
    const client = getSupabaseBrowserClient();
    if (client) {
      await client.auth.signOut({ scope: "local" }).catch(() => {});
    }
    clearLocalSupabaseSession();
    setAccountEmail(null);
    setIsAnonymous(true);
    setOtpSentTo(null);
    setAuthMsg("Signed out of this browser.");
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
      setAccountEmail(null);
      setIsAnonymous(true);
      setDeleteMsg("All account data, checkpoints, and stored files were permanently deleted.");
    } catch (err) {
      setDeleteMsg(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setDeleting(false);
    }
  };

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
            className="min-h-9 py-1.5 px-4 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium whitespace-nowrap"
          >
            Save Session Key
          </button>
        </form>

        {/* Account Upgrade: Email 6-Digit OTP + Magic Link (+ optional Google / Microsoft OAuth) */}
        <section className="bg-surface border border-hairline rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Shield className="w-4 h-4 text-accent mt-1 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  {accountEmail && !isAnonymous ? "Verified Account" : "Sign In or Upgrade Guest Account"}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {accountEmail && !isAnonymous
                    ? "Your Master Profile and tailored CV versions persist across devices with 5 free runs/day."
                    : "Works with Gmail, Outlook, Hotmail, or any email via a one-click sign-in link — keeps your Master Profile and unlocks 5 runs/day."}
                </p>
              </div>
            </div>

            {accountEmail && !isAnonymous && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-semibold bg-diff-add-bg text-diff-add-text border border-emerald-200 whitespace-nowrap shrink-0">
                <Check className="w-3.5 h-3.5" />
                5 runs/day
              </span>
            )}
          </div>

          {accountEmail && !isAnonymous ? (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-subtle/60 border border-hairline">
              <div className="flex items-center gap-2 text-sm font-medium text-ink min-w-0">
                <Mail className="w-4 h-4 text-accent shrink-0" />
                <span className="truncate">{accountEmail}</span>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-8 py-1 px-3 rounded-md bg-surface border border-strong-border hover:bg-subtle text-xs font-semibold text-ink-secondary inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          ) : (
            <>
              {(googleAuthEnabled || microsoftAuthEnabled) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {googleAuthEnabled && (
                    <button
                      type="button"
                      disabled={!supabaseReady}
                      onClick={() => handleOAuthProvider("google")}
                      className="min-h-9 py-1.5 px-3 rounded-md border border-strong-border bg-surface hover:bg-subtle text-xs font-semibold text-ink disabled:opacity-50 whitespace-nowrap"
                    >
                      Continue with Google
                    </button>
                  )}
                  {microsoftAuthEnabled && (
                    <button
                      type="button"
                      disabled={!supabaseReady}
                      onClick={() => handleOAuthProvider("azure")}
                      className="min-h-9 py-1.5 px-3 rounded-md border border-strong-border bg-surface hover:bg-subtle text-xs font-semibold text-ink disabled:opacity-50 whitespace-nowrap"
                    >
                      Continue with Outlook / Microsoft
                    </button>
                  )}
                </div>
              )}

              <form onSubmit={handleSendOtp} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com or you@outlook.com"
                  className="flex-1 h-9 px-3 text-sm bg-surface border border-strong-border rounded-md focus:border-accent focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!supabaseReady || sendingOtp}
                  className="min-h-9 py-1.5 px-4 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {sendingOtp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {otpSentTo ? "Resend Link" : "Send Sign-In Link"}
                </button>
              </form>

              {otpCodeEnabled && otpSentTo && (
                <form
                  onSubmit={handleVerifyOtp}
                  className="p-3.5 rounded-lg bg-subtle/60 border border-strong-border space-y-2.5"
                >
                  <label htmlFor="otp-code" className="block text-xs font-semibold text-ink">
                    Have an OTP code in the email sent to <span className="font-mono">{otpSentTo}</span>? Enter it here (optional if you clicked the link):
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="otp-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={8}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                      placeholder="123456"
                      className="flex-1 h-9 px-3 text-sm font-mono tracking-[0.25em] bg-surface border border-strong-border rounded-md focus:border-accent focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={verifyingOtp || otpCode.length < 6}
                      className="min-h-9 py-1.5 px-4 rounded-md bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {verifyingOtp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Verify Code
                    </button>
                  </div>
                </form>
              )}
            </>
          )}

          {authMsg && (
            <p className="text-xs text-diff-add-text flex items-start gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{authMsg}</span>
            </p>
          )}
          {authError && (
            <p role="alert" className="text-xs text-diff-del-text font-medium">
              {authError}
            </p>
          )}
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
            disabled={deleting || !supabaseReady}
            onClick={handleDeleteAll}
            className="min-h-9 py-1.5 px-4 rounded-md bg-diff-del-bg border border-rose-300 text-diff-del-text text-xs font-medium inline-flex items-center gap-2 hover:bg-rose-100 disabled:opacity-50 whitespace-nowrap"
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
