"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Loader2, LogIn, Send, TriangleAlert } from "lucide-react";
import { api, fmtRM } from "@/lib/client";
import { Chip, Field, LogoMark, Modal, Picker, Wordmark } from "../ui";

const LEVEL_TONE: Record<string, string> = { NASIONAL: "brand", NEGERI: "violet", KAWASAN: "info", CAWANGAN: "success" };

export function RegisterPage() {
  const router = useRouter();
  const [states, setStates] = useState<any[]>([]);
  const [fees, setFees] = useState<any[]>([]);
  const [all, setAll] = useState<any[]>([]);
  const [refsLoading, setRefsLoading] = useState(true);
  const [refsError, setRefsError] = useState("");

  const [name, setName] = useState("");
  const [ic, setIc] = useState("");
  const [tel, setTel] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [lokalitiNegeri, setLokalitiNegeri] = useState("");
  const [lokalitiKawasan, setLokalitiKawasan] = useState("");
  const [cawangan, setCawangan] = useState("");
  const [feeId, setFeeId] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [agreeErr, setAgreeErr] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [icMsg, setIcMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [payUrl, setPayUrl] = useState("");
  const [success, setSuccess] = useState<{ refNo: string; email: string } | null>(null);

  useEffect(() => {
    Promise.all([api("/states", { scope: null, token: "" }), api("/fees", { scope: null, token: "" }), api("/lokaliti", { scope: null, token: "" })])
      .then(([s, f, l]) => {
        if (s.ok) setStates(s.data?.states || []);
        if (f.ok) setFees(f.data?.fees || []);
        if (l.ok) setAll(l.data?.lokaliti || []);
        const failed = [s, f, l].filter((r) => !r.ok);
        if (failed.length) setRefsError("Sebahagian rujukan tidak dapat dimuatkan. Sila muat semula halaman.");
        setRefsLoading(false);
      })
      .catch(() => {
        setRefsError("Sebahagian rujukan tidak dapat dimuatkan. Sila muat semula halaman.");
        setRefsLoading(false);
      });
  }, []);

  useEffect(() => {
    const digits = ic.replace(/\D/g, "");
    if (digits.length !== 12) {
      setIcMsg("");
      return;
    }
    const t = setTimeout(async () => {
      const r = await api(`/register/check-mykad?value=${digits}`, { scope: null, token: "" });
      if (r.ok && r.data?.exists) setIcMsg("MyKad ini telah didaftarkan. Sila log masuk atau gunakan MyKad lain.");
      else setIcMsg("");
    }, 350);
    return () => clearTimeout(t);
  }, [ic]);

  const rootN = useMemo(() => all.find((r) => String(r.type_name || "").toUpperCase() === "NASIONAL"), [all]);
  const byId = useMemo(() => {
    const m: Record<string, any> = {};
    all.forEach((r) => (m[String(r.id)] = r));
    return m;
  }, [all]);
  const negeriOpts = useMemo(() => all.filter((r) => r.type_name === "NEGERI"), [all]);
  const kawasanOpts = useMemo(() => all.filter((r) => r.type_name === "KAWASAN" && (!lokalitiNegeri || String(r.parent) === lokalitiNegeri)), [all, lokalitiNegeri]);
  const cawanganOpts = useMemo(() => all.filter((r) => r.type_name === "CAWANGAN" && (!lokalitiKawasan || String(r.parent) === lokalitiKawasan)), [all, lokalitiKawasan]);

  const selectedFee = fees.find((f) => String(f.id) === feeId) || null;
  const isAnnual = !!selectedFee && String(selectedFee.name || "").toUpperCase().includes("KEAHLIAN TAHUNAN");
  const feeTotal = selectedFee ? Math.round((Number(selectedFee.rm || 0) + (isAnnual ? 5 : 0)) * 100) / 100 : 0;

  const pickNegeri = (v: string) => {
    setLokalitiNegeri(v);
    setLokalitiKawasan("");
    setCawangan("");
    const ne = byId[v];
    if (ne) {
      const st = states.find((s) => String(s.name || "").toLowerCase() === String(ne.name || "").toLowerCase());
      if (st) setStateCode(String(st.code));
    }
  };

  const submit = async () => {
    const e: Record<string, string> = {};
    if (name.trim().length < 3) e.name = "Masukkan nama penuh.";
    if (ic.replace(/\D/g, "").length !== 12) e.mykad = "Masukkan 12 digit MyKad tanpa -.";
    else if (icMsg) e.mykad = icMsg;
    const telDigits = tel.replace(/\D/g, "");
    if (telDigits.length < 9 || telDigits.length > 11) e.tel = "Masukkan nombor telefon yang sah tanpa -.";
    if (!/^[^@\s]+@gmail\.com$/i.test(email.trim())) e.email = "Guna alamat e-mel @gmail.com sahaja.";
    if (address.trim().length < 5) e.address = "Masukkan alamat.";
    if (!stateCode) e.state = "Pilih negeri.";
    if (!cawangan) e.lokaliti = "Sila pilih cawangan.";
    if (!feeId) e.fee = "Pilih yuran keahlian.";
    setErrs(e);
    if (!agreed) setAgreeErr(true);
    else setAgreeErr(false);
    if (Object.keys(e).length || !agreed) {
      setError(Object.keys(e).length ? "Sila semak maklumat permohonan." : "Sila tick kotak persetujuan untuk meneruskan.");
      return;
    }
    let digits = telDigits;
    if (digits.startsWith("0")) digits = digits.slice(1);
    setBusy(true);
    setError("");
    const r = await api("/register", {
      method: "POST",
      token: "",
      scope: null,
      body: {
        name: name.trim().toUpperCase(),
        mykad: ic.trim(),
        email: email.trim().toLowerCase(),
        tel: "+60" + digits,
        address: address.trim(),
        state: stateCode,
        lokaliti: Number(cawangan),
        fee: Number(feeId),
      },
    });
    setBusy(false);
    const payload: any = r.data || {};
    if (!r.ok || !payload.ref_no) {
      setError(r.error || payload.error || "Permohonan tidak dapat dihantar. Sila cuba lagi.");
      if (payload.errors) setErrs((prev) => ({ ...prev, ...payload.errors }));
      return;
    }
    if (String(payload.payment_url || "").trim()) {
      setPayUrl(String(payload.payment_url));
    } else {
      setSuccess({ refNo: String(payload.ref_no), email: email.trim().toLowerCase() });
    }
  };

  const header = (
    <div className="row between" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 10 }}>
        <button className="icon-btn" onClick={() => router.push("/")} aria-label="Kembali"><ArrowLeft size={18} /></button>
        <Wordmark size={18} />
      </div>
      <button className="btn ghost sm" onClick={() => router.push("/")}>Log masuk</button>
    </div>
  );

  const hierarchyRows: [string, any][] = [
    ["NASIONAL", rootN],
    ["NEGERI", byId[lokalitiNegeri]],
    ["KAWASAN", byId[lokalitiKawasan]],
    ["CAWANGAN", byId[cawangan]],
  ];

  return (
    <div className="public-page">
      <div className="col gap16" style={{ width: "100%", maxWidth: 1120 }}>
        {header}

        <div>
          <div className="eyebrow" style={{ color: "#C2560B" }}>PENDAFTARAN AHLI</div>
          <div className="h1 mt4" style={{ fontSize: 28 }}>Sertai Parti Amanah Negara</div>
          <div className="small muted mt4">Lengkapkan maklumat di bawah. Permohonan akan disemak oleh urus setia dalam tempoh 14 hari bekerja.</div>
        </div>

        <div className="cols-7-5">
          <div className="card">
            <div className="card-title">Maklumat Pemohon</div>
            <div className="card-sub">Butiran peribadi seperti dalam MyKad.</div>
            {refsError ? <div className="note warn mt12">{refsError}</div> : null}
            <div className="col gap14 mt16">
              <Field label="Nama penuh (seperti dalam MyKad)" error={errs.name}>
                <input className={"input" + (errs.name ? " err" : "")} value={name} placeholder="Contoh: AHMAD FAIZAL BIN ISMAIL" onChange={(e) => { setName(e.target.value.toUpperCase()); setError(""); setErrs((p) => ({ ...p, name: "" })); }} />
              </Field>
              <div className="form-grid">
                <Field label="No. MyKad" error={errs.mykad || icMsg}>
                  <input className={"input" + (errs.mykad || icMsg ? " err" : "")} value={ic} maxLength={12} placeholder="12 digit tanpa -" onChange={(e) => { setIc(e.target.value.replace(/\D/g, "")); setError(""); setErrs((p) => ({ ...p, mykad: "" })); }} />
                </Field>
                <Field label="No. telefon" error={errs.tel}>
                  <div className="row" style={{ gap: 6 }}>
                    <span className="input" style={{ width: 56, justifyContent: "center", display: "flex", alignItems: "center", fontWeight: 700, color: "#667085", flexShrink: 0, padding: 0 }}>+60</span>
                    <input className={"input" + (errs.tel ? " err" : "")} value={tel} placeholder="142060458" onChange={(e) => { setTel(e.target.value.replace(/[^\d]/g, "")); setError(""); setErrs((p) => ({ ...p, tel: "" })); }} />
                  </div>
                </Field>
              </div>
              <Field label="E-mel" error={errs.email} hint="Hanya @gmail.com">
                <input className={"input" + (errs.email ? " err" : "")} value={email} placeholder="youremail@gmail.com" onChange={(e) => { setEmail(e.target.value.toLowerCase()); setError(""); setErrs((p) => ({ ...p, email: "" })); }} />
              </Field>
              <div className="form-grid">
                <Field label="Negeri" error={errs.state}>
                  <Picker
                    value={stateCode}
                    onChange={(v) => { setStateCode(String(v)); setErrs((p) => ({ ...p, state: "" })); }}
                    placeholder={refsLoading ? "Memuatkan..." : "Pilih negeri"}
                    disabled={refsLoading}
                    error={!!errs.state}
                    options={states.map((s) => ({ value: String(s.code), label: String(s.name), detail: String(s.code) }))}
                  />
                </Field>
                <Field label="Yuran" error={errs.fee}>
                  <Picker
                    value={feeId}
                    onChange={(v) => { setFeeId(String(v)); setErrs((p) => ({ ...p, fee: "" })); }}
                    placeholder={refsLoading ? "Memuatkan..." : "Pilih yuran keahlian"}
                    disabled={refsLoading}
                    error={!!errs.fee}
                    options={fees.map((f) => ({ value: String(f.id), label: `${f.name} (${fmtRM(f.rm)})`, detail: `Jumlah bayaran ${fmtRM(Number(f.rm) + (String(f.name || "").toUpperCase().includes("KEAHLIAN TAHUNAN") ? 5 : 0))}` }))}
                  />
                </Field>
              </div>
              <Field label="Alamat" error={errs.address}>
                <textarea className={"textarea" + (errs.address ? " err" : "")} style={{ minHeight: 82 }} value={address} placeholder="Alamat surat-menyurat" onChange={(e) => { setAddress(e.target.value); setError(""); setErrs((p) => ({ ...p, address: "" })); }} />
              </Field>

              {selectedFee ? (
                <div className="note danger" style={{ color: "#B42318" }}>
                  <div className="row" style={{ gap: 8, alignItems: "flex-start" }}>
                    <TriangleAlert size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                    <div className="small" style={{ fontWeight: 700 }}>
                      TOTAL BAYARAN {fmtRM(feeTotal)} — {fmtRM(selectedFee.rm)} {selectedFee.name} + RM5 Bayaran proses (sekali sahaja)
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="note danger">
                <div className="row" style={{ gap: 10, alignItems: "flex-start" }}>
                  <TriangleAlert size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div className="micro" style={{ color: "#B42318" }}>PERINGATAN</div>
                    <div className="small mt4" style={{ color: "#B42318" }}>Sila semak email anda (inbox/spam) untuk pengesahan pendaftaran ahli Parti Amanah Negara</div>
                  </div>
                </div>
              </div>

              <label className="row" style={{ gap: 10, alignItems: "flex-start", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => { setAgreed(e.target.checked); if (e.target.checked) setAgreeErr(false); }}
                  style={{ marginTop: 2, accentColor: "#E1710E", width: 16, height: 16 }}
                />
                <span className="small" style={{ color: agreeErr ? "#B42318" : undefined }}>
                  Saya bersetuju dengan <span className="link blue" style={{ textDecoration: "underline" }}>terma keahlian</span> dan pemprosesan data peribadi MYAMANAH.
                </span>
              </label>

              {error ? <div className="note danger">{error}</div> : null}

              <button className="btn block" onClick={submit} disabled={busy}>
                {busy ? <Loader2 size={15} className="spin" /> : <Send size={15} />} Hantar Permohonan
              </button>
              <div className="tiny faint" style={{ textAlign: "center" }}>Isi semua medan dan tick kotak persetujuan</div>
            </div>
          </div>

          <div className="card">
            <div className="row between">
              <div className="card-title">Pertubuhan Ahli</div>
              {cawangan ? <span className="tiny faint">Cawangan dipilih</span> : null}
            </div>
            <div className="mt12">
              {hierarchyRows.map(([level, item], i) => (
                <div key={level} style={{ borderTop: i === 0 ? undefined : "1px solid #E9ECF2", padding: "9px 0", display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", marginTop: 5, background: item ? "#E1710E" : "#D0D5DD", flexShrink: 0 }} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="micro" style={{ fontSize: 8.5, color: "#98A2B3" }}>{level}</div>
                    <div className={"w700 mt4" + (item ? " ink" : " faint")} style={{ fontSize: 11.5, lineHeight: 1.35 }}>{item ? (item.name2 || item.name) : "Belum dipilih"}</div>
                    {item?.ros_ref ? <div className="tiny faint mt4">{item.ros_ref}</div> : null}
                  </div>
                  <Chip tone={LEVEL_TONE[level] || "neutral"} sm dot={false}>{level}</Chip>
                </div>
              ))}
            </div>
            <div className="micro mt16" style={{ fontSize: 9, color: "#98A2B3" }}>UBAH HIERARKI</div>
            <div className="col gap12 mt12">
              <Field label="Pertubuhan Negeri">
                <Picker
                  value={lokalitiNegeri}
                  onChange={(v) => pickNegeri(String(v))}
                  placeholder={refsLoading ? "Memuatkan..." : negeriOpts.length === 0 ? "Tiada pertubuhan negeri" : "Pilih pertubuhan negeri"}
                  disabled={refsLoading || negeriOpts.length === 0}
                  options={negeriOpts.map((l) => ({ value: String(l.id), label: l.name2 || l.name, detail: l.ros_ref || "-" }))}
                />
              </Field>
              <Field label="Pertubuhan Kawasan">
                <Picker
                  value={lokalitiKawasan}
                  onChange={(v) => { setLokalitiKawasan(String(v)); setCawangan(""); }}
                  placeholder={refsLoading ? "Memuatkan..." : kawasanOpts.length === 0 ? "Tiada pertubuhan kawasan" : "Pilih pertubuhan kawasan"}
                  disabled={refsLoading || kawasanOpts.length === 0}
                  options={kawasanOpts.map((l) => ({ value: String(l.id), label: l.name2 || l.name, detail: l.ros_ref || "-" }))}
                />
              </Field>
              <Field label="Pertubuhan Cawangan" error={errs.lokaliti}>
                <Picker
                  value={cawangan}
                  onChange={(v) => { setCawangan(String(v)); setErrs((p) => ({ ...p, lokaliti: "" })); }}
                  placeholder={refsLoading ? "Memuatkan..." : cawanganOpts.length === 0 ? "Tiada cawangan" : "Pilih cawangan"}
                  disabled={refsLoading || cawanganOpts.length === 0}
                  error={!!errs.lokaliti}
                  options={cawanganOpts.map((l) => ({ value: String(l.id), label: l.name2 || l.name, detail: l.ros_ref || "-" }))}
                />
              </Field>
            </div>
            <div className="note mt12" style={{ fontSize: 11.5 }}>
              Permohonan keahlian anda akan dihantar kepada urus setia pertubuhan cawangan yang dipilih untuk semakan.
            </div>
          </div>
        </div>

        <div className="row" style={{ justifyContent: "center", gap: 8 }}>
          <LogoMark size={22} />
          <span className="tiny faint">MYAMANAH · Sistem Pengurusan Ahli Parti Amanah Negara</span>
        </div>
      </div>

      <Modal
        open={!!payUrl}
        title="Pembayaran ToyyibPay"
        sub="Anda akan dibawa ke antaramuka gerbang bayaran online."
        closable={false}
        onClose={() => {}}
        footer={
          <button className="btn" onClick={() => { const url = payUrl; setPayUrl(""); window.location.href = url; }}>
            Teruskan ke ToyyibPay
          </button>
        }
      >
        <div className="note info" style={{ fontWeight: 700, lineHeight: 1.55 }}>
          ANDA AKAN DIBAWA KE ANTARAMUKA GERBANG BAYARAN ONLINE TOYYIBPAY, SILA KEKAL SEHINGGA SELESAI. JANGAN REFRESH ATAU TUTUP PAGE INI.
        </div>
      </Modal>

      <Modal
        open={!!success}
        title="Permohonan diterima"
        sub="Permohonan keahlian anda telah dihantar kepada urus setia MYAMANAH."
        onClose={() => router.push("/")}
        footer={<button className="btn" onClick={() => router.push("/")}><LogIn size={15} /> Kembali ke log masuk</button>}
      >
        <div className="col gap14">
          <div className="note info">
            <div className="row between" style={{ gap: 10 }}>
              <div className="row" style={{ gap: 10 }}>
                <span style={{ width: 34, height: 34, borderRadius: 10, background: "#E1710E", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}><Check size={18} /></span>
                <div>
                  <div className="tiny faint">No. ahli</div>
                  <div className="w800 ink">{success?.refNo || "-"}</div>
                </div>
              </div>
              <Chip tone="warning" sm>Menunggu Pengesahan</Chip>
            </div>
          </div>
          <div className="small muted" style={{ lineHeight: 1.55 }}>
            Pasukan kami akan menyemak permohonan anda dalam tempoh 14 hari bekerja. Sila semak inbox/spam e-mel {success?.email || "anda"} untuk pengesahan pendaftaran ahli Parti Amanah Negara.
          </div>
        </div>
      </Modal>
    </div>
  );
}
