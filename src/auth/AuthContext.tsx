// ============================================================
// TennisAI — Auth Context (JWT-based, no Supabase)
// TODO: Integrate with AWS backend token refresh
// ============================================================

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import type { User, UserRole, LoginRequest, SignUpRequest } from "@/types";
import { authApi } from "@/api/endpoints/auth";
import { setAccessToken } from "@/api/client";
import { QueryClientContext } from "@tanstack/react-query";
import { clearPhotoRequestCache } from "@/components/PlayerAvatar";
import { clearAllDrafts } from "@/lib/drafts/useFormDraft";

/** Why a stored session could not be checked just now. It is still kept. */
export type RestoreProblem = "offline" | "busy" | "server";

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  restoreProblem?: RestoreProblem | null;
  failedRestores?: number;
}

interface AuthContextValue extends AuthState {
  login: (data: LoginRequest) => Promise<void>;
  signUp: (data: SignUpRequest) => Promise<{ needsEmailVerification: boolean }>;
  logout: () => Promise<void>;
  hasRole: (role: UserRole) => boolean;
  /** Re-fetch the current user (e.g. after completing onboarding). */
  refreshUser: () => Promise<void>;
  /** Check a stored session again now, after it could not be checked. */
  retryRestore: () => void;
}

/** Seconds before each automatic retry; the last value repeats. */
const RETRY_DELAYS = [2, 5, 10, 20, 30, 60];

const SIGNED_OUT: AuthState = { user: null, isLoading: false, isAuthenticated: false };

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    isLoading: true,
    isAuthenticated: false,
  });

  // Everything already fetched belongs to whoever was signed in. Several cache
  // keys carry no user id, so the next person on this device would be shown it.
  const queryClient = useContext(QueryClientContext);
  const forgetFetched = useCallback(() => {
    queryClient?.clear();
    clearPhotoRequestCache();
  }, [queryClient]);

  // Bumped by every new check, sign-in and sign-out, so a late answer to an
  // older question is ignored.
  const generation = useRef(0);

  const restore = useCallback(async () => {
    const mine = ++generation.current;
    try {
      const res = await authApi.getMe();
      if (mine !== generation.current) return;
      setState({ user: res.data, isLoading: false, isAuthenticated: true });
    } catch (err) {
      if (mine !== generation.current) return;
      const status = (err as { status?: number })?.status;
      // Only the server saying this session is not valid ends it: 401, or 423
      // for an account still waiting on a guardian. A rate limit, a server
      // error or no network says nothing about the session.
      if (status === 401 || status === 423) {
        localStorage.removeItem("tennisai_token");
        setAccessToken(null);
        forgetFetched();
        setState(SIGNED_OUT);
        return;
      }
      const restoreProblem: RestoreProblem = status === 429 ? "busy" : status ? "server" : "offline";
      setState((s) => ({ ...SIGNED_OUT, restoreProblem, failedRestores: (s.failedRestores ?? 0) + 1 }));
    }
  }, [forgetFetched]);

  // Try to restore session on mount
  useEffect(() => {
    const stored = localStorage.getItem("tennisai_token");
    if (stored) {
      setAccessToken(stored);
      void restore();
    } else {
      setState((s) => ({ ...s, isLoading: false }));
    }
  }, [restore]);

  // Recover without being asked: on a widening timer, when the network comes
  // back, and when the tab is looked at again.
  useEffect(() => {
    if (!state.restoreProblem) return;
    const delay = RETRY_DELAYS[Math.min((state.failedRestores ?? 1) - 1, RETRY_DELAYS.length - 1)];
    const retry = () => void restore();
    const onVisible = () => {
      if (document.visibilityState === "visible") retry();
    };
    const timer = window.setTimeout(retry, delay * 1000);
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [state.restoreProblem, state.failedRestores, restore]);

  const login = useCallback(async (data: LoginRequest) => {
    const res = await authApi.login(data);
    const { user, tokens } = res.data;
    generation.current++;
    forgetFetched();
    setAccessToken(tokens.accessToken);
    localStorage.setItem("tennisai_token", tokens.accessToken);
    setState({ user, isLoading: false, isAuthenticated: true });
  }, [forgetFetched]);

  const signUp = useCallback(async (data: SignUpRequest) => {
    const res = await authApi.signUp(data);
    return { needsEmailVerification: res.data?.user?.emailVerified === false };
  }, []);

  const logout = useCallback(async () => {
    // Not awaited: the server keeps nothing to undo, and a server that does not
    // answer must not keep anyone signed in on this device.
    void authApi.logout().catch(() => {});
    generation.current++;
    setAccessToken(null);
    localStorage.removeItem("tennisai_token");
    forgetFetched();
    clearAllDrafts();
    setState({ user: null, isLoading: false, isAuthenticated: false });
  }, [forgetFetched]);

  const hasRole = useCallback(
    (role: UserRole) => state.user?.role === role,
    [state.user]
  );

  const refreshUser = useCallback(async () => {
    try {
      const res = await authApi.getMe();
      setState((s) => ({ ...s, user: res.data }));
    } catch {
      // A failed refresh shouldn't tear down the session here; the api client
      // already handles 401s by logging the user out.
    }
  }, []);

  const retryRestore = useCallback(() => void restore(), [restore]);

  return (
    <AuthContext.Provider value={{ ...state, login, signUp, logout, hasRole, refreshUser, retryRestore }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
