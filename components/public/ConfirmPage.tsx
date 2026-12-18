"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Eye, EyeOff, Link2Off, Loader2, Lock, Phone, User } from "lucide-react";
import { api, getQueryParam } from "@/lib/client";
import { Chip, LogoMark, Wordmark } from "../ui";

function strengthPct(text: string) {
  if (!text) return 0;
  let score = 0;
  score += text.length > 12 ? 40 : text.length * 3;
  if (/[a-z]/.test(text)) score += 10;
  if (/[A-Z]/.test(text)) score += 12;
  if (/\d/.test(text)) score += 14;
  if (/[^A-Za-z0-9]/.test(text)) score += 14;
  if (text.length >= 8) score += 10;
  return Math.max(0, Math.min(100, score));
}
function strengthLabel(pct: number) {
  if (pct < 40) return "Lemah";
  if (pct < 65) return "Sederhana";
  if (pct < 85) return "Kuat";
  return "Sangat Kuat";
}
function strengthColor(pct: number) {
  if (pct < 40) return "#D92D20";
  if (pct < 65) return "#F79009";
  if (pct < 85) return "#2E90FA";
  return "#0E9F6E";
}

export function ConfirmPage() {
  const router = useRouter();
  const token = useMemo(() => getQueryParam("token"), []);
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<any>(null);
  const [loadError, setLoadError] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [showRp, setShowRp] = useState(false);
  const [pwErr, setPwErr] = useState("");
  const [rpErr, setRpErr] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      setLoadError("Pautan pengesahan tidak sah atau telah tamat tempoh.");
      setLoading(false);
      return;
    }
    api(`/confirm?token=${encodeURIComponent(token)}`, { scope: null, token: "" }).then((r) => {
      if (r.ok && r.data?.user) {
        setInfo(r.data);
      } else {
        setLoadError(r.error || "Tidak dapat memuatkan maklumat pengesahan. Sila cuba lagi.");
      }
      setLoading(false);
    });
  }, [token]);

  const pct = strengthPct(password);
  const secretaries: any[] = info?.secretaries || [];

  const submit = async () => {
    const p = password;
    let bad = false;
    if (p.length < 8) {
      setPwErr("Kata laluan sekurang-kurangnya 8 aksara.");
      bad = true;
    } else if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) {
      setPwErr("Sekurang-kurangnya 8 aksara, mengandungi huruf dan nombor.");
      bad = true;
    } else setPwErr("");
    if (repeat !== p) {
      setRpErr("Kata laluan tidak sepadan.");
      bad = true;
    } else setRpErr("");
    if (bad) return;
    setBusy(true);
    setErr("");
    const r = await api("/confirm", { method: "POST", body: { token, password: p }, scope: null, token: "" });
    setBusy(false);
    const payload: any = r.data || {};
    if (!r.ok || payload.error) {
      const msg = payload.errors?.password || payload.error || r.error || "Gagal menyimpan kata laluan. Sila cuba lagi.";
      if (payload.errors?.password) setPwErr(msg);
      else setErr(msg);
      return;
    }
    setDone(true);
  };

  const header = (
    <div className="row between" style={{ gap: 10, marginBottom: 22 }}>
      <div className="row" style={{ gap: 10 }}>
        <LogoMark size={34} />
        <Wordmark size={17} />
      </div>
      <button className="btn ghost sm" onClick={() => router.push("/")}>Log masuk</button>
    </div>
  );

  return (
    <div className="public-page">
      <div className="public-card">
        <div className="public-card-body">
          {header}
          {loading ? (
            <div className="col" style={{ alignItems: "center", padding: "40px 0" }}>
              <Loader2 size={26} className="spin" color="#E1710E" />
              <div className="small muted mt12">Memuatkan maklumat pengesahan...</div>
            </div>
          ) : loadError ? (
            <div>
              <div style={{ width: 52, height: 52, borderRadius: 14, background: "#FEE4E2", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Link2Off size={26} color="#D92D20" />
              </div>
              <div className="h2 mt16">Pautan tidak sah</div>
              <div className="small muted mt8">{loadError}</div>
              <button className="btn block mt20" onClick={() => router.push("/")}>Kembali ke laman utama</button>
            </div>
          ) : done ? (
            <div className="col" style={{ alignItems: "center" }}>
              <div style={{ width: 64, height: 64, borderRadius: "50%", background: "#D1FADF", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Check size={34} color="#0E9F6E" />
              </div>
              <div className="h2 mt16" style={{ textAlign: "center", fontSize: 24 }}>Kata laluan ditetapkan</div>
              <div className="small muted mt8" style={{ textAlign: "center", lineHeight: 1.55 }}>
                Kata laluan untuk {info?.user?.name || "akaun anda"} telah disimpan. Permohonan anda masih dalam semakan urus setia MYAMANAH.
              </div>
              <div className="note info mt20" style={{ width: "100%" }}>
                <div className="row between" style={{ gap: 8 }}>
                  <span className="row" style={{ gap: 8 }}><User size={15} /> <b>No. ahli {info?.user?.ref_no || "—"}</b></span>
                  <Chip tone="warning" sm>Menunggu Semakan</Chip>
                </div>
              </div>
              <button className="btn block mt20" onClick={() => router.push("/")}><Lock size={15} /> Pergi ke Log Masuk</button>
            </div>
          ) : (
            <div>
              <div className="eyebrow" style={{ color: "#C2560B" }}>PENGESAHAN KEAHLIAN</div>
              <div className="h2" style={{ fontSize: 25, marginTop: 6 }}>Sahkan Pendaftaran Ahli</div>
              <div className="small muted mt8" style={{ lineHeight: 1.55 }}>
                Tetapkan kata laluan log masuk anda. Permohonan masih akan disemak oleh urus setia sebelum akaun diaktifkan.
              </div>
              <div className="note info mt16">
                <div className="row between" style={{ gap: 10 }}>
                  <div className="row" style={{ gap: 10, minWidth: 0 }}>
                    <span className="avatar" style={{ width: 36, height: 36, background: "#E1710E", color: "#fff" }}><User size={18} /></span>
                    <div style={{ minWidth: 0 }}>
                      <div className="w700 ink">{info?.user?.name}</div>
                      <div className="tiny faint mt4">{info?.user?.ref_no} · {info?.user?.email}</div>
                    </div>
                  </div>
                  <Chip tone="warning" sm>Menunggu</Chip>
                </div>
              </div>

              <div className="eyebrow mt20" style={{ color: "#C2560B" }}>SETIAUSAHA PERTUBUHAN</div>
              <div className="small muted mt4">Hubungi setiausaha pertubuhan anda jika memerlukan bantuan pengesahan.</div>
              <div className="col gap8 mt12">
                {secretaries.map((s, i) => (
                  <div key={i} className="note">
                    <div className="row between" style={{ gap: 8 }}>
                      <div style={{ minWidth: 0 }}>
                        <div className="row wrap" style={{ gap: 6 }}>
                          <Chip tone="brand" sm dot={false}>{s.level}</Chip>
                          <span className="tiny muted">{s.lokaliti || "-"}</span>
                        </div>
                        {s.name ? (
                          <>
                            <div className="w700 ink mt8" style={{ fontSize: 12.5 }}>{s.name}</div>
                            <div className="tiny faint mt4">{s.role || "-"}</div>
                            <div className="row wrap tiny muted mt4" style={{ gap: 10 }}>
                              {s.email ? <span>{s.email}</span> : null}
                              {s.tel ? <span className="row" style={{ gap: 4 }}><Phone size={12} /> {s.tel}</span> : null}
                            </div>
                          </>
                        ) : (
                          <div className="small faint mt8">Tiada maklumat setiausaha.</div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                {secretaries.length === 0 ? <div className="note small faint">Tiada maklumat setiausaha.</div> : null}
              </div>

              <div className="eyebrow mt20" style={{ color: "#C2560B" }}>KATA LALUAN BAHARU</div>
              <div className="col gap14 mt12">
                <div>
                  <div className="field-label">Kata laluan</div>
                  <div style={{ position: "relative" }}>
                    <input
                      className={"input" + (pwErr ? " err" : "")}
                      type={showPw ? "text" : "password"}
                      value={password}
                      placeholder="Sekurang-kurangnya 8 aksara"
                      onChange={(e) => { setPassword(e.target.value); setErr(""); setPwErr(""); }}
                    />
                    <button type="button" className="icon-btn" style={{ position: "absolute", right: 4, top: 4 }} onClick={() => setShowPw((v) => !v)}>{showPw ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  </div>
                  {pwErr ? <div className="field-err">{pwErr}</div> : null}
                </div>
                {password ? (
                  <div>
                    <div style={{ height: 6, borderRadius: 999, background: "#EEF1F5", overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", background: strengthColor(pct), transition: "width .2s" }} />
                    </div>
                    <div className="tiny mt4" style={{ color: strengthColor(pct), fontWeight: 700 }}>{strengthLabel(pct)}</div>
                  </div>
                ) : null}
                <div>
                  <div className="field-label">Ulang kata laluan</div>
                  <div style={{ position: "relative" }}>
                    <input
                      className={"input" + (rpErr ? " err" : "")}
                      type={showRp ? "text" : "password"}
                      value={repeat}
                      placeholder="Masukkan semula kata laluan"
                      onChange={(e) => { setRepeat(e.target.value); setErr(""); setRpErr(""); }}
                    />
                    <button type="button" className="icon-btn" style={{ position: "absolute", right: 4, top: 4 }} onClick={() => setShowRp((v) => !v)}>{showRp ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  </div>
                  {rpErr ? <div className="field-err">{rpErr}</div> : null}
                </div>
                {err ? <div className="note danger">{err}</div> : null}
                <button className="btn block" onClick={submit} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : <Lock size={15} />} Simpan Kata Laluan</button>
                <div className="tiny faint" style={{ textAlign: "center" }}>Gunakan sekurang-kurangnya 8 aksara dengan gabungan huruf dan nombor.</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
