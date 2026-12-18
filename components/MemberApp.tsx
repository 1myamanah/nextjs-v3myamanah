"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell, CalendarDays, Check, Home, Loader2, LogOut, MessageSquarePlus, MessageSquareWarning,
  Receipt, Send, Sparkles, User, Wallet, X,
} from "lucide-react";
import { API, api, fmtDate, fmtNum, fmtRM } from "@/lib/client";
import { useApp } from "./AppProvider";
import { Avatar, Chip, Empty, Field, Loader, LogoMark, Modal, PasswordModal, Picker, StatusChip, Tabs, Wordmark, useShowMore } from "./ui";

type Tab = "home" | "profil" | "yuran" | "aktiviti" | "aduan";
type Act = { key: Tab; label: string; icon: React.ReactNode };

const TABS: Act[] = [
  { key: "home", label: "UTAMA", icon: <Home size={17} /> },
  { key: "profil", label: "PROFIL", icon: <User size={17} /> },
  { key: "yuran", label: "YURAN", icon: <Wallet size={17} /> },
  { key: "aktiviti", label: "AKTIVITI", icon: <CalendarDays size={17} /> },
  { key: "aduan", label: "ADUAN", icon: <MessageSquareWarning size={17} /> },
];

function ymd(d: Date) {
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function parseDate(s: string) {
  const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
function daysToStart(s: string) {
  const d = parseDate(s);
  if (!d) return 0;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}
function daysInSystem(s: string) {
  const d = parseDate(s);
  if (!d) return 0;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((today.getTime() - d.getTime()) / 86400000));
}
function titleOf(note?: string) {
  const s = String(note || "");
  const i = s.indexOf("\n");
  return i >= 0 ? s.slice(0, i).trim() : s.trim();
}
function bodyOf(note?: string) {
  const s = String(note || "");
  const i = s.indexOf("\n");
  return i >= 0 ? s.slice(i + 1).trim() : "";
}
const DAY: Record<string, string> = { PAID: "Dibayar", WAITING: "Menunggu", HOLD: "Ditahan" };
const ADUAN_STATUS: Record<string, string> = { NEW: "Baharu", "ON PROGRESS": "Dalam Tindakan", COMPLETED: "Selesai", HOLD: "Ditahan" };
const ADUAN_TONE: Record<string, string> = { NEW: "warning", "ON PROGRESS": "info", COMPLETED: "success", HOLD: "neutral" };
const TYPE_LABEL: Record<string, string> = { TERBUKA: "Terbuka", SYSTEM: "Sistem", DISPLIN: "Disiplin", ORGANISASI: "Organisasi" };
const URG_LABEL: Record<string, string> = { NORMAL: "Sederhana", URGENT: "Tinggi", EMERGENCY: "Mendesak" };
const METHOD_LABEL: Record<string, string> = { CASH: "Tunai", FPX: "FPX", CARD: "Kad", "E-WALLET": "E-Wallet" };

export function MemberApp() {
  const ctx = useApp();
  const user = ctx.user;
  const [tab, setTab] = useState<Tab>("home");
  const [loading, setLoading] = useState(true);
  const [fees, setFees] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [notiOpen, setNotiOpen] = useState(false);
  const [openActivity, setOpenActivity] = useState<any>(null);
  const [openComplaint, setOpenComplaint] = useState<any>(null);
  const [payFee, setPayFee] = useState<any>(null);

  const loadAll = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    const today = new Date();
    const end = new Date(today.getTime() + 7 * 86400000);
    const [f, cat, a, c, n, p] = await Promise.all([
      api(`/user_fees?user=${user.id}`, { scope: null }),
      api("/fees", { scope: null }),
      api(`/activities?start=${ymd(today)}&end=${ymd(end)}&user=${user.id}`, { scope: null }),
      api(`/complaints?user=${user.id}&limit=200`, { scope: null }),
      api(`/notifications/mine?user=${user.id}`, { scope: null }),
      api(`/profile/lokaliti?user=${user.id}`, { scope: null }),
    ]);
    if (f.ok) setFees(f.data?.fees || []);
    if (cat.ok) setCatalog(cat.data?.fees || []);
    if (a.ok) setActivities(a.data?.activities || []);
    if (c.ok) setComplaints(c.data?.complaints || []);
    if (n.ok) setNotifs(n.data?.notifications || []);
    if (p.ok) setProfile(p.data || null);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    if (!ctx.ready || !user) return;
    loadAll();
  }, [ctx.ready, user, loadAll]);

  const waitingFees = useMemo(() => fees.filter((f) => f.status === "WAITING"), [fees]);
  const openComplaints = useMemo(() => complaints.filter((c) => c.status !== "COMPLETED"), [complaints]);
  const unreadNotifs = notifs.filter((n) => !n.read_at);

  const markRead = async (n: any) => {
    if (!user?.id) return;
    if (!n.read_at) {
      await api("/notification/read", { method: "POST", body: { user: user.id, id: n.id }, scope: null });
      setNotifs((list) => list.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
    }
  };

  const currentLok = profile?.lokaliti;
  const lokList: any[] = profile?.lokalitis || [];
  const [selectedLokId, setSelectedLokId] = useState<string>("");
  useEffect(() => {
    if (currentLok?.id) setSelectedLokId(String(currentLok.id));
    else if (lokList[0]?.id) setSelectedLokId(String(lokList[0].id));
  }, [currentLok?.id, lokList]);
  const filteredActivities = useMemo(() => {
    if (!selectedLokId) return activities;
    const inLok = activities.filter((a) => String(a.locality) === selectedLokId);
    return inLok.length ? inLok : activities;
  }, [activities, selectedLokId]);

  const content = (
    <>
      {tab === "home" ? (
        <MemberHome
          user={user}
          fees={fees}
          waitingFees={waitingFees}
          filteredActivities={filteredActivities}
          activities={activities}
          openComplaints={openComplaints}
          profile={profile}
          lokList={lokList}
          selectedLokId={selectedLokId}
          setSelectedLokId={setSelectedLokId}
          setTab={setTab}
          onOpenActivity={(a) => setOpenActivity(a)}
          onOpenComplaint={(c) => setOpenComplaint(c)}
        />
      ) : null}
      {tab === "profil" ? (
        <MemberProfil
          user={user}
          profile={profile}
          lokListAll={lokList}
          onReload={loadAll}
        />
      ) : null}
      {tab === "yuran" ? (
        <MemberYuran fees={fees} catalog={catalog} onPay={(f) => setPayFee(f)} />
      ) : null}
      {tab === "aktiviti" ? (
        <MemberAktiviti activities={filteredActivities} onOpen={(a) => setOpenActivity(a)} />
      ) : null}
      {tab === "aduan" ? (
        <MemberAduan
          user={user}
          complaints={complaints}
          onReload={loadAll}
          onOpen={(c) => setOpenComplaint(c)}
        />
      ) : null}
    </>
  );

  const sideNav = (
    <>
      <div className="row" style={{ gap: 10, marginBottom: 16 }}>
        <LogoMark size={34} />
        <div>
          <Wordmark size={15} />
          <div style={{ fontSize: 7, fontWeight: 800, letterSpacing: 1.1, color: "#98A2B3", marginTop: 2 }}>PARTI AMANAH NEGARA</div>
        </div>
      </div>
      <div className="micro mb8">MENU AHLI</div>
      <div className="col" style={{ gap: 4 }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            className={"nav-item" + (tab === t.key ? " active" : "")}
            style={tab === t.key ? undefined : { color: "#475467", background: "transparent" }}
            onClick={() => setTab(t.key)}
          >
            <span className="nav-icon" style={tab === t.key ? { background: "#F7921F", color: "#fff" } : { background: "#F2F4F7", color: "#667085" }}>{t.icon}</span>
            <span className="nav-label" style={tab === t.key ? undefined : { color: "#475467" }}>{t.label}</span>
          </button>
        ))}
      </div>
      <div style={{ borderTop: "1px solid #E9ECF2", margin: "14px 0 10px" }} />
      <button className="nav-item" style={{ background: "transparent", color: "#D92D20" }} onClick={() => ctx.logout()}>
        <span className="nav-icon" style={{ background: "#FEE4E2", color: "#D92D20" }}><LogOut size={15} /></span>
        <span className="nav-label" style={{ color: "#D92D20" }}>LOG KELUAR</span>
      </button>
      <div className="tiny faint mt12">MY AMANAH · v1.0</div>
    </>
  );

  return (
    <div className="member-app">
      <header className="member-top">
        <LogoMark size={30} />
        <div className="grow">
          <Wordmark size={14} />
          <div style={{ fontSize: 6.5, fontWeight: 800, letterSpacing: 1, color: "#98A2B3" }}>PARTI AMANAH NEGARA</div>
        </div>
        <button className="icon-btn" onClick={() => setNotiOpen(true)} aria-label="Notifikasi" style={{ position: "relative" }}>
          <Bell size={18} />
          {unreadNotifs.length > 0 ? <span className="badge">{unreadNotifs.length > 99 ? "99+" : unreadNotifs.length}</span> : null}
        </button>
        <button className="icon-btn" onClick={() => setTab("profil")} aria-label="Profil" style={{ padding: 0 }}>
          <Avatar name={user?.name} userId={user?.id} token={ctx.token} hasPhoto={!!user?.face_registered_at} size={32} useAsset />
        </button>
      </header>

      <div className="member-mobile-wrap">
        <div className="member-body">
          {loading ? <div className="card"><Loader /></div> : content}
        </div>
      </div>

      <div className="member-desktop-wrap">
        <aside className="member-desktop-side">{sideNav}</aside>
        <main className="member-desktop-main">
          {loading ? <div className="card"><Loader /></div> : content}
        </main>
      </div>

      <nav className="bottom-nav">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? "active" : ""} onClick={() => setTab(t.key)}>
            <span className="bn-ico">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>

      <Modal open={notiOpen} title="Notifikasi" sub={unreadNotifs.length > 0 ? `${unreadNotifs.length} belum dibaca` : "Semua notifikasi telah dibaca"} onClose={() => setNotiOpen(false)}>
        {notifs.length === 0 ? (
          <div className="empty" style={{ padding: 18 }}>Tiada notifikasi.</div>
        ) : (
          <div className="col" style={{ gap: 8 }}>
            {notifs.map((n) => (
              <button
                key={n.id}
                className="note"
                style={{ textAlign: "left", cursor: "pointer", opacity: n.read_at ? 0.7 : 1, border: n.read_at ? undefined : "1px solid #FDE3C4", background: n.read_at ? undefined : "#FFF9F2" }}
                onClick={() => markRead(n)}
              >
                <div className="row between" style={{ gap: 8 }}>
                  <span className="w700 ink" style={{ fontSize: 12.5 }}>{n.title}</span>
                  {!n.read_at ? <Chip tone="warning" sm>Baharu</Chip> : null}
                </div>
                <div className="small muted mt4" style={{ whiteSpace: "pre-wrap" }}>{n.note}</div>
                <div className="tiny faint mt4">{fmtDate(n.date, true)}</div>
              </button>
            ))}
          </div>
        )}
      </Modal>

      {openActivity ? <ActivityDetailModal id={Number(openActivity.id)} user={user} onClose={() => setOpenActivity(null)} /> : null}
      {openComplaint ? <ComplaintDetailModal id={Number(openComplaint.id)} user={user} onClose={() => setOpenComplaint(null)} /> : null}
      {payFee ? (
        <BayarOnlineModal
          fee={payFee}
          onClose={() => setPayFee(null)}
          onPaid={() => { setPayFee(null); loadAll(); }}
        />
      ) : null}
    </div>
  );
}

