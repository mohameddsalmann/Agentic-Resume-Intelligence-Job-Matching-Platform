"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!browserClient) {
    browserClient = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
  }
  return browserClient;
}

let authPromise: Promise<{
  token: string | null;
  userId: string | null;
  isAnonymous: boolean;
  email: string;
}> | null = null;

export async function ensureAuthSession(): Promise<{
  token: string | null;
  userId: string | null;
  isAnonymous: boolean;
  email: string;
}> {
  const client = getSupabaseBrowserClient();
  if (!client) {
    return { token: null, userId: null, isAnonymous: true, email: "" };
  }
  if (authPromise) return authPromise;

  authPromise = (async () => {
    let {
      data: { session },
    } = await client.auth.getSession();

    if (!session) {
      const { data, error } = await client.auth.signInAnonymously();
      if (!error && data.session) {
        session = data.session;
      }
    }

    return {
      token: session?.access_token ?? null,
      userId: session?.user?.id ?? null,
      isAnonymous: Boolean(session?.user?.is_anonymous ?? true),
      email: session?.user?.email ?? "",
    };
  })().finally(() => {
    authPromise = null;
  });

  return authPromise;
}

/** Clear local Supabase auth cookies/storage after server-side user deletion without hitting /auth/v1/logout (403). */
export function clearLocalSupabaseSession(): void {
  browserClient = null;
  if (typeof window === "undefined") return;
  try {
    for (const store of [window.localStorage, window.sessionStorage]) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < store.length; i += 1) {
        const k = store.key(i);
        if (k && k.startsWith("sb-")) keysToRemove.push(k);
      }
      for (const k of keysToRemove) store.removeItem(k);
    }
    for (const raw of document.cookie.split(";")) {
      const name = raw.split("=")[0]?.trim();
      if (name && name.startsWith("sb-")) {
        document.cookie = `${name}=; Max-Age=0; path=/`;
      }
    }
  } catch {
    // Best-effort client cleanup
  }
}
