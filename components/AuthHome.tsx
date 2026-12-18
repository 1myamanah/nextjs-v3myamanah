"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, Loader2, Lock, Mail, Eye, EyeOff, Phone, Info } from "lucide-react";
import { api, clearSession, getToken, saveSession, SessionUser } from "@/lib/client";
import { AppProvider } from "./AppProvider";
import { LandingContent, MobileLanding } from "./Landing";
import { BrandRow, Chip, LogoMark, Wordmark, ConfirmModal } from "./ui";
import { Shell } from "./Shell";
import { DashboardPage } from "./pages/Dashboard";
import { MemberApp } from "./MemberApp";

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

function LoginPanel({
  onSuccess,
  onHome,
  embedded,
}: {
  onSuccess: (u: SessionUser) => void;
  onHome?: () => void;
  embedded?: boolean;
}) {
  const [tab, setTab] = useState<"pw" | "otp" | "face" | "myid">("pw");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const project: any = null;

  const submit = async () => {
    setErr(null);
    setNotice(null);
    if (!email.trim()) return setErr("Masukkan alamat e-mel anda.");
    if (!password) return setErr("Masukkan kata laluan anda.");
    setBusy(true);
    const r = await api("/login", { method: "POST", body: { email: email.trim(), password, remember }, scope: null, token: "" });
    setBusy(false);
    if (!r.ok) {
      setErr(r.error || "Log masuk gagal.");
      return;
    }
    const u: SessionUser = r.data.user;
    saveSession({ token: r.data.session, user: u, project: r.data.project });
    if (typeof window !== "undefined" && window.innerWidth < 860 && ["ADMIN", "MANAGER", "STAFF"].includes(String(u.type))) {
      setNotice("ANDA ADALAH PASUKAN PENGURUSAN MYAMANAH. Sila gunakan peranti dengan skrin yang lebih besar untuk pengalaman terbaik.");
    }
    onSuccess(u);
  };

  return (
    <div className="auth-panel">
      <div className="eyebrow">PORTAL AHLI MYAMANAH</div>
      <div className="display">Selamat kembali.</div>
      <div className="muted small mt8" style={{ fontSize: 13 }}>Log masuk ke portal MYAMANAH.</div>

      <div className="auth-tabs mt16">
        <button className={"auth-tab" + (tab === "pw" ? " active" : "")} onClick={() => setTab("pw")}>Kata Laluan</button>
        <button className={"auth-tab" + (tab === "otp" ? " active" : "")} onClick={() => setTab("otp")}>OTP SMS</button>
        <button className={"auth-tab" + (tab === "face" ? " active" : "")} onClick={() => setTab("face")}>Scan Muka</button>
        <button className={"auth-tab" + (tab === "myid" ? " active" : "")} onClick={() => setTab("myid")}>MYDigitalID</button>
      </div>

      {tab === "pw" ? (
        <div className="col gap14 mt16">
          <div className="field">
            <label>E-mel</label>
            <div className="input-icon">
              <Mail size={15} />
              <input
                className={"input" + (err && err.toLowerCase().includes("e-mel") ? " err" : "")}
                value={email}
                placeholder="youremail@gmail.com"
                autoComplete="username"
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label>Kata laluan</label>
            <div className="input-icon">
              <Lock size={15} />
              <input
                className={"input" + (err && err.toLowerCase().includes("kata laluan") ? " err" : "")}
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
                className="icon-btn"
                style={{ position: "absolute", right: 4, top: 4, width: 36, height: 36 }}
                onClick={() => setShow((s) => !s)}
                aria-label="Lihat kata laluan"
              >
                {show ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>
          <div className="row between">
            <label className="row small muted" style={{ gap: 7, cursor: "pointer" }}>
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Ingat saya
            </label>
            <button type="button" className="link" onClick={() => setForgot(true)}>Lupa kata laluan?</button>
          </div>
          {err ? <div className="note danger">{err}</div> : null}
          {notice ? <div className="note warn">{notice}</div> : null}
          <button className="btn block" onClick={submit} disabled={busy}>
            {busy ? <Loader2 size={16} className="spin" /> : null} Log Masuk
          </button>
          <button
            className="btn ghost block"
            onClick={async () => {
              const r = await api("/login/google", { method: "POST", body: {}, scope: null, token: "" });
              if (!r.ok) setErr(r.error || "Log masuk Google tidak tersedia buat masa ini.");
            }}
          >
            <img src="/images/icons/google.png" alt="" style={{ width: 16, height: 16, display: "none" }} />
            <span style={{ fontWeight: 800, color: "#4285F4", fontSize: 14 }}>G</span> Teruskan dengan Google
          </button>
          <div className="center small muted" style={{ marginTop: 6 }}>
            Berminat menjadi Ahli Amanah?{" "}
            <a className="link" href="/daftar-ahli">Daftar ahli</a>
          </div>
        </div>
      ) : (
        <div className="col gap14 mt16">
          <div className="note info">
            {tab === "otp"
              ? "Log masuk melalui OTP SMS akan tersedia tidak lama lagi. Sila gunakan kata laluan anda buat masa ini."
              : tab === "face"
              ? "Log masuk melalui pengesanan muka akan tersedia tidak lama lagi. Sila gunakan kata laluan anda buat masa ini."
              : "Log masuk melalui MYDigitalID akan tersedia tidak lama lagi. Sila gunakan kata laluan anda buat masa ini."}
          </div>
          <button className="btn ghost block" onClick={() => setTab("pw")}>Kembali ke Kata Laluan</button>
        </div>
      )}

      {onHome ? (
        <div className="center mt20">
          <button className="link" onClick={onHome}>Laman utama</button>
        </div>
      ) : null}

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
          <BrandRow sub="PARTI AMANAH NEGARA" />
          <div className="login-left-inner">
            <LoginPanel onSuccess={() => { window.location.href = "/"; }} />
          </div>
          <div className="row between small faint" style={{ fontSize: 10.5 }}>
            <span>© 2026 MYAMANAH</span>
            <span>Portal Ahli · v1.0</span>
          </div>
        </div>
        <div className="login-right" style={{ overflowY: "auto", maxHeight: "100vh" }}>
          <LandingContent onLogin={() => {}} embedded />
        </div>
      </div>
    );
  }
  if (mobileLogin) {
    return (
      <div className="mobile-login-wrap">
        <div className="mobile-login-card">
          <div className="mobile-login-hero">
            <img src="/images/login_hero.png" alt="" />
            <div className="overlay" />
            <div className="brand">
              <LogoMark size={28} /> <Wordmark light size={14} />
            </div>
          </div>
          <div style={{ padding: "22px 20px 24px" }}>
            <LoginPanel onSuccess={() => { window.location.href = "/"; }} onHome={() => setMobileLogin(false)} />
          </div>
        </div>
      </div>
    );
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
  if (user.type === "AHLI") return <MemberApp />;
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
