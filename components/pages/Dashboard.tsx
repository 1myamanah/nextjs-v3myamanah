"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, FileText, UserPlus, CalendarDays, ClipboardList, Loader2 } from "lucide-react";
import { api, fmtDate, fmtNum, isManagement } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Chip, Empty, Tabs } from "../ui";
import { exportTablePdf } from "@/lib/pdf";

const MONTHS = ["JANUARI", "FEBRUARI", "MAC", "APRIL", "MEI", "JUN", "JULAI", "OGOS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DISEMBER"];
const MONTHS_SHORT = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"];

function todayStr(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function DashboardPage() {
  const ctx = useApp();
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [acts, setActs] = useState<any[]>([]);
  const [tab, setTab] = useState<"MESYUARAT" | "AKTIVITI">("MESYUARAT");
  const [loading, setLoading] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      const [s, u, a] = await Promise.all([
        api("/stats"),
        api("/users?per_page=1&limit=1"),
        api(`/activities?start=${todayStr(0)}&end=${todayStr(7)}`),
      ]);
      if (!alive) return;
      if (s.ok) setStats(s.data);
      if (u.ok && u.data?.counts) setCounts(u.data.counts);
      if (a.ok) setActs(a.data?.activities || []);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [ctx.scope?.id]);

  const now = new Date();
  const year = now.getFullYear();
  const mgmt = isManagement(ctx.user);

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
        `Disediakan untuk ${ctx.user?.name || ""} · Skop: ${ctx.scope?.name || "Semua"}`
      );
      ctx.toast("Laporan bulanan dimuat turun.");
    } catch {
      ctx.toast("Gagal menjana laporan PDF.", "error");
    }
    setPdfBusy(false);
  };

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
              ? "Pantau keahlian, pertubuhan dan aktiviti dalam skop anda. Semua data dikemas kini secara langsung daripada pangkalan data."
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
      ) : (
        <div className="cols-8-4">
          <div className="col gap18">
            <div className="card">
              <div className="card-head flush">
                <div>
                  <div className="card-title">Ringkasan Keseluruhan</div>
                  <div className="card-sub">Angka utama bagi skop {ctx.scope?.name || "semua pertubuhan"}</div>
                </div>
                <button className="link" onClick={() => router.push("/keahlian?status=WAITING")}>
                  Lihat permohonan <ArrowRight size={12} style={{ verticalAlign: -1 }} />
                </button>
              </div>
              <div className="stat-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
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

            <div className="card">
              <div className="card-head flush">
                <div>
                  <div className="card-title">Kegiatan 7 Hari Ke Depan</div>
                  <div className="card-sub">Mesin dan aktiviti dalam skop anda</div>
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

            <div className="card" style={{ background: "#FFF9F2", borderColor: "#FDE3C4" }}>
              <div className="row" style={{ gap: 10 }}>
                <span style={{ width: 36, height: 36, borderRadius: 11, background: "#FFF3E2", color: "#E1710E", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <ClipboardList size={17} />
                </span>
                <div className="grow">
                  <div className="h3">Tindakan Pantas</div>
                  <div className="tiny muted">Akses cepat modul pengurusan.</div>
                </div>
              </div>
              <div className="row wrap mt12">
                <button className="btn soft sm" onClick={() => router.push("/pertubuhan")}>Pertubuhan</button>
                <button className="btn soft sm" onClick={() => router.push("/yuran")}>Yuran</button>
                <button className="btn soft sm" onClick={() => router.push("/aduan")}>Aduan</button>
                {ctx.user?.type === "ADMIN" ? (
                  <button className="btn soft sm" onClick={() => router.push("/sistem")}>Tetapan Sistem</button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
