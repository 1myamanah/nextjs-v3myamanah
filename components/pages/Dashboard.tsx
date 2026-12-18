"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, FileText, UserPlus, CalendarDays, Loader2 } from "lucide-react";
import { api, fmtDate, fmtNum, fmtRM, isAhli, isManagement } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Chip, Empty, Loader, Modal, Tabs, useShowMore } from "../ui";
import { exportTablePdf } from "@/lib/pdf";

const MONTHS = ["JANUARI", "FEBRUARI", "MAC", "APRIL", "MEI", "JUN", "JULAI", "OGOS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DISEMBER"];
const MONTHS_SHORT = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"];

const ADUAN_STATUS: Record<string, string> = { NEW: "Baharu", "ON PROGRESS": "Dalam Tindakan", COMPLETED: "Selesai", HOLD: "Ditahan" };
const ADUAN_TONE: Record<string, string> = { NEW: "warning", "ON PROGRESS": "info", COMPLETED: "success", HOLD: "neutral" };
const ADUAN_TAB_KEYS = ["NEW", "ON PROGRESS", "COMPLETED"];
const ADUAN_TYPE: Record<string, string> = { TERBUKA: "Terbuka", SYSTEM: "Sistem", DISPLIN: "Disiplin", ORGANISASI: "Organisasi" };

