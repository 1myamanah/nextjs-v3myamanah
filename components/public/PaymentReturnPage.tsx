"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Home, Hourglass, Loader2, RefreshCw } from "lucide-react";
import { api, fmtRM, getQueryParam } from "@/lib/client";
import { Chip, LogoMark, Wordmark } from "../ui";

export function PaymentReturnPage() {
  const router = useRouter();
  const [billCode, setBillCode] = useState("");
  const [status, setStatus] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const bc = getQueryParam("billcode").trim();
    setBillCode(bc);
    if (!bc) {
      setError("Maklumat pembayaran tidak lengkap.");
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const r = await api(`/toyyibpay/status?billcode=${encodeURIComponent(bc)}`, { scope: null, token: "" });
      if (cancelled) return;
      if (r.ok && r.data) setStatus(r.data);
      else setError(r.error || "Status pembayaran tidak dapat disemak. Sila cuba lagi.");
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const reload = useCallback(async () => {
    if (!billCode) return;
    setLoading(true);
    setError(null);
    const r = await api(`/toyyibpay/status?billcode=${encodeURIComponent(billCode)}`, { scope: null, token: "" });
    if (r.ok && r.data) setStatus(r.data);
    else setError(r.error || "Status pembayaran tidak dapat disemak. Sila cuba lagi.");
    setLoading(false);
  }, [billCode]);

  const goHome = () => router.push("/");
  const paid = !!status && (status.paid === true || Number(status.paid) === 1);

  const header = (
    <div className="row between" style={{ gap: 10, marginBottom: 22 }}>
      <div className="row" style={{ gap: 10 }}>
        <LogoMark size={34} />
        <Wordmark size={17} />
      </div>
      <button className="btn ghost sm" onClick={goHome}>Laman utama</button>
    </div>
  );

  return (
    <div className="public-page">
      <div className="public-card">
        <div className="public-card-body">
          {header}
          {loading ? (
            <div className="col" style={{ alignItems: "center", padding: "36px 0 44px" }}>
              <Loader2 size={28} className="spin" color="#E1710E" />
              <div className="small muted mt16">Mengesahkan status pembayaran anda...</div>
            </div>
          ) : error ? (
            <div>
              <div style={{ width: 52, height: 52, borderRadius: 14, background: "#FEE4E2", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <AlertCircle size={26} color="#D92D20" />
              </div>
              <div className="h2 mt16" style={{ fontSize: 24 }}>Status tidak dapat disemak</div>
              <div className="small muted mt8">{error}</div>
              {billCode ? <button className="btn block mt20" onClick={reload}><RefreshCw size={15} /> Cuba semak semula</button> : null}
              <button className="btn ghost block mt12" onClick={goHome}><Home size={15} /> Kembali ke laman utama</button>
            </div>
          ) : status ? (
            <div className="col" style={{ alignItems: "center" }}>
              <div style={{ width: 64, height: 64, borderRadius: "50%", background: paid ? "#D1FADF" : "#FEF0C7", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {paid ? <Check size={34} color="#0E9F6E" /> : <Hourglass size={30} color="#B54708" />}
              </div>
              <div className="h2 mt16" style={{ textAlign: "center", fontSize: 24 }}>{paid ? "Pembayaran Berjaya" : "Pembayaran Belum Berjaya"}</div>
              <div className="small muted mt8" style={{ textAlign: "center", lineHeight: 1.55 }}>
                {paid
                  ? "Pembayaran FPX anda telah diterima. Rekod yuran keahlian telah dikemas kini dengan status PAID."
                  : "Pembayaran belum selesai atau tidak berjaya. Rekod yuran keahlian disimpan dengan status WAITING."}
              </div>
              <div className="note info mt20" style={{ width: "100%" }}>
                <div className="kv"><span className="k">No. ahli</span><span className="v">{status.ref_no || "—"}</span></div>
                <div className="kv"><span className="k">Yuran</span><span className="v">{status.fee_name || "Yuran keahlian"}</span></div>
                <div className="kv"><span className="k">Jumlah</span><span className="v">{fmtRM(status.rm)}</span></div>
                <div className="kv"><span className="k">Kod bil</span><span className="v">{status.bill_code || billCode}</span></div>
                <div className="kv">
                  <span className="k">Status yuran</span>
                  <span className="v"><Chip tone={paid ? "success" : "warning"} sm>{status.status || (paid ? "PAID" : "WAITING")}</Chip></span>
                </div>
              </div>
              {!paid ? <button className="btn block mt20" onClick={reload}><RefreshCw size={15} /> Semak status semula</button> : null}
              <button className="btn ghost block mt12" onClick={goHome}><Home size={15} /> Kembali ke laman utama</button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
