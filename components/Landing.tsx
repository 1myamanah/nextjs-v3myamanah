"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, Calendar, MapPin, Phone, Mail, ExternalLink, ShieldCheck, Users, HeartHandshake, Landmark } from "lucide-react";
import { api, fmtDate } from "@/lib/client";
import { BrandRow, Chip } from "./ui";

const VALUES = [
  { k: "R", t: "Rahmah", d: "Belas kasihan dan kesejahteraan untuk semua lapisan masyarakat." },
  { k: "A", t: "Amanah", d: "Kepercayaan yang dipikul dengan penuh tanggungjawab dan integriti." },
  { k: "H", t: "Hikmah", d: "Kebijaksanaan dalam bertindak dan membuat keputusan." },
  { k: "M", t: "Muafakat", d: "Musyawarah dan sepakat dalam membina masyarakat." },
  { k: "A", t: "Adil", d: "Keadilan tanpa pilih kasih untuk setiap rakyat." },
  { k: "H", t: "Hormat", d: "Menghormati kepelbagaian dan maruah setiap individu." },
];

const PRINCIPLES = [
  {
    icon: <HeartHandshake size={18} />,
    t: "Rahmah Wasatiyyah",
    d: "Membina masyarakat majmuk yang adil, sejahtera dan sederhana.",
    items: ["Memperkasa ekonomi rakyat", "Kebajikan sosial menyeluruh", "Perpaduan kaum dan agama"],
  },
  {
    icon: <ShieldCheck size={18} />,
    t: "Melayu Bermaruah",
    d: "Memartabatkan bangsa Melayu dan bumiputera tanpa menafikan hak lain.",
    items: ["Pendidikan dan kemahiran", "Ekonomi yang inklusif", "Identiti dan warisan"],
  },
  {
    icon: <Landmark size={18} />,
    t: "Negara Madani & Demokrasi",
    d: "Sistem pentadbiran yang bersih, telus dan bertanggungjawab.",
    items: ["Reformasi institusi", "Kebebasan bersuara", "Pilihan raya yang adil"],
  },
  {
    icon: <Users size={18} />,
    t: "Rakyat & Keadilan Sosial",
    d: "Kebajikan rakyat menjadi keutamaan setiap dasar.",
    items: ["Perlindungan golongan lemah", "Akses kesihatan dan pendidikan", "Keadilan ekonomi"],
  },
];