function todayStr(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function daysInSystem(s: string) {
  const d = new Date(String(s || "").replace(" ", "T"));
  if (isNaN(d.getTime())) return 0;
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

function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 859px)");
    const on = () => setMobile(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return mobile;
}

export function DashboardPage() {
  const ctx = useApp();
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [acts, setActs] = useState<any[]>([]);
  const [fees, setFees] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [aduanTab, setAduanTab] = useState("");
  const [openComplaint, setOpenComplaint] = useState<any>(null);
  const [tab, setTab] = useState<"MESYUARAT" | "AKTIVITI">("MESYUARAT");
  const [loading, setLoading] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);
  const isMobile = useIsMobile();
  const ahli = isAhli(ctx.user);
  const memberMobile = ahli && isMobile;

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      const uid = Number(ctx.user?.id || 0);
      const isAhliUser = isAhli(ctx.user);
      const [s, u, a, f, c] = await Promise.all([
        api("/stats"),
        api("/users?per_page=1&limit=1"),
        api(`/activities?start=${todayStr(0)}&end=${todayStr(7)}`),
        isAhliUser && uid ? api(`/user_fees?user=${uid}`, { scope: null }) : Promise.resolve({ ok: false, data: null as any }),
        isAhliUser && uid ? api(`/complaints?user=${uid}&limit=200`, { scope: null }) : Promise.resolve({ ok: false, data: null as any }),
      ]);
      if (!alive) return;
      if (s.ok) setStats(s.data);
      if (u.ok && u.data?.counts) setCounts(u.data.counts);
      if (a.ok) setActs(a.data?.activities || []);
      if (f.ok) setFees(f.data?.fees || []);
      if (c.ok) setComplaints(c.data?.complaints || []);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.scope?.id, ctx.user?.id]);

  const now = new Date();
  const year = now.getFullYear();
  const mgmt = isManagement(ctx.user);

  const waitingFees = useMemo(() => fees.filter((f) => String(f.status || "").toUpperCase() === "WAITING"), [fees]);
  const waitingTotal = waitingFees.reduce((s, f) => s + Number(f.rm || 0), 0);
  const myComplaints = useMemo(() => complaints.filter((c) => String(c.status || "").toUpperCase() !== "HOLD"), [complaints]);
  const openAduan = myComplaints.filter((c) => String(c.status || "").toUpperCase() !== "COMPLETED").length;
  const mesyuaratCount = acts.filter((a) => String(a.type_group || "").toUpperCase() === "MESYUARAT").length;
  const aktivitiCount = acts.length - mesyuaratCount;

  const report = stats?.member_report || { year, new: Array(12).fill(0), existing: Array(12).fill(0) };
  const maxMonth = useMemo(() => {
    let m = 1;
    for (let i = 0; i < 12; i++) m = Math.max(m, Number(report.new?.[i] || 0) + Number(report.existing?.[i] || 0));
    return m;
  }, [report]);

  const demo = stats?.demographics || { total: 0, gender: {}, age: {} };
  const genderRows = [
    { label: "LELAKI", v: Number(demo.gender?.LELAKI || 0), color: "#2E90FA" },
    { label: "PEREMPUAN", v: Number(demo.gender?.PEREMPUAN || 0), color: "#F63D68" },
  ];
  const ageKeys = ["18-25", "26-40", "41-60", "61+"];
  const ageRows = ageKeys.map((k, i) => ({
    label: k,
    v: Number(demo.age?.[k] || 0),
    color: ["#2E90FA", "#7A5AF8", "#F7921F", "#0E9F6E"][i],
  }));

  const tiles = [
    {
      label: "PERTUBUHAN DALAM KAWALAN",
      value: fmtNum(stats?.pertubuhan?.total ?? stats?.lokaliti?.total ?? 0),
      caption: "Pertubuhan berdaftar ROS",
      href: "/pertubuhan",
    },
    {
      label: "AHLI BERDAFTAR",
      value: fmtNum(stats?.members?.registered ?? 0),
      caption: "Ahli aktif keseluruhan",
      href: "/keahlian",
    },
    {
      label: `AKTIVITI ${stats?.aktiviti?.year || year}`,
      value: fmtNum(stats?.aktiviti?.total ?? 0),
      caption: "Program dan mesyuarat",
      href: "/aktiviti",
    },
    {
      label: "TUNGGU LULUS KEAHLIAN",
      value: fmtNum(counts.WAITING ?? 0),
      caption: "Permohonan keahlian baharu",
      href: "/keahlian?status=WAITING",
      tone: "warning",
    },
    {
      label: "TUNGGU LULUS TUKAR PERTUBUHAN",
      value: fmtNum(counts.TRANSFER ?? 0),
      caption: "Permohonan tukar pertubuhan",
      href: "/keahlian?status=TRANSFER",
      tone: "violet",
    },
    {
      label: "TUNGGU LULUS BERHENTI KEAHLIAN",
      value: fmtNum(counts.BERHENTI ?? 0),
      caption: "Permohonan berhenti keahlian",
      href: "/keahlian?status=BERHENTI",
      tone: "danger",
    },
  ];

  const filteredActs = acts.filter((a) => {
    const g = String(a.type_group || "").toUpperCase();
    return tab === "MESYUARAT" ? g === "MESYUARAT" : g !== "MESYUARAT";
  });

  const exportMonthly = async () => {
    setPdfBusy(true);
    try {
      const rows = tiles.map((t) => [t.label, t.value, t.caption]);
      await exportTablePdf(
        `Laporan Bulanan — ${MONTHS[now.getMonth()]} ${year}`,
        ["Petunjuk", "Nilai", "Keterangan"],
        rows,
        `laporan-bulanan-${year}-${String(now.getMonth() + 1).padStart(2, "0")}.pdf`,
        `Disediakan untuk ${ctx.user?.name || ""} · Pertubuhan: ${ctx.scope?.name || "Semua"}`
      );
      ctx.toast("Laporan bulanan dimuat turun.");
    } catch {
      ctx.toast("Gagal menjana laporan PDF.", "error");
    }
    setPdfBusy(false);
  };

  const kegiatanCard = (
    <div className="card">
      <div className="card-head flush">
        <div>
          <div className="card-title">Kegiatan 7 Hari Ke Depan</div>
          <div className="card-sub">Mesin dan aktiviti dalam pertubuhan anda</div>
        </div>
      </div>
      <Tabs
        tabs={[
          { key: "MESYUARAT", label: "Mesyuarat" },
          { key: "AKTIVITI", label: "Aktiviti" },
        ]}
        value={tab}
        onChange={(k) => setTab(k as any)}
      />
      <div className="mt12">
        {filteredActs.length === 0 ? (
          <Empty title="Tiada kegiatan dijadualkan" sub="Tiada rekod dalam tempoh 7 hari akan datang." />
        ) : (
          filteredActs.slice(0, 6).map((a) => (
            <button
              key={a.id}
              onClick={() => router.push(`/aktiviti/detail?id=${a.id}`)}
              className="row top"
              style={{ width: "100%", textAlign: "left", border: 0, background: "transparent", padding: "10px 0", borderBottom: "1px solid #E9ECF2", gap: 11 }}
            >
              <span style={{ width: 38, height: 38, borderRadius: 11, background: "#FFF3E2", color: "#E1710E", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
                <CalendarDays size={16} />
              </span>
              <span className="grow">
                <span className="ellipsis" style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#0D1526" }}>{a.name || a.title}</span>
                <span className="tiny faint">{fmtDate(a.date_start, true)} · {a.venue || "Akan dimaklumkan"}</span>
              </span>
              <Chip tone="brand" sm>{a.type_name || (tab === "MESYUARAT" ? "MESYUARAT" : "AKTIVITI")}</Chip>
            </button>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="col gap18">
      <div className="dash-hero">
        <img className="bg" src="/images/dash_hero.png" alt="" />
        <div className="dash-hero-inner">
          <div className="eyebrow">
            PAPAN PEMUKA · {MONTHS[now.getMonth()]} {year}
          </div>
          <h2>Selamat kembali, {ctx.user?.name || ""}.</h2>
          <p>
            {mgmt
              ? "Pantau keahlian, pertubuhan dan aktiviti dalam pertubuhan anda. Semua data dikemas kini secara langsung daripada pangkalan data."
              : "Pantau maklumat keahlian dan aktiviti anda."}
          </p>
        </div>
        <div className="row wrap hide-860" style={{ position: "relative" }}>
          <button className="btn" onClick={() => router.push("/keahlian/baru")}>
            <UserPlus size={15} /> Daftar Ahli
          </button>
          <button className="btn ghost" style={{ background: "rgba(255,255,255,0.12)", borderColor: "rgba(255,255,255,0.22)", color: "#fff" }} onClick={exportMonthly} disabled={pdfBusy}>
            {pdfBusy ? <Loader2 size={15} className="spin" /> : <FileText size={15} />} Laporan Bulanan
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card"><div className="loader-inline"><Loader2 size={18} className="spin" /> Memuatkan ringkasan...</div></div>
      ) : memberMobile ? (
        <>
          <div className="card">
            <div className="card-head flush">
              <div>
                <div className="card-title">TINDAKAN SAYA</div>
                <div className="card-sub">Ringkasan yuran, aktiviti dan aduan anda</div>
              </div>
            </div>
            <div className="stat-grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
              <div className="stat-tile">
                <span className="stat-label">YURAN TERTUNGGAK</span>
                <span className="stat-value" style={{ fontSize: waitingFees.length ? 18 : 13.5, color: waitingFees.length ? "#B45309" : "#0E9F6E" }}>
                  {waitingFees.length ? fmtRM(waitingTotal) : "Tiada tunggakan"}
                </span>
                <span className="stat-caption">{waitingFees.length ? `${waitingFees.length} yuran menunggu` : `${fees.length} rekod`}</span>
              </div>
              <button className="stat-tile clickable" onClick={() => router.push("/aktiviti")}>
                <span className="stat-label">AKTIVITI SAYA</span>
                <span className="stat-value" style={{ fontSize: 19 }}>{fmtNum(aktivitiCount)}</span>
                <span className="stat-caption">7 hari akan datang</span>
              </button>
              <button className="stat-tile clickable" onClick={() => router.push("/mesyuarat")}>
                <span className="stat-label">MESYUARAT SAYA</span>
                <span className="stat-value" style={{ fontSize: 19 }}>{fmtNum(mesyuaratCount)}</span>
                <span className="stat-caption">7 hari akan datang</span>
              </button>
              <button className="stat-tile clickable" onClick={() => router.push("/aduan")}>
                <span className="stat-label">ADUAN SAYA</span>
                <span className="stat-value" style={{ fontSize: 19 }}>{fmtNum(openAduan)}</span>
                <span className="stat-caption">Dalam tindakan</span>
              </button>
            </div>
          </div>

          {kegiatanCard}

          <AduanSayaCard key={aduanTab} complaints={myComplaints} tab={aduanTab} onTab={setAduanTab} onOpen={setOpenComplaint} />
        </>
      ) : (
        <div className="cols-8-4">
          <div className="col gap18">
            <div className="card">
              <div className="card-head flush">
                <div>
                  <div className="card-title">Ringkasan Keseluruhan</div>
                  <div className="card-sub">Angka utama bagi pertubuhan {ctx.scope?.name || "semua pertubuhan"}</div>
                </div>
                <button className="link" onClick={() => router.push("/keahlian?status=WAITING")}>
                  Lihat permohonan <ArrowRight size={12} style={{ verticalAlign: -1 }} />
                </button>
              </div>
              <div className="stat-grid cols-6">
                {tiles.map((t) => (
                  <button key={t.label} className="stat-tile clickable" onClick={() => router.push(t.href)}>
                    <span className="stat-label">{t.label}</span>
                    <span className="stat-value">{t.value}</span>
                    <span className="stat-caption">{t.caption}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="card-head flush">
                <div>
                  <div className="card-title">Laporan Keahlian {report.year || year}</div>
                  <div className="card-sub">Ahli baharu berbanding ahli sedia ada mengikut bulan</div>
                </div>
                <div className="row small muted" style={{ gap: 14 }}>
                  <span className="row" style={{ gap: 6 }}>
                    <span style={{ width: 9, height: 9, borderRadius: 3, background: "#2E90FA" }} /> Ahli Sedia Ada
                  </span>
                  <span className="row" style={{ gap: 6 }}>
                    <span style={{ width: 9, height: 9, borderRadius: 3, background: "#F7921F" }} /> Ahli Baru
                  </span>
                </div>
              </div>
              <div className="chart-bars">
                {MONTHS_SHORT.map((m, i) => {
                  const nw = Number(report.new?.[i] || 0);
                  const ex = Number(report.existing?.[i] || 0);
                  const tot = nw + ex;
                  const hTot = Math.max(tot > 0 ? 6 : 0, Math.round((tot / maxMonth) * 100));
                  const hNew = tot > 0 ? Math.max(nw > 0 ? 4 : 0, Math.round((nw / tot) * hTot)) : 0;
                  const hOld = Math.max(0, hTot - hNew);
                  return (
                    <div className="chart-col" key={m} title={`${m}: ${fmtNum(tot)} ahli (${fmtNum(nw)} baharu)`}>
                      <div className="chart-stack">
                        {hNew > 0 ? <div className="chart-bar-new" style={{ height: `${(hNew / Math.max(1, hTot)) * 100}%` }} /> : null}
                        {hOld > 0 ? <div className="chart-bar-old" style={{ height: `${(hOld / Math.max(1, hTot)) * 100}%`, marginTop: 0 }} /> : null}
                      </div>
                      <div className="chart-month">{m}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="col gap18">
            <div className="card">
              <div className="card-head flush">
                <div>
                  <div className="card-title">Demografi Ahli</div>
                  <div className="card-sub">{fmtNum(demo.total)} ahli aktif</div>
                </div>
              </div>
              <div className="micro" style={{ marginBottom: 8 }}>JANTINA</div>
              <div className="demo-bars">
                {genderRows.map((g) => (
                  <div className="demo-bar-row" key={g.label}>
                    <span className="lbl">{g.label}</span>
                    <div className="demo-track">
                      <div className="demo-fill" style={{ width: `${Math.round((g.v / Math.max(1, demo.total)) * 100)}%`, background: g.color }} />
                    </div>
                    <span className="val">{fmtNum(g.v)}</span>
                  </div>
                ))}
              </div>
              <div className="micro" style={{ margin: "16px 0 8px" }}>UMUR</div>
              <div className="demo-bars">
                {ageRows.map((g) => (
                  <div className="demo-bar-row" key={g.label}>
                    <span className="lbl">{g.label}</span>
                    <div className="demo-track">
                      <div className="demo-fill" style={{ width: `${Math.round((g.v / Math.max(1, demo.total)) * 100)}%`, background: g.color }} />
                    </div>
                    <span className="val">{fmtNum(g.v)}</span>
                  </div>
                ))}
              </div>
            </div>

            {kegiatanCard}
          </div>
        </div>
      )}

      {openComplaint ? (
        <ComplaintDetailModal id={Number(openComplaint.id)} userId={Number(ctx.user?.id || 0)} onClose={() => setOpenComplaint(null)} />
      ) : null}
    </div>
  );
}

function AduanSayaCard({
  complaints,
  tab,
  onTab,
  onOpen,
}: {
  complaints: any[];
  tab: string;
  onTab: (k: string) => void;
  onOpen: (c: any) => void;
}) {
  const rows = tab ? complaints.filter((c) => String(c.status || "").toUpperCase() === tab) : complaints;
  const mob = useShowMore(rows, 3, 5);
  const tabs = [
    { key: "", label: "Semua", count: complaints.length },
    ...ADUAN_TAB_KEYS.map((k) => ({
      key: k,
      label: ADUAN_STATUS[k],
      count: complaints.filter((c) => String(c.status || "").toUpperCase() === k).length,
    })),
  ];
  return (
    <div className="card">
      <div className="card-head flush">
        <div>
          <div className="card-title">ADUAN SAYA</div>
          <div className="card-sub">{fmtNum(complaints.length)} aduan direkod</div>
        </div>
      </div>
      <Tabs tabs={tabs} value={tab} onChange={onTab} />
      <div className="mt12">
        {rows.length === 0 ? (
          <Empty title="Tiada aduan" sub="Tiada aduan sepadan dengan penapis." />
        ) : (
          <div className="col gap10">
            {mob.visible.map((c) => (
              <button key={c.id} className="note" style={{ textAlign: "left", cursor: "pointer", width: "100%" }} onClick={() => onOpen(c)}>
                <div className="row between" style={{ gap: 8 }}>
                  <span className="tiny faint w700">{c.ref_no}</span>
                  <Chip tone={ADUAN_TONE[c.status] || "neutral"} sm>{ADUAN_STATUS[c.status] || c.status}</Chip>
                </div>
                <div className="w700 ink mt4" style={{ fontSize: 12.5 }}>{titleOf(c.note)}</div>
                <div className="tiny faint mt4">{daysInSystem(c.date)} hari di dalam sistem · {fmtDate(c.date)}</div>
              </button>
            ))}
            {mob.hasMore ? <button className="show-more" onClick={mob.open}>Papar {mob.expanded} aduan terkini</button> : null}
          </div>
        )}
      </div>
    </div>
  );
}

function ComplaintDetailModal({ id, userId, onClose }: { id: number; userId: number; onClose: () => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api(`/complaint?id=${id}&user=${userId}`, { scope: null }).then((r) => {
      if (r.ok) setData(r.data);
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, userId]);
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
            <Chip tone="neutral" sm dot={false}>{ADUAN_TYPE[c.type] || c.type}</Chip>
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
