"use client";

import React, { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  UserPlus,
  CalendarDays,
  Sparkles,
  Wallet,
  MessageSquareWarning,
  Bell,
  Settings,
  LogOut,
  HelpCircle,
  Menu,
  ChevronDown,
  Search,
  MapPin,
  X,
  Loader2,
  Receipt,
  DatabaseBackup,
  Users,
  UserCog,
} from "lucide-react";
import { api, fmtDate, isManagement, roleLabel, SessionUser } from "@/lib/client";
import { AppProvider, useApp } from "./AppProvider";
import { Avatar, BrandRow, Chip, LogoMark, Wordmark } from "./ui";

type NavDef = {
  key: string;
  path: string;
  label: string;
  title: string;
  icon: React.ReactNode;
  color: string;
};

export const NAV: NavDef[] = [
  { key: "utama", path: "/utama", label: "UTAMA", title: "Papan Pemuka", icon: <LayoutDashboard size={16} />, color: "#F7921F" },
  { key: "pertubuhan", path: "/pertubuhan", label: "PERTUBUHAN", title: "Pertubuhan", icon: <Building2 size={16} />, color: "#7A5AF8" },
  { key: "keahlian", path: "/keahlian", label: "KEAHLIAN", title: "Keahlian", icon: <UserPlus size={16} />, color: "#2E90FA" },
  { key: "yuran", path: "/yuran", label: "YURAN", title: "Yuran", icon: <Receipt size={16} />, color: "#0E9384" },
  { key: "mesyuarat", path: "/mesyuarat", label: "MESYUARAT", title: "Mesyuarat", icon: <CalendarDays size={16} />, color: "#0BA5EC" },
  { key: "aktiviti", path: "/aktiviti", label: "AKTIVITI", title: "Aktiviti", icon: <Sparkles size={16} />, color: "#F63D68" },
  { key: "kewangan", path: "/kewangan", label: "KEWANGAN", title: "Kewangan", icon: <Wallet size={16} />, color: "#0E9F6E" },
  { key: "aduan", path: "/aduan", label: "ADUAN", title: "Aduan", icon: <MessageSquareWarning size={16} />, color: "#EF4444" },
];

const SIDEBAR_KEYS = ["utama", "pertubuhan", "keahlian", "mesyuarat", "aktiviti", "kewangan", "aduan"];

export function pageMeta(pathname: string) {
  const seg = pathname.split("/").filter(Boolean)[0] || "utama";
  const map: Record<string, NavDef> = {};
  NAV.forEach((n) => {
    map[n.key] = n;
  });
  map["notifikasi"] = { key: "notifikasi", path: "/notifikasi", label: "NOTIFIKASI", title: "Notifikasi", icon: <Bell size={16} />, color: "#F79009" };
  map["organisasi"] = { key: "organisasi", path: "/organisasi", label: "ORGANISASI", title: "Organisasi", icon: <Building2 size={16} />, color: "#F79009" };
  map["pengguna"] = { key: "pengguna", path: "/pengguna", label: "PENGGUNA", title: "Pengguna", icon: <Users size={16} />, color: "#F79009" };
  map["sistem"] = { key: "sistem", path: "/sistem", label: "TETAPAN SISTEM", title: "Tetapan Sistem", icon: <Settings size={16} />, color: "#F79009" };
  map["profil"] = { key: "profil", path: "/profil", label: "PROFIL", title: "Profil Pengguna", icon: <UserCog size={16} />, color: "#F79009" };
  map["backup"] = { key: "backup", path: "/backup", label: "SANDARAN", title: "Sandaran & Pemulihan", icon: <DatabaseBackup size={16} />, color: "#F79009" };
  map["tetapan"] = { key: "tetapan", path: "/tetapan", label: "TETAPAN", title: "Tetapan", icon: <Settings size={16} />, color: "#F79009" };
  return map[seg] || map["utama"];
}