function MemberHome({
  user, fees, waitingFees, filteredActivities, openComplaints, profile, lokList, selectedLokId, setSelectedLokId, setTab, onOpenActivity, onOpenComplaint,
}: {
  user: any; fees: any[]; waitingFees: any[]; filteredActivities: any[]; activities?: any[]; openComplaints: any[];
  profile: any; lokList: any[]; selectedLokId: string; setSelectedLokId: (v: string) => void;
  setTab: (t: Tab) => void; onOpenActivity: (a: any) => void; onOpenComplaint: (c: any) => void;
}) {
  const actMob = useShowMore(filteredActivities, 3, 5);
  const aduMob = useShowMore(openComplaints, 3, 5);
  return (
    <div className="col gap16">
      <div className="member-hero-card">
        <Avatar name={user?.name} userId={user?.id} hasPhoto={!!user?.face_registered_at} size={54} ring useAsset />
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow">Selamat kembali,</div>
          <h2>{user?.name || "Ahli"}</h2>
          <div className="row wrap mt8" style={{ gap: 6 }}>
            <Chip tone="brand" sm>NO AHLI : {user?.ref_no || "-"}</Chip>
            {user?.lokaliti_type ? <Chip tone="info" sm>{user.lokaliti_type}</Chip> : null}
          </div>
        </div>
      </div>

      <div className="row wrap" style={{ gap: 8 }}>
        <Field label="Pertubuhan" style={{ flex: "1 1 240px" }}>
          <Picker
            value={selectedLokId}
            onChange={(v) => setSelectedLokId(String(v))}
            options={(lokList.length ? lokList : profile?.lokaliti ? [profile.lokaliti] : []).map((l: any) => ({ value: String(l.id), label: l.name2 || l.name, detail: l.type_name }))}
          />
        </Field>
        {profile?.lokaliti ? <Chip tone="success" sm style={{ alignSelf: "flex-end", marginBottom: 10 }}>SEMASA</Chip> : null}
      </div>
      <div className="tiny faint" style={{ marginTop: -8 }}>Senarai aktiviti 7 hari ditapis mengikut pertubuhan dipilih.</div>

      <div className="stat-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <button className="stat-tile" style={{ textAlign: "left", cursor: "pointer", border: "1px solid #E9ECF2" }} onClick={() => setTab("yuran")}>
          <span className="stat-label">YURAN TERTUNGGAK</span>
          <span className="stat-value" style={{ fontSize: 17, color: waitingFees.length ? "#B45309" : "#0E9F6E" }}>{waitingFees.length ? fmtRM(waitingFees.reduce((s, f) => s + Number(f.rm || 0), 0)) : "Tiada tunggakan"}</span>
          <span className="stat-caption">{waitingFees.length ? `${waitingFees.length} yuran menunggu` : `${fees.length} rekod`}</span>
        </button>
        <button className="stat-tile" style={{ textAlign: "left", cursor: "pointer", border: "1px solid #E9ECF2" }} onClick={() => setTab("aktiviti")}>
          <span className="stat-label">AKTIVITI SAYA</span>
          <span className="stat-value" style={{ fontSize: 17 }}>{fmtNum(filteredActivities.length)}</span>
          <span className="stat-caption">7 hari akan datang</span>
        </button>
        <button className="stat-tile" style={{ textAlign: "left", cursor: "pointer", border: "1px solid #E9ECF2" }} onClick={() => setTab("aduan")}>
          <span className="stat-label">ADUAN SAYA</span>
          <span className="stat-value" style={{ fontSize: 17 }}>{fmtNum(openComplaints.length)}</span>
          <span className="stat-caption">Dalam tindakan</span>
        </button>
      </div>

      <div className="card">
        <div className="row between">
          <div className="card-title" style={{ fontSize: 11, letterSpacing: 0.8, color: "#475467" }}>AKTIVITI 7 HARI KE HADAPAN</div>
          <button className="link blue" style={{ fontSize: 11.5, fontWeight: 700 }} onClick={() => setTab("aktiviti")}>Lihat semua</button>
        </div>
        {filteredActivities.length === 0 ? (
          <div className="empty" style={{ padding: 16 }}>Tiada aktiviti terdekat</div>
        ) : (
          <div className="col gap10 mt12">
            {actMob.visible.map((a) => (
              <ActivityCard key={a.id} a={a} onClick={() => onOpenActivity(a)} />
            ))}
            {actMob.hasMore ? <button className="show-more" onClick={actMob.open}>Papar {actMob.expanded} aktiviti terkini</button> : null}
          </div>
        )}
      </div>

      <div className="card">
        <div className="row between">
          <div className="card-title" style={{ fontSize: 11, letterSpacing: 0.8, color: "#475467" }}>ADUAN SAYA</div>
          <button className="link blue" style={{ fontSize: 11.5, fontWeight: 700 }} onClick={() => setTab("aduan")}>Lihat semua</button>
        </div>
        {openComplaints.length === 0 ? (
          <div className="empty" style={{ padding: 16 }}>Tiada aduan direkod</div>
        ) : (
          <div className="col gap10 mt12">
            {aduMob.visible.map((c) => (
              <ComplaintCard key={c.id} c={c} onClick={() => onOpenComplaint(c)} />
            ))}
            {aduMob.hasMore ? <button className="show-more" onClick={aduMob.open}>Papar {aduMob.expanded} aduan terkini</button> : null}
          </div>
        )}
      </div>
    </div>
  );
}

