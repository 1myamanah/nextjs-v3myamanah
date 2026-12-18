"use client";

import React, { useRef, useState } from "react";
import { DatabaseBackup, Loader2, RotateCcw, Upload } from "lucide-react";
import { API, api } from "@/lib/client";
import { useApp } from "../AppProvider";
import { PageHead, PasswordModal } from "../ui";

function fileSizeLabel(n: number) {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.ceil(n / 1024)} KB`;
}

export function BackupPage() {
  const ctx = useApp();
  const [downloading, setDownloading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const download = async () => {
    setDownloading(true);
    try {
      const res = await fetch(`${API}/backup/download?token=${encodeURIComponent(ctx.token)}`, { headers: { Authorization: `Bearer ${ctx.token}` } });
      if (!res.ok) {
        let msg = "Gagal memuat turun sandaran.";
        try {
          const j = await res.json();
          if (j?.error) msg = j.error;
        } catch {}
        ctx.toast(msg, "error");
        setDownloading(false);
        return;
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const m = cd.match(/filename="?([^";]+)"?/i);
      const name = m ? m[1] : "myamanah_backup.sql";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      ctx.toast("Sandaran dimuat turun.");
    } catch {
      ctx.toast("Ralat tidak dijangka. Sila cuba lagi.", "error");
    }
    setDownloading(false);
  };

  const pick = (f: File | null) => {
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".sql")) {
      ctx.toast("Sila pilih fail sandaran (.sql) terlebih dahulu.", "error");
      return;
    }
    if (f.size > 40 * 1024 * 1024) {
      ctx.toast("Saiz fail sandaran melebihi 40MB.", "error");
      return;
    }
    setFile(f);
  };

  const restore = async (password: string): Promise<string | null> => {
    if (!file) return "Sila pilih fail sandaran (.sql) terlebih dahulu.";
    const data = await new Promise<string>((resolve) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ""));
      fr.readAsDataURL(file);
    });
    const r = await api("/backup/restore", { method: "POST", body: { user: ctx.user?.id, password, data }, scope: null });
    if (!r.ok) return r.error || "Ralat tidak dijangka. Sila cuba lagi.";
    ctx.toast(`Sandaran berjaya dipulihkan (${Number(r.data?.statements || 0)} penyataan).`);
    setPwOpen(false);
    setFile(null);
    return null;
  };

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Sistem · Sandaran"
        title="Sandaran & Pemulihan"
        sub="Muat turun salinan penuh pangkalan data atau pulihkan sistem daripada fail sandaran."
      />

      <div className="cols-2">
        <div className="card">
          <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
            <span className="nav-icon" style={{ background: "#FFF3E2", color: "#E1710E", width: 40, height: 40 }}><DatabaseBackup size={19} /></span>
            <div>
              <div className="card-title">Buat Sandaran</div>
              <div className="card-sub">Jana dan muat turun salinan penuh semua jadual pangkalan data dalam format .sql.</div>
            </div>
          </div>
          <div className="note info mt16">Simpan fail sandaran di lokasi yang selamat. Fail ini mengandungi keseluruhan data sistem.</div>
          <button className="btn block mt16" onClick={download} disabled={downloading}>
            {downloading ? <Loader2 size={15} className="spin" /> : <DatabaseBackup size={15} />} Muat Turun Sandaran
          </button>
        </div>

        <div className="card">
          <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
            <span className="nav-icon" style={{ background: "#FEE4E2", color: "#D92D20", width: 40, height: 40 }}><RotateCcw size={19} /></span>
            <div>
              <div className="card-title">Pulihkan Sandaran</div>
              <div className="card-sub">Pulihkan pangkalan data daripada fail sandaran MYAMANAH yang sah.</div>
            </div>
          </div>
          <div className="note danger mt16">Pemulihan akan menimpa data semasa. Pastikan anda mempunyai sandaran terkini sebelum meneruskan.</div>
          <input ref={inputRef} type="file" accept=".sql" style={{ display: "none" }} onChange={(e) => { pick(e.target.files?.[0] || null); e.target.value = ""; }} />
          <div className="row wrap mt16" style={{ gap: 10 }}>
            <button className="btn ghost" onClick={() => inputRef.current?.click()}>
              <Upload size={15} /> {file ? "Tukar Fail" : "Pilih Fail .sql"}
            </button>
            {file ? (
              <div className="col" style={{ gap: 2 }}>
                <span className="small w700 ink">{file.name}</span>
                <span className="tiny faint">{fileSizeLabel(file.size)}</span>
              </div>
            ) : (
              <span className="small faint">Tiada fail dipilih</span>
            )}
          </div>
          <button className="btn danger block mt16" disabled={!file} onClick={() => setPwOpen(true)}>
            <RotateCcw size={15} /> Pulihkan
          </button>
        </div>
      </div>

      <PasswordModal
        open={pwOpen}
        title="Pulihkan Sandaran"
        sub="Masukkan kata laluan akaun anda untuk mengesahkan pemulihan pangkalan data."
        confirmLabel="Pulihkan"
        danger
        onClose={() => setPwOpen(false)}
        onSubmit={restore}
      />
    </div>
  );
}
