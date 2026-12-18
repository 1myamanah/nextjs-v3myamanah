"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Building2, ImageUp, Loader2, Save } from "lucide-react";
import { API, api } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Field, Loader, PageHead, PasswordModal } from "../ui";

export function OrganisasiPage() {
  const ctx = useApp();
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    owner_name: "",
    owner_ref_no: "",
    owner_tel: "",
    owner_email: "",
    owner_web: "",
    owner_address: "",
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [pwOpen, setPwOpen] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoVer, setLogoVer] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await api("/project", { scope: null, token: ctx.token });
    if (r.ok) {
      const p = r.data?.project || {};
      setProject(p);
      setForm({
        owner_name: p.owner_name || "",
        owner_ref_no: p.owner_ref_no || "",
        owner_tel: p.owner_tel || "",
        owner_email: p.owner_email || "",
        owner_web: p.owner_web || "",
        owner_address: p.owner_address || "",
      });
    } else ctx.toast(r.error || "Gagal memuatkan maklumat organisasi.", "error");
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.token]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const pickLogo = async (f: File | null) => {
    if (!f) return;
    if (f.size > 3 * 1024 * 1024) {
      ctx.toast("Saiz logo melebihi 3MB.", "error");
      return;
    }
    setLogoBusy(true);
    const data = await new Promise<string>((resolve) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ""));
      fr.readAsDataURL(f);
    });
    const r = await api("/project/logo", { method: "POST", body: { kind: "owner", data }, scope: null });
    setLogoBusy(false);
    if (!r.ok) {
      ctx.toast(r.error || "Gagal memuat naik logo organisasi.", "error");
      return;
    }
    ctx.toast("Logo organisasi dikemas kini.");
    setLogoVer((v) => v + 1);
    const pr = await api("/project", { scope: null, token: ctx.token });
    if (pr.ok) {
      setProject(pr.data?.project || {});
      ctx.setProject(pr.data?.project || null);
    }
  };

  const doSave = async (password: string, _note: string): Promise<string | null> => {
    const r = await api("/project/owner", { method: "POST", body: { user: ctx.user?.id, ...form, password }, scope: null });
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      return r.error || "Gagal menyimpan maklumat organisasi.";
    }
    setErrs({});
    ctx.toast("Maklumat organisasi disimpan.");
    setPwOpen(false);
    ctx.setProject({ ...(project || {}), ...form });
    return null;
  };

  const logoUrl = project?.owner_logo ? `${API}/project/logo?kind=owner&v=${encodeURIComponent(project.owner_logo)}&t=${logoVer}` : "";

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Sistem · Organisasi"
        title="Organisasi"
        sub="Maklumat rasmi organisasi dan logo yang dipaparkan pada portal."
      />

      {loading && !project ? (
        <div className="card"><Loader /></div>
      ) : (
        <div className="cols-7-5">
          <div className="card">
            <div className="card-title">Maklumat Organisasi</div>
            <div className="card-sub">Butiran ini digunakan pada surat, e-mel dan halaman awam.</div>
            <div className="col gap14 mt16">
              <Field label="Nama organisasi" error={errs.owner_name}>
                <input className={"input" + (errs.owner_name ? " err" : "")} value={form.owner_name} placeholder="Contoh: PARTI AMANAH NEGARA" onChange={(e) => set("owner_name", e.target.value)} />
              </Field>
              <div className="form-grid">
                <Field label="No. pendaftaran" error={errs.owner_ref_no}>
                  <input className="input" value={form.owner_ref_no} placeholder="Pilihan" onChange={(e) => set("owner_ref_no", e.target.value)} />
                </Field>
                <Field label="No. telefon" error={errs.owner_tel}>
                  <input className={"input" + (errs.owner_tel ? " err" : "")} value={form.owner_tel} placeholder="Contoh: 03-12345678" onChange={(e) => set("owner_tel", e.target.value)} />
                </Field>
                <Field label="E-mel rasmi" error={errs.owner_email}>
                  <input className={"input" + (errs.owner_email ? " err" : "")} value={form.owner_email} placeholder="Contoh: info@amanahnegara.my" onChange={(e) => set("owner_email", e.target.value)} />
                </Field>
                <Field label="Laman web" error={errs.owner_web}>
                  <input className={"input" + (errs.owner_web ? " err" : "")} value={form.owner_web} placeholder="Contoh: https://amanahnegara.my" onChange={(e) => set("owner_web", e.target.value)} />
                </Field>
              </div>
              <Field label="Alamat berdaftar" error={errs.owner_address}>
                <textarea className={"textarea" + (errs.owner_address ? " err" : "")} style={{ minHeight: 90 }} value={form.owner_address} placeholder="Alamat berdaftar organisasi" onChange={(e) => set("owner_address", e.target.value)} />
              </Field>
              <div className="row" style={{ justifyContent: "flex-end" }}>
                <button className="btn" onClick={() => setPwOpen(true)}><Save size={15} /> Simpan</button>
              </div>
            </div>
          </div>

          <div className="col gap16">
            <div className="card">
              <div className="card-title">Logo Organisasi</div>
              <div className="card-sub">Dipaparkan pada halaman log masuk dan dokumen rasmi.</div>
              <div className="mt16" style={{ height: 180, borderRadius: 16, background: "#F6F7FA", border: "1px dashed #D0D5DD", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                {logoUrl ? (
                  <img src={logoUrl} alt="Logo organisasi" style={{ maxWidth: "80%", maxHeight: "80%", objectFit: "contain" }} />
                ) : (
                  <div className="col" style={{ alignItems: "center", gap: 8, color: "#98A2B3" }}>
                    <Building2 size={34} />
                    <span className="small">Belum ada logo dimuat naik</span>
                  </div>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }} onChange={(e) => { pickLogo(e.target.files?.[0] || null); e.target.value = ""; }} />
              <button className="btn ghost block mt16" onClick={() => fileRef.current?.click()} disabled={logoBusy}>
                {logoBusy ? <Loader2 size={15} className="spin" /> : <ImageUp size={15} />} Muat Naik Logo
              </button>
              <div className="tiny faint mt8">Format JPG, PNG atau WEBP. Maksimum 3MB.</div>
            </div>
          </div>
        </div>
      )}

      <PasswordModal
        open={pwOpen}
        title="Simpan Maklumat Organisasi"
        sub="Masukkan kata laluan akaun anda untuk mengesahkan perubahan."
        confirmLabel="Simpan"
        onClose={() => setPwOpen(false)}
        onSubmit={doSave}
      />
    </div>
  );
}