function ActivityCard({ a, onClick }: { a: any; onClick: () => void }) {
  const days = daysToStart(a.date_start);
  return (
    <button className="note" style={{ textAlign: "left", cursor: "pointer", width: "100%" }} onClick={onClick}>
      <div className="row between" style={{ gap: 8 }}>
        <span className="w700 ink" style={{ fontSize: 12.5 }}>{a.name}</span>
        <Chip tone={days <= 0 ? "warning" : "info"} sm>{days <= 0 ? "Hari ini" : `${days} hari lagi`}</Chip>
      </div>
      <div className="row between wrap mt8 tiny muted" style={{ gap: 8 }}>
        <span>{fmtDate(a.date_start, true)}{a.venue ? ` · ${a.venue}` : ""}</span>
        <span>{a.hadir || 0} hadir</span>
      </div>
      <div className="tiny faint mt4">{a.type_name || "-"} · {a.lokaliti_name2 || a.lokaliti_name || "-"}</div>
    </button>
  );
}

function ComplaintCard({ c, onClick }: { c: any; onClick: () => void }) {
  return (
    <button className="note" style={{ textAlign: "left", cursor: "pointer", width: "100%" }} onClick={onClick}>
      <div className="row between" style={{ gap: 8 }}>
        <span className="tiny faint w700">{c.ref_no}</span>
        <Chip tone={ADUAN_TONE[c.status] || "neutral"} sm>{ADUAN_STATUS[c.status] || c.status}</Chip>
      </div>
      <div className="w700 ink mt4" style={{ fontSize: 12.5 }}>{titleOf(c.note)}</div>
      <div className="tiny faint mt4">{daysInSystem(c.date)} hari di dalam sistem · {fmtDate(c.date)}</div>
    </button>
  );
}

