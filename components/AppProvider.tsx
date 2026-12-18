"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  api,
  clearSession,
  getProject,
  getScope,
  getToken,
  getUser,
  Scope,
  SessionUser,
  setProject as storeProject,
  setScope as storeScope,
  setToken,
  setUser as storeUser,
  ToastFn,
} from "@/lib/client";

type Ctx = {
  token: string;
  user: SessionUser | null;
  project: any;
  scope: Scope;
  ready: boolean;
  setScope: (s: Scope) => void;
  setUser: (u: SessionUser | null) => void;
  setProject: (p: any) => void;
  toast: ToastFn;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
};

const AppCtx = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error("AppCtx missing");
  return c;
}

export function AppProvider({ children, initialUser }: { children: React.ReactNode; initialUser?: SessionUser | null }) {
  const [token, setTok] = useState("");
  const [user, setUserState] = useState<SessionUser | null>(initialUser ?? null);
  const [project, setProjectState] = useState<any>(null);
  const [scope, setScopeState] = useState<Scope>(null);
  const [ready, setReady] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: "ok" | "error" }[]>([]);

  useEffect(() => {
    setTok(getToken());
    setUserState(getUser());
    setProjectState(getProject());
    setScopeState(getScope());
    setReady(true);
  }, []);

  const toast = useCallback<ToastFn>((msg, kind = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3400);
  }, []);

  const setScope = useCallback((s: Scope) => {
    setScopeState(s);
    storeScope(s);
  }, []);
  const setUser = useCallback((u: SessionUser | null) => {
    setUserState(u);
    storeUser(u);
  }, []);
  const setProject = useCallback((p: any) => {
    setProjectState(p);
    storeProject(p);
  }, []);

  const logout = useCallback(async () => {
    const t = getToken();
    if (t) {
      try {
        await api("/logout", { method: "POST", body: {}, token: t });
      } catch {}
    }
    clearSession();
    setTok("");
    setUserState(null);
    setProjectState(null);
    setScopeState(null);
    window.location.href = "/";
  }, []);

  const refreshMe = useCallback(async () => {
    if (!getToken()) return;
    const r = await api("/session");
    if (r.ok && r.data?.user) {
      setUserState(r.data.user);
      storeUser(r.data.user);
      if (r.data.project) {
        setProjectState(r.data.project);
        storeProject(r.data.project);
      }
    }
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      token,
      user,
      project,
      scope,
      ready,
      setScope,
      setUser,
      setProject,
      toast,
      logout,
      refreshMe,
    }),
    [token, user, project, scope, ready, setScope, setUser, setProject, toast, logout, refreshMe]
  );

  return (
    <AppCtx.Provider value={value}>
      {children}
      <div className="toast-wrap">
        {toasts.map((t) => (
          <div key={t.id} className={"toast" + (t.kind === "error" ? " error" : "")}>
            {t.msg}
          </div>
        ))}
      </div>
    </AppCtx.Provider>
  );
}

export function setSessionToken(t: string) {
  setToken(t);
}