export function LandingContent({
  onLogin,
  embedded,
  project,
}: {
  onLogin: () => void;
  embedded?: boolean;
  project?: any;
}) {
  const [acts, setActs] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    api("/activities/public", { scope: null })
      .then((r) => {
        if (r.ok) setActs(r.data?.activities || []);
      })
      .finally(() => setLoaded(true));
  }, []);

  const go = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const ownerName = project?.owner_name || "PARTI AMANAH NEGARA";
  const ownerTel = project?.owner_tel || "+60362421511";
  const ownerEmail = project?.owner_email || "sekretariat@amanah.org.my";
  const ownerAddr =
    project?.owner_address ||
    "Wisma Amanah Negara, Unit No. 73-1, Tingkat 1, Jalan Seri Utara 1, Sri Utara, Off Jalan Ipoh, 68100 Kuala Lumpur, Malaysia";
  const mapsUrl = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(ownerAddr);

  return (
    <div className="landing" style={embedded ? { minHeight: "100%", background: "#fff8ee" } : undefined}>
      {!embedded ? (
        <div className="landing-nav">
          <div className="landing-nav-inner">
            <BrandRow sub="PARTI AMANAH NEGARA" />
            <div className="landing-links">
              <button onClick={() => go("utama")}>Utama</button>
              <button onClick={() => go("tentang")}>Tentang Kami</button>
              <button onClick={() => go("keahlian")}>Keahlian</button>
              <button onClick={() => go("aktiviti")}>Aktiviti</button>
              <button onClick={() => go("hubungi")}>Hubungi Kami</button>
            </div>
            <button className="btn sm" onClick={onLogin}>
              Log Masuk
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 30px", borderBottom: "1px solid rgba(13,21,38,0.06)", position: "sticky", top: 0, background: "rgba(255,248,238,0.94)", backdropFilter: "blur(10px)", zIndex: 10 }}>
          <div className="row" style={{ gap: 18 }}>
            <button className="link" style={{ color: "#344054" }} onClick={() => go("utama")}>Utama</button>
            <button className="link" style={{ color: "#344054" }} onClick={() => go("tentang")}>Tentang Kami</button>
            <button className="link" style={{ color: "#344054" }} onClick={() => go("keahlian")}>Keahlian</button>
            <button className="link" style={{ color: "#344054" }} onClick={() => go("aktiviti")}>Aktiviti</button>
          </div>
          <button className="btn sm" onClick={onLogin}>Log Masuk</button>
        </div>
      )}

      <div id="utama" className="landing-hero">
        <img className="landing-hero-bg" src="/images/dash_hero.png" alt="" />
        <div className="landing-hero-inner">
          <Chip tone="brand" style={{ background: "rgba(247,146,31,0.22)", color: "#FFD7A6" }}>
            {ownerName}
          </Chip>
          <h1 style={{ marginTop: 16 }}>
            Politik Rahmah,
            <br />
            Negara Madani
          </h1>
          <p>
            Platform pengurusan ahli yang menghubungkan pimpinan, pertubuhan dan ahli MYAMANAH — telus, teratur dan
            berintegriti.
          </p>
          <div className="row wrap mt20">
            <a className="btn" href="https://amanahnegara.my/daftar" target="_blank" rel="noreferrer">
              Daftar sebagai ahli <ArrowRight size={15} />
            </a>
            <button className="btn ghost" style={{ background: "rgba(255,255,255,0.1)", borderColor: "rgba(255,255,255,0.2)", color: "#fff" }} onClick={() => go("tentang")}>
              Kenali kami
            </button>
          </div>
        </div>
      </div>

      <div id="tentang" className="landing-section">
        <div className="eyebrow">Tentang Kami</div>
        <h2 className="landing-title">Amanah untuk semua.</h2>
        <p className="landing-lead">
          {ownerName} memperjuangkan masyarakat yang adil, sejahtera dan berintegriti melalui nilai RAHMAH yang menjadi
          tunjang perjuangan parti.
        </p>
        <div className="landing-grid mt24">
          {VALUES.map((v, i) => (
            <div className="landing-card" key={i}>
              <div className="value-letter">{v.k}</div>
              <div className="h2">{v.t}</div>
              <div className="muted small mt4">{v.d}</div>
            </div>
          ))}
        </div>
        <div className="landing-grid mt20">
          {PRINCIPLES.map((p, i) => (
            <div className="landing-card" key={i}>
              <div className="row" style={{ gap: 9 }}>
                <span style={{ width: 36, height: 36, borderRadius: 11, background: "#FFF3E2", color: "#E1710E", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {p.icon}
                </span>
                <div className="h2">{p.t}</div>
              </div>
              <div className="muted small mt8">{p.d}</div>
              <ul style={{ margin: "10px 0 0", paddingLeft: 18, color: "#344054", fontSize: 12.5 }}>
                {p.items.map((it, j) => (
                  <li key={j} style={{ marginBottom: 3 }}>{it}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div id="keahlian" className="landing-section">
        <div className="eyebrow">Keahlian</div>
        <h2 className="landing-title">Keahlian yang bermakna.</h2>
        <p className="landing-lead">Sertai perjuangan kami dan nikmati manfaat keahlian sepanjang tahun.</p>
        <div className="landing-grid mt24" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
          <div className="landing-card" style={{ background: "linear-gradient(140deg, #0D1526, #1D3158)", color: "#fff", border: 0 }}>
            <div className="micro" style={{ color: "rgba(255,255,255,0.55)" }}>YURAN TAHUNAN</div>
            <div style={{ fontSize: 42, fontWeight: 800, letterSpacing: -1.5, margin: "6px 0 2px" }}>
              RM 5 <span style={{ fontSize: 14, fontWeight: 600, color: "rgba(255,255,255,0.65)" }}>/ tahun</span>
            </div>
            <div style={{ color: "rgba(255,255,255,0.72)", fontSize: 12.5 }}>Pendaftaran sekali: RM 5</div>
            <a className="btn mt20" href="/daftar-ahli" style={{ background: "#F7921F" }}>
              Daftar sekarang <ArrowRight size={15} />
            </a>
          </div>
          <div className="landing-card">
            <div className="h3">Manfaat keahlian</div>
            <ul style={{ margin: "12px 0 0", paddingLeft: 18, fontSize: 12.5, color: "#344054", lineHeight: 1.9 }}>
              <li>Kad keahlian digital MYAMANAH</li>
              <li>Penyertaan aktiviti dan program parti</li>
              <li>Kemudahan kebajikan dan bantuan ahli</li>
              <li>Saluran aduan dan maklum balas terus</li>
            </ul>
          </div>
        </div>
      </div>

      <div id="aktiviti" className="landing-section">
        <div className="row between wrap">
          <div>
            <div className="eyebrow">Aktiviti</div>
            <h2 className="landing-title" style={{ marginBottom: 4 }}>Program terdekat.</h2>
          </div>
        </div>
        {acts.length === 0 ? (
          <div className="landing-card mt16 muted small">{loaded ? "Tiada aktiviti akan datang buat masa ini." : "Memuatkan aktiviti..."}</div>
        ) : (
          <div className="landing-grid mt16">
            {acts.slice(0, 6).map((a: any) => {
              const img = a.photo ? `/api/v1/upload/activity/${a.photo}` : "/images/aktiviti_default_banner.jpg";
              return (
                <a className="landing-card" key={a.id} href={`/activity?ref=${encodeURIComponent(a.ref_no || a.id)}`} style={{ padding: 0, overflow: "hidden" }}>
                  <div style={{ height: 140, background: "#eee" }}>
                    <img src={img} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  </div>
                  <div style={{ padding: 16 }}>
                    <Chip tone="brand">{a.type_name || a.type || "AKTIVITI"}</Chip>
                    <div className="h3 mt8">{a.title || a.name}</div>
                    <div className="row small muted mt8" style={{ gap: 6 }}>
                      <Calendar size={13} /> {fmtDate(a.date_start || a.date)}
                    </div>
                    <div className="row small muted mt4" style={{ gap: 6 }}>
                      <MapPin size={13} /> {a.location || "Akan dimaklumkan"}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        )}
      </div>

      <div className="landing-section" style={{ paddingTop: 10 }}>
        <div className="landing-card" style={{ display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap", background: "#fff" }}>
          <img src="/images/mohamad_sabu.jpg" alt="Presiden" style={{ width: 82, height: 82, borderRadius: 20, objectFit: "cover" }} />
          <div className="grow" style={{ minWidth: 220 }}>
            <div className="micro" style={{ color: "#E1710E" }}>Presiden Parti Amanah Negara</div>
            <div style={{ fontSize: 14.5, fontWeight: 600, color: "#0D1526", lineHeight: 1.6, marginTop: 6, fontStyle: "italic" }}>
              &ldquo;Sesungguhnya kebaikan itu ialah mereka yang beriman kepada Allah, hari akhirat, malaikat, kitab dan
              nabi, serta memberikan harta yang dicintainya kepada kerabat, anak yatim, orang miskin, musafir dan
              mereka yang meminta-minta.&rdquo;
            </div>
            <div className="small muted mt8">— Al-Baqarah, 2:177</div>
          </div>
        </div>
      </div>

      <div id="hubungi" className="landing-section" style={{ paddingTop: 10 }}>
        <div className="eyebrow">Hubungi Kami</div>
        <h2 className="landing-title">Perlu bantuan?</h2>
        <div className="landing-grid mt16">
          <div className="landing-card">
            <div className="h3">Hubungi urus setia</div>
            <div className="col mt12" style={{ gap: 10, fontSize: 12.5 }}>
              <a className="row" href={`tel:${ownerTel}`}>
                <Phone size={15} color="#E1710E" /> {ownerTel}
              </a>
              <a className="row" href={`mailto:${ownerEmail}`}>
                <Mail size={15} color="#E1710E" /> {ownerEmail}
              </a>
              <div className="row top" style={{ alignItems: "flex-start" }}>
                <MapPin size={15} color="#E1710E" style={{ flex: "none", marginTop: 2 }} />
                <span>{ownerAddr}</span>
              </div>
              <a className="btn ghost sm" href={mapsUrl} target="_blank" rel="noreferrer" style={{ width: "fit-content" }}>
                Buka di Google Maps <ExternalLink size={13} />
              </a>
            </div>
          </div>
          <div className="landing-card" style={{ background: "#0D1526", color: "#fff", border: 0 }}>
            <div className="micro" style={{ color: "rgba(255,255,255,0.5)" }}>MYAMANAH</div>
            <div className="h2" style={{ color: "#fff", marginTop: 4 }}>Portal Ahli</div>
            <div className="small mt8" style={{ color: "rgba(255,255,255,0.7)" }}>
              Log masuk untuk mengurus profil, yuran, aktiviti dan aduan anda.
            </div>
            <button className="btn mt16" onClick={onLogin}>
              Log Masuk <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>

      <div className="landing-footer">
        <div className="landing-footer-inner">
          <div className="row">
            <BrandRow light sub="PARTI AMANAH NEGARA" size={14} />
          </div>
          <div>Politik Rahmah, Negara Madani</div>
          <div>© 2026 MYAMANAH · Portal Ahli v1.0</div>
        </div>
      </div>
    </div>
  );
}

export function MobileLanding({
  onLogin,
  project,
}: {
  onLogin: () => void;
  project?: any;
}) {
  return (
    <div className="landing">
      <div className="landing-nav">
        <div className="landing-nav-inner" style={{ padding: "12px 16px" }}>
          <BrandRow sub="PARTI AMANAH NEGARA" size={14} />
          <div className="grow" />
          <button className="btn sm" onClick={onLogin}>Log Masuk</button>
        </div>
      </div>
      <LandingContent onLogin={onLogin} embedded project={project} />
    </div>
  );
}