function MemberProfil({ user, profile, lokListAll, onReload }: { user: any; profile: any; lokListAll: any[]; onReload: () => void }) {
  const ctx = useApp();
  const [form, setForm] = useState({ name: "", email: "", tel: "", mykad: "", address: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [tukarOpen, setTukarOpen] = useState(false);
  const [ivoter, setIvoter] = useState<any>(null);
  const [ivoterState, setIvoterState] = useState<"loading" | "ok" | "none" | "error">("loading");
  const [ivoterMsg, setIvoterMsg] = useState("");

  useEffect(() => {
    if (!user) return;
    setForm({
      name: String(user.name || ""),
      email: String(user.email || ""),
      tel: String(user.tel || ""),
      mykad: String(user.mykad || ""),
      address: String(user.address || ""),
    });
  }, [user]);

  useEffect(() => {
    if (!user?.id) return;
    setIvoterState("loading");
    api(`/profile/ivoter?user=${user.id}`, { scope: null }).then((r) => {
      if (r.ok && r.data?.record) {
        setIvoter(r.data.record);
        setIvoterState("ok");
      } else {
        const msg = String(r.error || "");
        if (r.status === 404) {
          setIvoterMsg(msg || "Rekod iVoters tidak ditemui.");
          setIvoterState(msg.toLowerCase().includes("tidak dijumpai") || msg.toLowerCase().includes("tidak ditemui") ? "none" : "error");
        } else {
          setIvoterMsg(msg || "Maklumat iVoters tidak dapat dimuatkan.");
          setIvoterState("error");
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const save = async () => {
    setBusy(true);
    setErrs({});
    const r = await api("/profile/update", { method: "POST", body: { user: user.id, ...form }, scope: null });
    setBusy(false);
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      ctx.toast(r.error || "Gagal mengemas kini profil.", "error");
      return;
    }
    ctx.toast("Profil anda telah dikemas kini.");
    if (r.data?.user) ctx.setUser(r.data.user);
    onReload();
  };

  const pending = profile?.pending;
  const cur = profile?.lokaliti;
  const activeIds = new Set<number>((profile?.lokalitis || []).map((l: any) => Number(l.id)));

  return (
    <div className="col gap16">
      <button className="btn ghost block" onClick={() => ctx.logout()}><LogOut size={15} /> LOG KELUAR</button>

      <div className="member-hero-card">
        <Avatar name={user?.name} userId={user?.id} hasPhoto={!!user?.face_registered_at} size={58} ring useAsset />
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow">PROFIL AHLI</div>
          <h2>{user?.name || "-"}</h2>
          <div className="row wrap mt8" style={{ gap: 6 }}>
            <Chip tone="brand" sm>AHLI SEJAK : {user?.date_start ? fmtDate(user.date_start) : "-"}</Chip>
            <Chip tone="info" sm>NO AHLI : {user?.ref_no || "-"}</Chip>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title" style={{ fontSize: 11, letterSpacing: 0.8, color: "#475467" }}>MAKLUMAT PROFIL</div>
        <div className="col gap14 mt12">
          <Field label="Nama penuh" error={errs.name}>
            <input className={"input" + (errs.name ? " err" : "")} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value.toUpperCase() }))} />
          </Field>
          <Field label="E-mel" error={errs.email}>
            <input className={"input" + (errs.email ? " err" : "")} value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          </Field>
          <div className="form-grid">
            <Field label="Telefon" error={errs.tel} hint="Tanpa -">
              <input className={"input" + (errs.tel ? " err" : "")} value={form.tel} onChange={(e) => setForm((f) => ({ ...f, tel: e.target.value.replace(/[^\d+]/g, "") }))} />
            </Field>
            <Field label="No. Kad Pengenalan" error={errs.mykad} hint="12 digit tanpa -">
              <input className={"input" + (errs.mykad ? " err" : "")} value={form.mykad} maxLength={12} onChange={(e) => setForm((f) => ({ ...f, mykad: e.target.value.replace(/\D/g, "") }))} />
            </Field>
          </div>
          <Field label="Alamat" error={errs.address}>
            <textarea className={"textarea" + (errs.address ? " err" : "")} style={{ minHeight: 78 }} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          </Field>
          <button className="btn block" onClick={save} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : null} Simpan Perubahan</button>
        </div>
      </div>

      <div className="card">
        <div className="row between">
          <div className="card-title" style={{ fontSize: 11, letterSpacing: 0.8, color: "#475467" }}>PERTUBUHAN SAYA</div>
          {pending ? <Chip tone="warning" sm>MENUNGGU KELULUSAN</Chip> : null}
        </div>
        <div className="note mt12">
          <div className="w700 ink">{cur ? (cur.name || "-") : "Anda belum dikaitkan dengan pertubuhan."}</div>
          {cur ? <div className="tiny faint mt4">{cur.type_name || "-"} · {cur.iso || "-"}</div> : null}
          {pending ? <div className="small mt8" style={{ color: "#B45309" }}>Permohonan tukar ke {pending.name} sedang menunggu kelulusan.</div> : null}
        </div>
        <button className="btn ghost block mt12" disabled={!!pending} onClick={() => setTukarOpen(true)}>TUKAR PERTUBUHAN</button>
      </div>

      <div className="card">
        <div className="card-title" style={{ fontSize: 11, letterSpacing: 0.8, color: "#475467" }}>MAKLUMAT iVOTERS</div>
        {ivoterState === "loading" ? (
          <div className="loader-inline mt12"><Loader2 size={15} className="spin" /> Memuatkan...</div>
        ) : ivoterState === "ok" ? (
          <div className="mt8">
            <div className="micro mt12 mb8">VOTING INFO</div>
            {[
              ["No. Siri", ivoter?.no_siri || ivoter?.serial_no || ivoter?.noSiri],
              ["No. Rumah", ivoter?.no_rumah || ivoter?.house_no || ivoter?.noRumah],
              ["No. Saluran", ivoter?.no_saluran || ivoter?.channel_no || ivoter?.noSaluran],
              ["DM", ivoter?.dm || ivoter?.dun || ivoter?.dm_name],
              ["DUN", ivoter?.dun || ivoter?.dun_name || ivoter?.dunname],
              ["Parlimen", ivoter?.parlimen || ivoter?.parliament || ivoter?.parlimen_name],
            ].map(([k, v]) => (
              <div className="kv" key={String(k)}><span className="k">{k}</span><span className="v">{(v as any) || "-"}</span></div>
            ))}
            <div className="micro mt16 mb8">LOKALITI VOTER</div>
            <div className="tiny muted">Lokaliti pengundian mengikut rekod SPR bagi MyKad anda.</div>
          </div>
        ) : ivoterState === "none" ? (
          <div className="empty" style={{ padding: 14 }}>Rekod iVoters tidak ditemui.</div>
        ) : (
          <div className="note warn mt12">{ivoterMsg || "Maklumat iVoters tidak dapat dimuatkan."}</div>
        )}
      </div>

      {tukarOpen ? (
        <TukarModal
          user={user}
          profile={profile}
          lokListAll={lokListAll}
          activeIds={activeIds}
          onClose={() => setTukarOpen(false)}
          onSaved={() => { setTukarOpen(false); onReload(); }}
        />
      ) : null}
    </div>
  );
}

function TukarModal({
  user, profile, lokListAll, activeIds, onClose, onSaved,
}: { user: any; profile: any; lokListAll: any[]; activeIds: Set<number>; onClose: () => void; onSaved: () => void }) {
  const ctx = useApp();
  const [all, setAll] = useState<any[]>(lokListAll.length ? lokListAll : []);
  const [picks, setPicks] = useState<Record<string, string>>({ NASIONAL: "", NEGERI: "", KAWASAN: "", CAWANGAN: "" });
  const [excuse, setExcuse] = useState("");
  const [password, setPassword] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api("/lokaliti", { scope: null }).then((r) => {
      if (r.ok) setAll(r.data?.lokaliti || []);
    });
  }, []);

  const byType = (type: string) =>
    all
      .filter((l) => String(l.type_name || "").toUpperCase() === type && !activeIds.has(Number(l.id)))
      .slice(0, 400)
      .map((l) => ({ value: String(l.id), label: l.name2 || l.name, detail: `${l.type_name} · ${l.ros_ref || "-"}` }));

  const chosen = Object.values(picks).filter(Boolean).map(Number);
  const save = async () => {
    setBusy(true);
    setErrs({});
    const r = await api("/profile/lokaliti", {
      method: "POST",
      body: { user: user.id, lokalitis: chosen, excuse, password },
      scope: null,
    });
    setBusy(false);
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      ctx.toast(r.error || "Sila semak maklumat pertukaran pertubuhan.", "error");
      return;
    }
    ctx.toast(`Pertukaran pertubuhan disimpan — ${Number(r.data?.inserted || chosen.length)} pertubuhan baharu ditambah.`);
    onSaved();
  };

  return (
    <Modal
      open
      title="Tukar Pertubuhan"
      sub="Pilih pertubuhan baharu pada sekurang-kurangnya satu peringkat."
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Batal</button>
          <button className="btn" onClick={save} disabled={busy || chosen.length === 0}>{busy ? <Loader2 size={15} className="spin" /> : null} Simpan Pertukaran</button>
        </>
      }
    >
      <div className="col gap14">
        <div className="note">
          <div className="w700 ink">Pertubuhan semasa</div>
          <div className="small muted mt4">{profile?.lokaliti ? `${profile.lokaliti.name} · ${profile.lokaliti.type_name || "-"}` : "Anda belum dikaitkan dengan pertubuhan."}</div>
        </div>
        {(["NASIONAL", "NEGERI", "KAWASAN", "CAWANGAN"] as const).map((lvl) => (
          <Field key={lvl} label={`Pertubuhan ${lvl} baharu`}>
            <Picker
              value={picks[lvl]}
              onChange={(v) => setPicks((p) => ({ ...p, [lvl]: String(v) }))}
              placeholder={`Pilih pertubuhan ${lvl}`}
              options={byType(lvl)}
            />
          </Field>
        ))}
        <div className="tiny faint">Pertubuhan yang berbeza daripada pertubuhan semasa akan ditambah.</div>
        <Field label="Alasan pertukaran" error={errs.excuse}>
          <textarea className={"textarea" + (errs.excuse ? " err" : "")} style={{ minHeight: 74 }} value={excuse} placeholder="Nyatakan sebab anda ingin bertukar pertubuhan" onChange={(e) => setExcuse(e.target.value)} />
        </Field>
        <Field label="Kata laluan" error={errs.password}>
          <input className={"input" + (errs.password ? " err" : "")} type="password" value={password} placeholder="Kata laluan log masuk anda" onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {errs.lokaliti ? <div className="note danger">{errs.lokaliti}</div> : null}
      </div>
    </Modal>
  );
}

