"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ExternalLink, Link2Off, Loader2, LogIn, MapPin, Users, Wallet } from "lucide-react";
import { API, api, fmtDate, fmtRM, getQueryParam } from "@/lib/client";
import { Chip, Wordmark } from "../ui";

const STATUS_LABEL: Record<string, string> = { WAITING: "Menunggu", "ON PROGRESS": "Sedang Berjalan", DONE: "Selesai" };
const STATUS_TONE: Record<string, string> = { DONE: "success", "ON PROGRESS": "info", WAITING: "warning" };

function daysToStart(s: string) {
  const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

export function PublicActivityPage({ refNo }: { refNo?: string }) {
  const router = useRouter();
  const [ref, setRef] = useState(refNo || "");
  const [activity, setActivity] = useState<any>(null);
  const [project, setProject] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let pathRef = "";
    if (!refNo && typeof window !== "undefined") {
      const m = window.location.pathname.match(/^\/([A-Za-z0-9]{2,24})\/([A-Za-z0-9]{4,32})\/?$/);
      if (m) pathRef = `${m[1]}/${m[2]}`;
    }
    const rf = refNo || getQueryParam("ref").trim() || pathRef;
    setRef(rf);
    if (!rf) {
      setError("Pautan tidak ditemui.");
      setLoading(false);
      return;
    }
    let cancelled = false;
    Promise.all([
      api(`/activity/public?ref=${encodeURIComponent(rf)}`, { scope: null, token: "" }),
      api("/project", { scope: null, token: "" }),
    ]).then(([a, p]) => {
      if (cancelled) return;
      if (a.ok && a.data?.activity) setActivity(a.data.activity);
      else setError(a.error || "Tidak dapat memuatkan maklumat aktiviti. Sila cuba lagi.");
      if (p.ok && p.data?.project) setProject(p.data.project);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [refNo]);

  const goPortal = useCallback(() => router.push("/"), [router]);

  const header = (
    <div className="row between" style={{ gap: 10 }}>
      <Wordmark size={16} />
      <button className="btn ghost sm" onClick={goPortal}>Log Masuk</button>
    </div>
  );

  if (loading) {
    return (
      <div className="public-page">
        <div className="public-wide">
          {header}
          <div className="col" style={{ alignItems: "center", padding: "100px 0" }}>
            <Loader2 size={28} className="spin" color="#E1710E" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !activity) {
    return (
      <div className="public-page">
        <div className="public-wide col gap16">
          {header}
          <div className="public-card">
            <div className="public-card-body">
              <div style={{ width: 52, height: 52, borderRadius: 14, background: "#FEE4E2", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Link2Off size={26} color="#D92D20" />
              </div>
              <div className="h2 mt16" style={{ fontSize: 24 }}>Pautan tidak ditemui</div>
              <div className="small muted mt8">{error || "Aktiviti tidak ditemui."}</div>
              <button className="btn mt20" onClick={goPortal}><LogIn size={15} /> Kembali ke portal</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const a = activity;
  const days = daysToStart(a.date_start);
  const photo = String(a.photo || "").trim();
  const imgSrc = photo ? `${API}/upload/activity/${encodeURIComponent(photo)}` : "/images/aktiviti_default_banner.jpg";
  const typeLabel = String(a.type_name || "").trim();
  const owner = String(project?.owner_name || "").trim();

  const rows: { icon: React.ReactNode; label: string; value: React.ReactNode }[] = [
    { icon: <CalendarDays size={17} />, label: "Tarikh & masa", value: `${fmtDate(a.date_start, true)}${a.date_end ? ` – ${fmtDate(a.date_end, true)}` : ""}` },
    { icon: <MapPin size={17} />, label: "Tempat", value: String(a.venue || "").trim() || "Akan dimaklumkan" },
  ];
  if (String(a.gmap || "").trim()) {
    rows.push({
      icon: <MapPin size={17} />,
      label: "Google Maps",
      value: (
        <a href={String(a.gmap).trim()} target="_blank" rel="noreferrer" className="link blue row" style={{ gap: 5, display: "inline-flex", fontWeight: 700 }}>
          Buka di Google Maps <ExternalLink size={13} />
        </a>
      ),
    });
  }
  rows.push(
    { icon: <Users size={17} />, label: "Pertubuhan", value: String(a.lokaliti_name2 || a.lokaliti_name || "").trim() || "—" },
    { icon: <Wallet size={17} />, label: "Yuran", value: Number(a.fees || 0) <= 0 ? "Percuma" : fmtRM(a.fees) },
    { icon: <Users size={17} />, label: "Kehadiran", value: `${Number(a.hadir || 0)} ahli direkod hadir` }
  );

  return (
    <div className="public-page">
      <div className="public-wide col gap16">
        {header}

        <div className="public-card" style={{ maxWidth: "none" }}>
          <div className="activity-banner" style={{ borderRadius: 24, height: 270 }}>
            <img src={imgSrc} alt={a.name || ""} onError={(e) => { (e.currentTarget as HTMLImageElement).src = "/images/aktiviti_default_banner.jpg"; }} />
            <div className="shade" />
            <div className="cap">
              <div className="eyebrow" style={{ color: "rgba(255,255,255,0.8)" }}>JEMPUTAN {typeLabel ? typeLabel.toUpperCase() : "AKTIVITI"}</div>
              <h1>{a.name}</h1>
              <div className="row wrap mt8" style={{ gap: 8 }}>
                <Chip tone={STATUS_TONE[a.status] || "neutral"} sm>{STATUS_LABEL[a.status] || a.status}</Chip>
                {typeLabel ? <Chip tone="brand" sm>{typeLabel}</Chip> : null}
                {days !== null && days >= 0 ? <Chip tone={days < 3 ? "danger" : "info"} sm dot={days < 3}>{days === 0 ? "Hari ini" : `${days} hari lagi`}</Chip> : null}
              </div>
              <div className="micro mt12" style={{ color: "rgba(255,255,255,0.7)", letterSpacing: 1 }}>{a.ref_no}</div>
            </div>
          </div>
        </div>

        <div className="public-card" style={{ maxWidth: "none" }}>
          <div className="public-card-body">
            <div className="micro">MAKLUMAT AKTIVITI</div>
            <div className="col" style={{ gap: 12, marginTop: 14 }}>
              {rows.map((r, i) => (
                <div key={i} className="row" style={{ gap: 12, alignItems: "flex-start" }}>
                  <span style={{ width: 38, height: 38, borderRadius: 11, background: "#FFF3E2", color: "#B45309", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{r.icon}</span>
                  <div style={{ minWidth: 0 }}>
                    <div className="tiny faint">{r.label}</div>
                    <div className="w700 ink mt4" style={{ fontSize: 13 }}>{r.value}</div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ height: 1, background: "#E9ECF2", margin: "18px 0" }} />
            <button className="btn block" onClick={goPortal}><LogIn size={15} /> Log Masuk Portal</button>
            <div className="tiny faint mt8" style={{ textAlign: "center" }}>Log masuk untuk menyertai aktiviti dan melihat maklumat keahlian anda.</div>
          </div>
        </div>

        <div className="public-card" style={{ maxWidth: "none" }}>
          <div className="public-card-body" style={{ textAlign: "center" }}>
            <div className="micro">{owner ? owner.toUpperCase() : "MYAMANAH"}</div>
            <div className="tiny faint mt8">Dijana oleh portal MYAMANAH</div>
          </div>
        </div>
      </div>
    </div>
  );
}
