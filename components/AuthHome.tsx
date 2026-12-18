"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowRight, AtSign, CheckCircle2, Eye, EyeOff, Loader2, Mail, Send } from "lucide-react";
import { api, clearSession, getToken, isManagement, saveSession, SessionUser } from "@/lib/client";
import {
  completeEmailSignInLink,
  firebaseErrorText,
  isSignInWithEmailLinkUrl,
  sendEmailSignInLink,
  signInWithGooglePopup,
} from "@/lib/firebase-client";
import { AppProvider } from "./AppProvider";
import { LandingPanel, LpLogoMark, LpWordmark, MobileLanding } from "./Landing";
import { ConfirmModal } from "./ui";
import { Shell } from "./Shell";
import { DashboardPage } from "./pages/Dashboard";

const APP_STACK = "NEXT.js";
const APP_VERSION = "V1.0";
const INK = "#0D1526";
const MUTED = "#667085";
const FAINT = "#98A2B3";
const BRAND = "#F7921F";
const LINE = "#E9ECF2";

function BootScreen() {
  return (
    <div className="boot-screen">
      <img src="/images/logo_amanah_src.png" alt="AMANAH" style={{ height: 126, objectFit: "contain" }} />
      <div className="micro" style={{ letterSpacing: 2.2, color: "#E1710E" }}>RAHMAH · INTEGRITI · MADANI</div>
      <div className="boot-bar"><span /></div>
      <div className="small muted mt8">Menyambung semula sesi anda...</div>
    </div>
  );
}

function GoogleGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" style={{ flex: "none" }}>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function LoginPanel({
  onSuccess,
  showWordmark = true,
}: {
  onSuccess: (u: SessionUser) => void;
  showWordmark?: boolean;
}) {
  const [tab, setTab] = useState<"pw" | "google" | "otp" | "face">("pw");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otpResend, setOtpResend] = useState(0);
  const [checkingLink, setCheckingLink] = useState(false);
  const linkHandled = useRef(false);
  const project: any = null;

  const applySession = (u: SessionUser) => {
    onSuccess(u);
  };

  const denyMobileManagement = async (u: SessionUser, token?: string): Promise<boolean> => {
    if (typeof window === "undefined" || window.innerWidth >= 860 || !isManagement(u)) return false;
    if (token) {
      await api("/logout", { method: "POST", body: { session: token }, scope: null, token: "" });
    }
    clearSession();
    setNotice(null);
    setErr(
      "HANYA AHLI SAHAJA DIBENARKAN LOG MASUK MENGGUNAKAN MOBILE APP, SILA GUNA DESKTOP VIEW (SCREEN BESAR) UNTUK LOG MASUK"
    );
    return true;
  };

  const finishFirebaseLogin = async (idToken: string): Promise<boolean> => {
    const r = await api("/firebase-login", { method: "POST", body: { id_token: idToken }, scope: null, token: "" });
    if (!r.ok) {
      setErr(r.error || "Log masuk gagal.");
      return false;
    }
    const u: SessionUser = r.data.user;
    if (await denyMobileManagement(u, r.data.session)) return false;
    saveSession({ token: r.data.session, user: u, project: r.data.project });
    applySession(u);
    return true;
  };

  useEffect(() => {
    if (typeof window === "undefined" || linkHandled.current) return;
    const href = window.location.href;
    if (!href.includes("oobCode=") || !href.includes("mode=signIn")) return;
    linkHandled.current = true;
    let alive = true;
    (async () => {
      setCheckingLink(true);
      setErr(null);
      try {
        const isLink = await isSignInWithEmailLinkUrl(href);
        if (!isLink) {
          if (alive) setCheckingLink(false);
          return;
        }
        const info = await completeEmailSignInLink(href);
        const r = await api("/firebase-login", { method: "POST", body: { id_token: info.idToken }, scope: null, token: "" });
        if (!r.ok) throw new Error(r.error || "Log masuk gagal.");
        const u: SessionUser = r.data.user;
        window.history.replaceState({}, document.title, window.location.pathname || "/");
        if (await denyMobileManagement(u, r.data.session)) {
          if (alive) setCheckingLink(false);
          return;
        }
        saveSession({ token: r.data.session, user: u, project: r.data.project });
        if (alive) {
          setCheckingLink(false);
          applySession(u);
        }
      } catch (e) {
        if (alive) {
          setCheckingLink(false);
          setErr(firebaseErrorText(e));
          setTab("otp");
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!otpSent || otpResend <= 0) return;
    const t = window.setTimeout(() => setOtpResend((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => window.clearTimeout(t);
  }, [otpSent, otpResend]);

  const submit = async () => {
    setErr(null);
    setNotice(null);
    const emailOk = /^[\w.+-]+@[\w-]+\.[\w.]+$/.test(email.trim());
    if (!emailOk) return setErr("Masukkan alamat e-mel yang sah.");
    if (!password) return setErr("Kata laluan diperlukan.");
    if (password.length < 4) return setErr("Kata laluan sekurang-kurangnya 4 aksara.");
    setBusy(true);
    const r = await api("/login", { method: "POST", body: { email: email.trim(), password, remember }, scope: null, token: "" });
    setBusy(false);
    if (!r.ok) {
      setErr(r.error || "Log masuk gagal.");
      return;
    }
    const u: SessionUser = r.data.user;
    if (await denyMobileManagement(u, r.data.session)) return;
    saveSession({ token: r.data.session, user: u, project: r.data.project });
    applySession(u);
  };

  const submitGoogle = async () => {
    setErr(null);
    setNotice(null);
    setBusy(true);
    try {
      const info = await signInWithGooglePopup();
      await finishFirebaseLogin(info.idToken);
    } catch (e) {
      setErr(firebaseErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const sendOtp = async () => {
    setErr(null);
    setNotice(null);
    const emailOk = /^[\w.+-]+@[\w-]+\.[\w.]+$/.test(email.trim());
    if (!emailOk) return setErr("Masukkan alamat e-mel yang sah.");
    if (busy || (otpSent && otpResend > 0)) return;
    setBusy(true);
    try {
      await sendEmailSignInLink(email);
      setEmail(email.trim().toLowerCase());
      setOtpSent(true);
      setOtpResend(60);
    } catch (e) {
      setErr(firebaseErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const emailErr = !!err && err.toLowerCase().includes("e-mel");
  const passwordErr = !!err && err.toLowerCase().includes("kata laluan");

  const switchTab = (next: "pw" | "google" | "otp" | "face") => {
    if (busy) return;
    setTab(next);
    setErr(null);
    setNotice(null);
  };

  if (checkingLink) {
    return (
      <div className="auth-panel">
        {showWordmark ? (
          <div style={{ marginBottom: 30 }}>
            <LpWordmark size={20} />
          </div>
        ) : null}
        <div className="display" style={{ fontSize: 30 }}>Mengesahkan...</div>
        <div style={{ marginTop: 8, fontSize: 13, lineHeight: 1.5, color: MUTED }}>
          Mengesahkan pautan OTP e-mel anda melalui Firebase.
        </div>
        <div style={{ marginTop: 24, display: "flex", alignItems: "center", gap: 10, color: BRAND, fontSize: 13, fontWeight: 700 }}>
          <Loader2 size={18} className="spin" /> Sila tunggu sebentar...
        </div>
      </div>
    );
  }

  return (
    <div className="auth-panel">
      {showWordmark ? (
        <div style={{ marginBottom: 30 }}>
          <LpWordmark size={20} />
        </div>
      ) : null}
      <div className="display" style={{ fontSize: 30 }}>Selamat kembali.</div>
      <div style={{ marginTop: 8, fontSize: 13, lineHeight: 1.5, color: MUTED }}>Log masuk ke portal MYAMANAH.</div>

      <div className="auth-tabs" style={{ marginTop: 24 }}>
        <button type="button" className={"auth-tab" + (tab === "pw" ? " active" : "")} onClick={() => switchTab("pw")}>Kata Laluan</button>
        <button type="button" className={"auth-tab" + (tab === "google" ? " active" : "")} onClick={() => switchTab("google")}>GOOGLE</button>
        <button type="button" className={"auth-tab" + (tab === "otp" ? " active" : "")} onClick={() => switchTab("otp")}>OTP E-Mel</button>
        <button type="button" className={"auth-tab" + (tab === "face" ? " active" : "")} onClick={() => switchTab("face")}>Scan Muka</button>
      </div>

      <div style={{ marginTop: 22 }}>
        {tab === "pw" ? (
          <div>
            <div className="field">
              <label style={{ fontSize: 11.5, fontWeight: 700, color: "#344054" }}>E-mel</label>
              <div className="input-icon">
                <AtSign size={16} />
                <input
                  className={"input" + (emailErr ? " err" : "")}
                  value={email}
                  placeholder="youremail@gmail.com"
                  autoComplete="username"
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submit();
                  }}
                />
              </div>
            </div>

            <div style={{ height: 15 }} />

            <div className="field">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <label style={{ fontSize: 11.5, fontWeight: 700, color: "#344054" }}>Kata laluan</label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    style={{ width: 17, height: 17, accentColor: BRAND, margin: 0, cursor: "pointer" }}
                  />
                  <span style={{ fontSize: 11.5, lineHeight: 1.5, color: MUTED }}>Ingat saya</span>
                </label>
              </div>
              <div style={{ position: "relative" }}>
                <input
                  className={"input" + (passwordErr ? " err" : "")}
                  style={{ paddingRight: 42 }}
                  type={show ? "text" : "password"}
                  value={password}
                  placeholder="Masukkan kata laluan"
                  autoComplete="current-password"
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submit();
                  }}
                />
                <button
                  type="button"
                  aria-label={show ? "Sembunyi kata laluan" : "Tunjuk kata laluan"}
                  onClick={() => setShow((s) => !s)}
                  style={{
                    position: "absolute",
                    right: 6,
                    top: "50%",
                    transform: "translateY(-50%)",
                    width: 32,
                    height: 32,
                    border: 0,
                    background: "transparent",
                    color: FAINT,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 8,
                    padding: 0,
                  }}
                >
                  {show ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
              <button
                type="button"
                className="link"
                style={{ color: BRAND, fontSize: 12 }}
                onClick={() => setForgot(true)}
              >
                Lupa kata laluan?
              </button>
            </div>

            {err ? (
              <>
                <div style={{ height: 14 }} />
                <div
                  style={{
                    padding: "9px 11px",
                    background: "#FEEBEB",
                    border: "1px solid rgba(239,68,68,0.35)",
                    borderRadius: 10,
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 8,
                    color: "#EF4444",
                  }}
                >
                  <AlertCircle size={16} style={{ flex: "none", marginTop: 1 }} />
                  <span style={{ fontSize: 11.5, lineHeight: 1.4, flex: 1 }}>{err}</span>
                </div>
              </>
            ) : null}
            {notice ? <div className="note warn" style={{ marginTop: 14 }}>{notice}</div> : null}

            <button
              type="button"
              className="lp-btn-primary"
              onClick={submit}
              disabled={busy}
              style={{ width: "100%", marginTop: 26 }}
            >
              {busy ? <Loader2 size={16} className="spin" /> : <ArrowRight size={17} />}
              Log Masuk
            </button>
          </div>
        ) : tab === "google" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="note info">
              Log masuk menggunakan akaun Google melalui Firebase. E-mel akaun Google perlu sepadan dengan e-mel berdaftar MYAMANAH anda.
            </div>
            {err ? (
              <div
                style={{
                  padding: "9px 11px",
                  background: "#FEEBEB",
                  border: "1px solid rgba(239,68,68,0.35)",
                  borderRadius: 10,
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 8,
                  color: "#EF4444",
                }}
              >
                <AlertCircle size={16} style={{ flex: "none", marginTop: 1 }} />
                <span style={{ fontSize: 11.5, lineHeight: 1.4, flex: 1 }}>{err}</span>
              </div>
            ) : null}
            <button
              type="button"
              className="auth-google"
              onClick={submitGoogle}
              disabled={busy}
              style={{ opacity: busy ? 0.6 : 1 }}
            >
              {busy ? <Loader2 size={18} className="spin" /> : <GoogleGlyph size={18} />}
              Teruskan dengan Google
            </button>
          </div>
        ) : tab === "otp" ? (
          <div>
            <div className="note info">
              {otpSent
                ? `Pautan log masuk sekali guna (OTP) telah dihantar ke ${email}. Semak peti masuk atau spam anda dan klik pautan untuk log masuk.`
                : "Masukkan e-mel berdaftar. Pautan log masuk sekali guna (OTP) akan dihantar ke e-mel anda melalui Firebase."}
            </div>

            <div style={{ height: 14 }} />

            <div className="field">
              <label style={{ fontSize: 11.5, fontWeight: 700, color: "#344054" }}>E-mel</label>
              <div className="input-icon">
                <AtSign size={16} />
                <input
                  className={"input" + (emailErr ? " err" : "")}
                  value={email}
                  placeholder="youremail@gmail.com"
                  autoComplete="email"
                  disabled={otpSent}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") sendOtp();
                  }}
                />
              </div>
            </div>

            {err ? (
              <>
                <div style={{ height: 14 }} />
                <div
                  style={{
                    padding: "9px 11px",
                    background: "#FEEBEB",
                    border: "1px solid rgba(239,68,68,0.35)",
                    borderRadius: 10,
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 8,
                    color: "#EF4444",
                  }}
                >
                  <AlertCircle size={16} style={{ flex: "none", marginTop: 1 }} />
                  <span style={{ fontSize: 11.5, lineHeight: 1.4, flex: 1 }}>{err}</span>
                </div>
              </>
            ) : null}

            {otpSent ? (
              <div style={{ marginTop: 14, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "#16A34A", fontWeight: 600 }}>
                  <CheckCircle2 size={15} /> Pautan OTP dihantar
                </span>
                <button
                  type="button"
                  className="link"
                  style={{ color: MUTED, fontSize: 12 }}
                  onClick={() => {
                    if (busy) return;
                    setOtpSent(false);
                    setOtpResend(0);
                    setErr(null);
                  }}
                >
                  Ubah e-mel
                </button>
              </div>
            ) : null}

            <button
              type="button"
              className="lp-btn-primary"
              onClick={sendOtp}
              disabled={busy || (otpSent && otpResend > 0)}
              style={{ width: "100%", marginTop: 20 }}
            >
              {busy ? <Loader2 size={16} className="spin" /> : otpSent ? <Send size={16} /> : <Mail size={16} />}
              {otpSent ? (otpResend > 0 ? `Hantar semula (${otpResend}s)` : "Hantar semula pautan") : "Hantar Pautan OTP"}
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="note info">
              Log masuk melalui pengesanan muka akan tersedia tidak lama lagi. Sila gunakan kata laluan, Google atau OTP e-mel anda buat masa ini.
            </div>
            <button type="button" className="lp-btn-ghost" style={{ width: "100%" }} onClick={() => switchTab("pw")}>
              Kembali ke Kata Laluan
            </button>
          </div>
        )}
      </div>

      <div style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12, lineHeight: 1.5, color: MUTED }}>Berminat menjadi Ahli Amanah?</span>
        <a
          className="link"
          style={{ color: BRAND, fontSize: 12 }}
          href="https://amanahnegara.my/daftar"
          target="_blank"
          rel="noreferrer"
        >
          Daftar ahli
        </a>
      </div>

      {project && String(project._live) !== "YES" ? (
        <div className="note warn mt16" style={{ fontSize: 11 }}>
          SYSTEM SEDANG DALAM MODE NAIKTARAF DAN DOWN, SILA HUBUNGI {project.owner_tel || ""} UNTUK MAKLUMAT LANJUT
        </div>
      ) : null}

      {forgot ? (
        <ConfirmModal
          open={forgot}
          title="Lupa kata laluan?"
          message={`Sila hubungi urus setia MYAMANAH untuk menetapkan semula kata laluan anda. Telefon: ${project?.owner_tel || "+60362421511"} · E-mel: ${project?.owner_email || "sekretariat@amanah.org.my"}`}
          confirmLabel="Tutup"
          onClose={() => setForgot(false)}
          onConfirm={() => setForgot(false)}
        />
      ) : null}
    </div>
  );
}

function MobileLoginPage({ onBack }: { onBack: () => void }) {
  return (
    <div className="mobile-login-wrap">
      <div className="mobile-login-blob" />
      <img className="mobile-login-watermark" src="/images/logo_amanah_src.png" alt="" aria-hidden="true" />
      <div className="mobile-login-top">
        <LpWordmark size={17} />
        <button type="button" className="link" style={{ color: MUTED, fontSize: 12 }} onClick={onBack}>
          Laman utama
        </button>
      </div>
      <div className="mobile-login-scroll">
        <div className="mobile-login-card">
          <div className="mobile-login-hero">
            <img src="/images/login_hero.png" alt="" />
            <div className="overlay" />
            <div className="mobile-login-pill">PORTAL AHLI</div>
            <div className="brand">
              <LpLogoMark size={26} radius={8} />
              <LpWordmark size={14} light showMark={false} />
            </div>
          </div>
          <div style={{ padding: 24 }}>
            <LoginPanel showWordmark={false} onSuccess={() => { window.location.href = "/"; }} />
          </div>
        </div>
      </div>
      <div className="mobile-login-bottom">© 2026 MYAMANAH</div>
    </div>
  );
}

function GuestHome() {
  const [w, setW] = useState(1280);
  const [mobileLogin, setMobileLogin] = useState(false);
  useEffect(() => {
    const upd = () => setW(window.innerWidth);
    upd();
    window.addEventListener("resize", upd);
    return () => window.removeEventListener("resize", upd);
  }, []);
  if (w >= 1024) {
    return (
      <div className="login-split">
        <div className="login-left">
          <img className="login-left-watermark" src="/images/logo_amanah_src.png" alt="" aria-hidden="true" />
          <div className="login-left-inner">
            <LoginPanel onSuccess={() => { window.location.href = "/"; }} />
          </div>
          <div className="login-foot">
            <span className="l">© 2026 MYAMANAH</span>
            <span>Portal Ahli | {APP_STACK} | {APP_VERSION}</span>
          </div>
        </div>
        <div className="login-right">
          <LandingPanel />
        </div>
      </div>
    );
  }
  if (mobileLogin) {
    return <MobileLoginPage onBack={() => setMobileLogin(false)} />;
  }
  return <MobileLanding onLogin={() => setMobileLogin(true)} />;
}

function AppHome() {
  const [user, setUser] = useState<SessionUser | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("myamanah_user");
      if (raw) setUser(JSON.parse(raw));
    } catch {}
  }, []);
  if (!user) return <BootScreen />;
  return (
    <Shell>
      <DashboardPage />
    </Shell>
  );
}

export default function AuthHome() {
  const [phase, setPhase] = useState<"boot" | "guest" | "app">("boot");
  useEffect(() => {
    const t = getToken();
    if (!t) {
      setPhase("guest");
      return;
    }
    api("/session", { token: t, scope: null })
      .then((r) => {
        if (r.ok && r.data?.user) {
          saveSession({ user: r.data.user, project: r.data.project });
          setPhase("app");
        } else {
          clearSession();
          setPhase("guest");
        }
      })
      .catch(() => setPhase("guest"));
  }, []);

  if (phase === "boot") return <BootScreen />;
  if (phase === "guest") return <GuestHome />;
  return (
    <AppProvider>
      <AppHome />
    </AppProvider>
  );
}