function MemberYuran({ fees, catalog, onPay }: { fees: any[]; catalog: any[]; onPay: (f: any) => void }) {
  const [tab, setTab] = useState("");
  const waiting = useMemo(() => fees.filter((f) => f.status === "WAITING"), [fees]);
  const list = useMemo(() => (tab === "WAITING" ? waiting : fees), [fees, waiting, tab]);
  const plan = catalog.find((c) => String(c.iso || c.name || "").toUpperCase().includes("TAHUNAN")) || catalog[0];
  return (
    <div className="col gap16">
      <div>
        <div className="eyebrow">YURAN</div>
        <div className="h2">YURAN KEAHLIAN</div>
        <div className="small muted mt4">Semak status yuran dan buat pembayaran dalam talian.</div>
      </div>

      {plan ? (
        <div className="member-hero-card" style={{ alignItems: "flex-start" }}>
          <div className="grow">
            <div className="eyebrow">YURAN TAHUNAN</div>
            <div className="row" style={{ gap: 10, alignItems: "baseline", marginTop: 6 }}>
              <span style={{ fontSize: 26, fontWeight: 800 }}>{fmtRM(plan.rm)}</span>
              <span style={{ fontSize: 12, color: "rgba(255,255,255,0.65)" }}>Setahun</span>
            </div>
            <div className="tiny mt8" style={{ color: "rgba(255,255,255,0.65)" }}>{plan.name}</div>
          </div>
          <Receipt size={26} color="rgba(255,255,255,0.5)" />
        </div>
      ) : null}

      <div className="card flush">
        <div style={{ padding: "14px 16px 0" }}>
          <div className="card-title" style={{ fontSize: 11, letterSpacing: 0.8, color: "#475467" }}>SEJARAH PEMBAYARAN</div>
          <div className="mt12" style={{ paddingBottom: 8 }}>
            <Tabs
              tabs={[
                { key: "", label: "Semua", count: fees.length },
                { key: "WAITING", label: `Tertunggak (${waiting.length})`, count: undefined },
              ]}
              value={tab}
              onChange={setTab}
            />
          </div>
        </div>
        <div style={{ padding: "4px 16px 16px" }}>
          {list.length === 0 ? (
            <div className="empty" style={{ padding: 16 }}>
              {tab === "WAITING" ? "Tiada yuran tertunggak" : "Belum ada rekod pembayaran"}
              <div className="tiny faint mt4">{tab === "WAITING" ? "Semua rekod yuran anda telah dibayar." : "Rekod yuran anda akan dipaparkan di sini selepas pembayaran disahkan."}</div>
            </div>
          ) : (
            <div className="col" style={{ gap: 8 }}>
              {list.map((f) => (
                <div key={f.id} className="note">
                  <div className="row between" style={{ gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <div className="w700 ink" style={{ fontSize: 12.5 }}>{f.fee_name || "Yuran Keahlian"}</div>
                      <div className="tiny faint mt4">{fmtDate(f.date)}{f.method ? ` · ${METHOD_LABEL[f.method] || f.method}` : ""}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div className="w800 ink">{fmtRM(f.rm)}</div>
                      <div className="mt4">
                        {f.status === "PAID" ? <Chip tone="success" sm>Dibayar</Chip> : f.status === "WAITING" ? <Chip tone="warning" sm>Menunggu</Chip> : f.status === "HOLD" ? <Chip tone="info" sm>Ditahan</Chip> : <Chip tone="neutral" sm>Belum Bayar</Chip>}
                      </div>
                    </div>
                  </div>
                  {f.status === "WAITING" ? (
                    <button className="btn sm block mt12" onClick={() => onPay(f)}><Wallet size={13} /> Bayar yuran</button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function BayarOnlineModal({ fee, onClose, onPaid }: { fee: any; onClose: () => void; onPaid: () => void }) {
  const ctx = useApp();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setErr(null);
    const r = await api("/user_fees/pay-online", { method: "POST", body: { fee: fee.id }, scope: null });
    setBusy(false);
    if (!r.ok) {
      setErr(r.error || "Gagal memulakan pembayaran ToyyibPay. Sila cuba lagi.");
      return;
    }
    const url = r.data?.payment_url;
    if (url) {
      window.open(url, "_blank");
      ctx.toast("Status bayaran " + (fee.fee_name || "yuran") + " dikemas kini.");
    }
    onPaid();
  };
  return (
    <Modal
      open
      title="Bayaran Online"
      sub="Pembayaran ToyyibPay"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose} disabled={busy}>Kembali</button>
          <button className="btn" onClick={go} disabled={busy}>
            {busy ? <Loader2 size={15} className="spin" /> : null} Teruskan ke ToyyibPay
          </button>
        </>
      }
    >
      <div className="col gap14">
        {busy ? <div className="note info">Menyediakan gerbang pembayaran ToyyibPay...</div> : null}
        {err ? <div className="note danger">{err}</div> : null}
        <div className="note">
          <div className="w700 ink">{fee.fee_name || "Yuran Keahlian"}</div>
          <div className="row between mt8">
            <span className="small muted">Jumlah</span>
            <span className="h3 ink">{fmtRM(fee.rm)}</span>
          </div>
        </div>
        <div className="tiny faint">Anda akan dibawa ke halaman pembayaran ToyyibPay (FPX). Status yuran dikemas kini secara automatik selepas pembayaran berjaya.</div>
      </div>
    </Modal>
  );
}

function MemberAktiviti({ activities, onOpen }: { activities: any[]; onOpen: (a: any) => void }) {
  return (
    <div className="col gap16">
      <div>
        <div className="eyebrow">AKTIVITI</div>
        <div className="h2">Aktiviti Saya</div>
        <div className="small muted mt4">Senarai aktiviti 7 hari akan datang bagi pertubuhan anda.</div>
      </div>
      {activities.length === 0 ? (
        <div className="card"><div className="empty">Tiada aktiviti terdekat</div></div>
      ) : (
        <div className="col gap10">
          {activities.map((a) => (
            <div key={a.id} className="card" style={{ padding: 14 }}>
              <ActivityCard a={a} onClick={() => onOpen(a)} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MemberAduan({ user, complaints, onReload, onOpen }: { user: any; complaints: any[]; onReload: () => void; onOpen: (c: any) => void }) {
  const [tab, setTab] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const active = useMemo(() => complaints.filter((c) => c.status !== "COMPLETED"), [complaints]);
  const list = useMemo(() => (tab === "ON PROGRESS" ? complaints.filter((c) => c.status === "ON PROGRESS") : complaints), [complaints, tab]);
  return (
    <div className="col gap16">
      <div className="row between wrap">
        <div>
          <div className="eyebrow">ADUAN</div>
          <div className="h2">Aduan Saya</div>
          <div className="small muted mt4">Hantar dan pantau status aduan anda kepada urus setia.</div>
        </div>
        <button className="btn sm" onClick={() => setNewOpen(true)}><MessageSquarePlus size={14} /> Aduan Baharu</button>
      </div>
      <div className="card flush">
        <div style={{ padding: "14px 16px 0" }}>
          <div className="mt4" style={{ paddingBottom: 10 }}>
            <Tabs
              tabs={[
                { key: "", label: "Semua", count: complaints.length },
                { key: "ON PROGRESS", label: "Dalam Tindakan", count: active.filter((c) => c.status === "ON PROGRESS").length },
              ]}
              value={tab}
              onChange={setTab}
            />
          </div>
        </div>
        <div style={{ padding: "4px 16px 16px" }}>
          {list.length === 0 ? (
            <div className="empty">
              {tab === "ON PROGRESS" ? "Tiada aduan dalam tindakan" : "Tiada aduan direkod"}
              <div className="tiny faint mt4">{tab === "ON PROGRESS" ? "Aduan yang telah selesai tidak dipaparkan di bawah tapisan ini." : "Aduan yang anda hantar akan dipaparkan di sini."}</div>
            </div>
          ) : (
            <div className="col" style={{ gap: 8 }}>
              {list.map((c) => (
                <ComplaintCard key={c.id} c={c} onClick={() => onOpen(c)} />
              ))}
            </div>
          )}
        </div>
      </div>
      {newOpen ? <AduanBaruModal user={user} onClose={() => setNewOpen(false)} onSaved={() => { setNewOpen(false); onReload(); }} /> : null}
    </div>
  );
}

function AduanBaruModal({ user, onClose, onSaved }: { user: any; onClose: () => void; onSaved: () => void }) {
  const ctx = useApp();
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [type, setType] = useState("TERBUKA");
  const [urgency, setUrgency] = useState("NORMAL");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setErrs({});
    const r = await api("/complaint/save", {
      method: "POST",
      body: { user: user.id, title, description: desc, type, urgency },
      scope: null,
    });
    setBusy(false);
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      ctx.toast(r.error || "Gagal menghantar aduan.", "error");
      return;
    }
    ctx.toast("Aduan dihantar dan akan ditugaskan kepada urus setia.");
    onSaved();
  };
  return (
    <Modal
      open
      title="Aduan Baharu"
      sub="Aduan akan didaftarkan atas nama anda."
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Batal</button>
          <button className="btn" onClick={save} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : null} Hantar Aduan</button>
        </>
      }
    >
      <div className="col gap14">
        <Field label="Tajuk aduan" error={errs.title}>
          <input className={"input" + (errs.title ? " err" : "")} value={title} placeholder="Ringkasan ringkas aduan" onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Kategori">
          <div className="row wrap">
            {Object.keys(TYPE_LABEL).map((k) => (
              <button key={k} type="button" className={"tag-tab" + (type === k ? " active" : "")} onClick={() => setType(k)}>{TYPE_LABEL[k]}</button>
            ))}
          </div>
        </Field>
        <Field label="Keutamaan">
          <div className="row wrap">
            {Object.keys(URG_LABEL).map((k) => (
              <button key={k} type="button" className={"tag-tab" + (urgency === k ? " active" : "")} onClick={() => setUrgency(k)}>{URG_LABEL[k]}</button>
            ))}
          </div>
        </Field>
        <Field label="Butiran aduan" error={errs.description}>
          <textarea className={"textarea" + (errs.description ? " err" : "")} style={{ minHeight: 96 }} value={desc} placeholder="Terangkan isu dengan jelas..." onChange={(e) => setDesc(e.target.value)} />
        </Field>
        <div className="tiny faint">Urus setia akan menghubungi anda dalam tempoh 3 hari bekerja.</div>
      </div>
    </Modal>
  );
}

function ActivityDetailModal({ id, user, onClose }: { id: number; user: any; onClose: () => void }) {
  const ctx = useApp();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api(`/activity?id=${id}&user=${user?.id || 0}`, { scope: null }).then((r) => {
      if (r.ok) setData(r.data?.activity || null);
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const a = data;
  return (
    <Modal open title={a ? a.name : "Aktiviti"} sub={a ? `${a.type_name || ""} · ${a.ref_no || ""}` : ""} onClose={onClose} size="wide">
      {loading && !a ? (
        <Loader />
      ) : a ? (
        <div className="col gap14">
          <div className="activity-banner" style={{ height: 170, borderRadius: 16, margin: 0 }}>
            <img src={a.photo ? `${API}/upload/activity/${encodeURIComponent(a.photo)}?token=${encodeURIComponent(ctx.token || "")}` : "/images/aktiviti_default_banner.jpg"} alt="" onError={(e) => { (e.currentTarget as HTMLImageElement).src = "/images/aktiviti_default_banner.jpg"; }} />
            <div className="shade" />
            <div className="cap">
              <div className="row wrap" style={{ gap: 6 }}>
                <Chip tone="brand" sm>{a.type_name || "AKTIVITI"}</Chip>
                <Chip tone={a.attended ? "success" : "info"} sm>{a.attended ? "Anda direkod hadir" : a.status || "-"}</Chip>
              </div>
              <h1 style={{ fontSize: 19 }}>{a.name}</h1>
            </div>
          </div>
          <div>
            <div className="kv"><span className="k">Tarikh &amp; masa</span><span className="v">{fmtDate(a.date_start, true)}{a.date_end ? ` – ${fmtDate(a.date_end, true)}` : ""}</span></div>
            <div className="kv"><span className="k">Tempat</span><span className="v">{a.venue || "Akan dimaklumkan"}</span></div>
            <div className="kv"><span className="k">Pertubuhan</span><span className="v">{a.lokaliti_name2 || a.lokaliti_name || "-"}</span></div>
            <div className="kv"><span className="k">Yuran</span><span className="v">{Number(a.fees || 0) > 0 ? fmtRM(a.fees) : "Percuma"}</span></div>
            <div className="kv"><span className="k">Kehadiran</span><span className="v">{a.hadir || 0} ahli direkod hadir</span></div>
          </div>
          {a.gmap ? (
            <a className="btn ghost sm" href={a.gmap} target="_blank" rel="noreferrer" style={{ width: "fit-content" }}>Buka di Google Maps</a>
          ) : null}
        </div>
      ) : (
        <div className="empty">Aktiviti tidak ditemui.</div>
      )}
    </Modal>
  );
}

function ComplaintDetailModal({ id, user, onClose }: { id: number; user: any; onClose: () => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api(`/complaint?id=${id}&user=${user?.id || 0}`, { scope: null }).then((r) => {
      if (r.ok) setData(r.data);
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const c = data?.complaint;
  const replies = data?.replies || [];
  return (
    <Modal open title={c ? c.ref_no : "Aduan"} sub="Butiran aduan" onClose={onClose} size="wide">
      {loading && !c ? (
        <Loader />
      ) : c ? (
        <div className="col gap14">
          <div className="row wrap" style={{ gap: 6 }}>
            <Chip tone={ADUAN_TONE[c.status] || "neutral"} sm>{ADUAN_STATUS[c.status] || c.status}</Chip>
            <Chip tone="neutral" sm dot={false}>{TYPE_LABEL[c.type] || c.type}</Chip>
          </div>
          <div className="h3">{titleOf(c.note)}</div>
          <div className="tiny faint">{fmtDate(c.date, true)} · {daysInSystem(c.date)} hari di dalam sistem</div>
          {bodyOf(c.note) ? <div className="note" style={{ whiteSpace: "pre-wrap" }}>{bodyOf(c.note)}</div> : null}
          <div>
            <div className="micro mb8">TINDAKAN &amp; BALASAN</div>
            {replies.length === 0 ? (
              <div className="empty" style={{ padding: 14 }}>Belum ada balasan.</div>
            ) : (
              <div className="col" style={{ gap: 8 }}>
                {replies.map((r: any) => (
                  <div key={r.id} className="note">
                    <div style={{ whiteSpace: "pre-wrap" }}>{r.note}</div>
                    <div className="tiny faint mt4">{r.user || "Sistem"} · {fmtDate(r.date, true)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button className="btn ghost" onClick={onClose}>Tutup</button>
          </div>
        </div>
      ) : (
        <div className="empty">Aduan tidak ditemui.</div>
      )}
    </Modal>
  );
}