function SidebarInner({ onNavigate }: { onNavigate?: () => void }) {
  const ctx = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const mgmt = isManagement(ctx.user);
  const items = NAV.filter((n) => {
    if (!SIDEBAR_KEYS.includes(n.key)) return false;
    if (!mgmt && (n.key === "pertubuhan" || n.key === "aduan")) return false;
    return true;
  });
  const activeKey = pageMeta(pathname).key;
  return (
    <>
      <img className="sidebar-watermark" src="/images/logo_amanah_mark.png" alt="" />
      <div className="sidebar-brand" onClick={() => router.push("/utama")}>
        <LogoMark size={36} />
        <div>
          <Wordmark light size={16} />
          <div style={{ fontSize: 7, fontWeight: 800, letterSpacing: 1.2, color: "rgba(255,255,255,0.42)", marginTop: 2 }}>
            PARTI AMANAH NEGARA
          </div>
        </div>
      </div>
      <div className="sidebar-menu-label">MENU UTAMA</div>
      <div className="sidebar-nav">
        {items.map((n) => {
          const active = activeKey === n.key;
          return (
            <button
              key={n.key}
              className={"nav-item" + (active ? " active" : "")}
              onClick={() => {
                router.push(n.path);
                onNavigate?.();
              }}
            >
              <span
                className="nav-icon"
                style={active ? { background: n.color, color: "#fff" } : { background: n.color + "26", color: n.color }}
              >
                {n.icon}
              </span>
              <span className="nav-label">{n.label}</span>
              {active ? <span className="nav-dot" style={{ background: n.color }} /> : null}
            </button>
          );
        })}
      </div>
      <div className="sidebar-user" onClick={() => router.push("/profil")}>
        <Avatar
          name={ctx.user?.name}
          userId={ctx.user?.id}
          token={ctx.token}
          hasPhoto={!!ctx.user?.face_registered_at}
          size={34}
          useAsset
        />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="ellipsis" style={{ fontSize: 11.5, fontWeight: 700, color: "#fff" }}>
            {ctx.user?.name || "Pengguna"}
          </div>
          <div className="row" style={{ gap: 5, marginTop: 1 }}>
            <span style={{ width: 6, height: 6, borderRadius: 99, background: "#22c55e" }} />
            <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.5, color: "rgba(255,255,255,0.55)", textTransform: "uppercase" }}>
              {roleLabel(ctx.user?.type)}
            </span>
          </div>
        </div>
      </div>
      <div className="sidebar-utils">
        <a className="sidebar-util" href="https://amanahnegara.my" target="_blank" rel="noreferrer">
          <HelpCircle size={13} /> Bantuan
        </a>
        <button className="sidebar-util danger" onClick={() => ctx.logout()}>
          <LogOut size={13} /> Keluar
        </button>
      </div>
      <div className="sidebar-foot">MY AMANAH · v1.0</div>
    </>
  );
}

