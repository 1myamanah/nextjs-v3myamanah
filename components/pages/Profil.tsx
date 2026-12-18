"use client";

import React, { useRef, useState } from "react";
import { ImageUp, Loader2, LogOut, Save } from "lucide-react";
import { api, fmtDate } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Avatar, Chip, Field, PageHead } from "../ui";

export function ProfilPage() {
  const ctx = useApp();
  const u = ctx.user;
  const [form, setForm] = useState({
    name: u?.name || "",
    email: u?.email || "",
    tel: u?.tel || "",
    mykad: u?.mykad || "",
    address: u?.address || "",
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setBusy(true);
    setErrs({});
    const r = await api("/profile/update", { method: "POST", body: { user: u?.id, ...form }, scope: null });
    setBusy(false);
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      ctx.toast(r.error || "Gagal mengemas kini profil.", "error");
      return;
    }
    ctx.toast("Profil anda telah dikemas kini.");
    if (r.data?.user) ctx.setUser(r.data.user);
  };

  const pickAvatar = async (f: File | null) => {
    if (!f || !u?.id) return;
    if (f.size > 3 * 1024 * 1024) {
      ctx.toast("Saiz avatar melebihi 3MB.", "error");
      return;
    }
    setAvatarBusy(true);
    const data = await new Promise<string>((resolve) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ""));
      fr.readAsDataURL(f);
    });
    const r = await api("/users/avatar", { method: "POST", body: { user: u.id, id: u.id, data }, scope: null });
    setAvatarBusy(false);
    if (!r.ok) {
      ctx.toast(r.error || "Gagal memuat naik avatar.", "error");
      return;
    }
    ctx.toast("Avatar dikemas kini.");
    ctx.refreshMe();
  };

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Akaun · Profil"
        title="Profil Pengguna"
        sub="Kemas kini maklumat peribadi akaun anda."
        chip={<Chip tone="brand">{ctx.user?.type || "-"}</Chip>}
      />

      <div className="cols-7-5">
        <div className="card">
          <div className="card-title">Maklumat Profil</div>
          <div className="card-sub">Maklumat ini digunakan untuk log masuk dan pengesahan tindakan.</div>
          <div className="col gap14 mt16">
            <div className="row" style={{ gap: 14, alignItems: "center" }}>
              <Avatar name={u?.name} userId={u?.id} token={ctx.token} hasPhoto={!!u?.face_registered_at} size={60} useAsset />
              <div className="col" style={{ gap: 6 }}>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }} onChange={(e) => { pickAvatar(e.target.files?.[0] || null); e.target.value = ""; }} />
                <button className="btn ghost sm" onClick={() => fileRef.current?.click()} disabled={avatarBusy}>
                  {avatarBusy ? <Loader2 size={14} className="spin" /> : <ImageUp size={14} />} Tukar Avatar
                </button>
                <span className="tiny faint">JPG, PNG atau WEBP. Maksimum 3MB.</span>
              </div>
            </div>
            <Field label="Nama penuh" error={errs.name}>
              <input className={"input" + (errs.name ? " err" : "")} value={form.name} onChange={(e) => set("name", e.target.value.toUpperCase())} />
            </Field>
            <div className="form-grid">
              <Field label="E-mel" error={errs.email} hint="Hanya @gmail.com">
                <input className={"input" + (errs.email ? " err" : "")} value={form.email} onChange={(e) => set("email", e.target.value.toLowerCase())} />
              </Field>
              <Field label="Telefon" error={errs.tel} hint="Tanpa -">
                <input className={"input" + (errs.tel ? " err" : "")} value={form.tel} onChange={(e) => set("tel", e.target.value.replace(/[^\d+]/g, ""))} />
              </Field>
              <Field label="No. Kad Pengenalan" error={errs.mykad} hint="12 digit tanpa -">
                <input className={"input" + (errs.mykad ? " err" : "")} value={form.mykad} maxLength={12} onChange={(e) => set("mykad", e.target.value.replace(/\D/g, ""))} />
              </Field>
            </div>
            <Field label="Alamat" error={errs.address}>
              <textarea className={"textarea" + (errs.address ? " err" : "")} style={{ minHeight: 84 }} value={form.address} onChange={(e) => set("address", e.target.value)} />
            </Field>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="btn" style={{ background: "#E1710E" }} onClick={save} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : <Save size={15} />} Simpan Perubahan</button>
            </div>
          </div>
        </div>

        <div className="col gap16">
          <div className="card">
            <div className="card-title">Maklumat Akaun</div>
            <div className="mt12">
              <div className="kv"><span className="k">No. rujukan</span><span className="v">{u?.ref_no || "-"}</span></div>
              <div className="kv"><span className="k">Peranan</span><span className="v">{u?.role_name || u?.type || "-"}</span></div>
              <div className="kv"><span className="k">Status</span><span className="v">{u?.status || "-"}</span></div>
              <div className="kv"><span className="k">Akaun dicipta</span><span className="v">{u?.date_start ? fmtDate(u.date_start) : "-"}</span></div>
            </div>
            <button className="btn danger-soft block mt16" onClick={() => ctx.logout()}><LogOut size={15} /> Log Keluar</button>
          </div>
        </div>
      </div>
    </div>
  );
}