function ScopeMenu({ onClose }: { onClose: () => void }) {
  const ctx = useApp();
  const [q, setQ] = useState("");
  const [all, setAll] = useState<any[]>([]);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    api("/lokaliti", { scope: null }).then((r) => {
      if (r.ok) setAll(r.data?.lokaliti || []);
      setBusy(false);
    });
  }, []);

  const root = all.find((x: any) => x.type_name === "NASIONAL" || Number(x.type) === 1) || null;
  const rows = useMemo(() => {
    const kw = q.trim().toLowerCase();
    const list = all.filter((r) => {
      if (!kw) return true;
      const hay = `${r.name2 || ""} ${r.name || ""} ${r.ros_ref || ""} ${r.type_name || ""}`.toLowerCase();
      return hay.includes(kw);
    });
    return kw ? list.slice(0, 80) : list.slice(0, 40);
  }, [all, q]);

  const choose = (row: any) => {
    ctx.setScope({ id: Number(row.id), name: row.name2 || row.name, typeName: row.type_name || "" });
    onClose();
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" style={{ maxWidth: 520 }}>
        <div className="modal-head">
          <div>
            <div className="modal-title">Pilih Skop Pertubuhan</div>
            <div className="modal-sub">Pilih pertubuhan untuk menapis data di seluruh aplikasi.</div>
          </div>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body">
          <div className="search-box">
            <Search size={15} />
            <input autoFocus value={q} placeholder="Cari nama pertubuhan..." onChange={(e) => setQ(e.target.value)} />
          </div>
          {!q && root ? (
            <div className="picker-opt sel mt8" onClick={() => choose(root)} style={{ cursor: "pointer" }}>
              <span className="opt-label">{root.name2 || root.name}</span>
              <span className="opt-detail">NASIONAL · {root.ros_ref || "-"}</span>
            </div>
          ) : null}
          <div style={{ maxHeight: 340, overflowY: "auto", marginTop: 8 }}>
            {busy ? (
              <div className="loader-inline"><Loader2 size={16} className="spin" /> Mencari...</div>
            ) : rows.length === 0 ? (
              <div className="picker-empty">Tiada pertubuhan ditemui.</div>
            ) : (
              rows.map((r) => (
                <button
                  key={r.id}
                  className={"picker-opt" + (String(ctx.scope?.id) === String(r.id) ? " sel" : "")}
                  onClick={() => choose(r)}
                >
                  <span className="opt-label">{r.name2 || r.name}</span>
                  <span className="opt-detail">
                    {r.type_name} · {r.name}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ShellInner({ children }: { children: React.ReactNode }) {
  const ctx = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const meta = pageMeta(pathname);
  const [drawer, setDrawer] = useState(false);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);

  useEffect(() => {
    if (!ctx.ready) return;
    if (!ctx.token) {
      router.replace("/");
    }
  }, [ctx.ready, ctx.token, router]);

  useEffect(() => {
    if (!ctx.ready || !ctx.token || !ctx.user) return;
    if (ctx.user.type === "AHLI") {
      router.replace("/");
      return;
    }
    // default scope for management: NASIONAL root
    if (!ctx.scope || !ctx.scope.id) {
      api("/lokaliti?type=NASIONAL&limit=5", { scope: null }).then((r) => {
        const root = (r.data?.lokaliti || []).find((x: any) => x.type_name === "NASIONAL" || Number(x.type) === 1) || r.data?.lokaliti?.[0];
        if (root) ctx.setScope({ id: Number(root.id), name: root.name2 || root.name, typeName: root.type_name || "NASIONAL" });
      });
    }
    if (ctx.user?.id) {
      api(`/notifications/mine?user=${ctx.user.id}`).then((r) => {
        if (r.ok) setNotifs(r.data?.notifications || []);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.ready, ctx.token, ctx.user?.id]);

  useEffect(() => {
    setDrawer(false);
    setUserMenu(false);
    setNotifOpen(false);
  }, [pathname]);

  if (!ctx.ready || !ctx.token || !ctx.user) {
    return (
      <div className="boot-screen">
        <img src="/images/logo_amanah_src.png" alt="AMANAH" style={{ height: 110, objectFit: "contain" }} />
        <div className="small muted">Memuatkan...</div>
      </div>
    );
  }

  const unread = notifs.filter((n) => !n.read_at).length;
  const mgmt = isManagement(ctx.user);
  const sbLabel = meta.label;
  const openNotif = async (n: any) => {
    setNotifOpen(false);
    if (!n.read_at && ctx.user) {
      await api("/notification/read", { method: "POST", body: { user: ctx.user.id, id: n.id } });
      setNotifs((list) => list.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
    }
    router.push("/notifikasi");
  };

  return (
    <div className="shell">
      <aside className="sidebar hide-860">
        <SidebarInner />
      </aside>
      {drawer ? (
        <>
          <div className="drawer-backdrop" onClick={() => setDrawer(false)} />
          <aside className="sidebar sidebar-drawer open">
            <SidebarInner onNavigate={() => setDrawer(false)} />
          </aside>
        </>
      ) : null}
      <div className="shell-main">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setDrawer(true)} aria-label="Menu">
            <Menu size={18} />
          </button>
          <div className="hide-860 hide-mobile-desktop row" style={{ flex: 1, gap: 8, fontSize: 10.5, fontWeight: 800, letterSpacing: 1.1, color: "#98A2B3" }}>
            <span>MYAMANAH</span>
            <span style={{ color: "#D0D5DD" }}>/</span>
            <span style={{ color: "#0D1526" }}>{sbLabel}</span>
          </div>
          <div className="topbar-mobile-label">{sbLabel}</div>

          {ctx.scope ? (
            <button className="scope-chip on hide-860" onClick={() => setScopeOpen(true)} title="Tukar skop">
              <MapPin size={16} />
              <div style={{ minWidth: 0, textAlign: "left" }}>
                <div className="scope-type">{ctx.scope.typeName || "SKOP"}</div>
                <div className="scope-name">{ctx.scope.name}</div>
              </div>
              <ChevronDown size={15} />
            </button>
          ) : null}
          {ctx.scope ? (
            <button className="icon-btn" onClick={() => setScopeOpen(true)} title="Tukar skop">
              <MapPin size={18} />
            </button>
          ) : null}

          <div className="dropdown">
            <button className="icon-btn" onClick={() => { setNotifOpen((o) => !o); setUserMenu(false); }} aria-label="Notifikasi">
              <Bell size={18} />
              {unread > 0 ? <span className="badge">{unread > 99 ? "99+" : unread}</span> : null}
            </button>
            {notifOpen ? (
              <div className="menu" style={{ width: 330 }}>
                <div className="menu-head">
                  <span>NOTIFIKASI</span>
                  <span style={{ color: "#E1710E", fontSize: 9 }}>{unread} BAHARU</span>
                </div>
                {notifs.length === 0 ? (
                  <div className="picker-empty">Tiada notifikasi.</div>
                ) : (
                  notifs.slice(0, 3).map((n) => (
                    <button key={n.id} className="menu-item" style={{ alignItems: "flex-start", flexDirection: "column", gap: 2 }} onClick={() => openNotif(n)}>
                      <span style={{ fontWeight: 700, color: "#0D1526" }}>{n.title}</span>
                      <span className="tiny faint">{fmtDate(n.date, true)}</span>
                    </button>
                  ))
                )}
                <div style={{ borderTop: "1px solid #E9ECF2", marginTop: 6, paddingTop: 6 }}>
                  <button className="menu-item brand" onClick={() => { setNotifOpen(false); router.push("/notifikasi"); }}>
                    Lihat semua notifikasi
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="dropdown hide-860">
            <button className="icon-btn" onClick={() => { setUserMenu((o) => !o); setNotifOpen(false); }} aria-label="Tetapan">
              <Settings size={18} />
            </button>
            {userMenu ? (
              <div className="menu" style={{ width: 230 }}>
                <button className="menu-item" onClick={() => router.push("/organisasi")}><Building2 size={15} /> Organisasi</button>
                <button className="menu-item" onClick={() => router.push("/pengguna")}><Users size={15} /> Pengguna</button>
                <button className="menu-item" onClick={() => router.push("/yuran")}><Receipt size={15} /> Yuran</button>
                {ctx.user.type === "ADMIN" ? (
                  <>
                    <button className="menu-item" onClick={() => router.push("/sistem")}><Settings size={15} /> Tetapan Sistem</button>
                    <button className="menu-item" onClick={() => router.push("/backup")}><DatabaseBackup size={15} /> Sandaran &amp; Pemulihan</button>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="topbar-divider" />
          <button className="topbar-user" onClick={() => router.push("/profil")}>
            <Avatar
              name={ctx.user.name}
              userId={ctx.user.id}
              token={ctx.token}
              hasPhoto={!!ctx.user.face_registered_at}
              size={36}
              useAsset
            />
            <div className="user-meta">
              <div className="ellipsis" style={{ fontSize: 12, fontWeight: 700, color: "#0D1526", maxWidth: 170 }}>{ctx.user.name}</div>
              <div style={{ fontSize: 10, color: "#98A2B3", fontWeight: 600 }}>{roleLabel(ctx.user.type)}</div>
            </div>
            <ChevronDown size={15} color="#98A2B3" className="hide-860" />
          </button>
        </header>
        <main className="page-scroll">
          <div className="page-inner">{children}</div>
        </main>
      </div>
      {scopeOpen ? <ScopeMenu onClose={() => setScopeOpen(false)} /> : null}
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <ShellInner>{children}</ShellInner>
    </AppProvider>
  );
}
