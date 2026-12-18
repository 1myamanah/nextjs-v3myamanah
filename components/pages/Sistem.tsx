"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CloudUpload, ImageUp, Loader2, Save, ShieldCheck } from "lucide-react";
import { API, api } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Chip, Field, Loader, PageHead, PasswordModal, Picker } from "../ui";

const BASIC_FIELDS = [
  "smtp_host", "smtp_port", "smtp_email", "ftp_host", "ftp_port", "ftp_encryption", "ftp_username",
  "db_host", "db_name", "db_user",
];
const FIREBASE_FIELDS = [
  "firebase_project_id", "firebase_api_key", "firebase_auth_domain", "firebase_app_id",
  "firebase_sender_id", "firebase_measurement_id",
  "sqlconnect_service_id", "sqlconnect_location", "sqlconnect_instance_id", "sqlconnect_database",
];

type PwAction = "" | "basic" | "live" | "apis" | "firebase";

export function SistemPage() {
  const ctx = useApp();
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [pwAction, setPwAction] = useState<PwAction>("");
  const [basic, setBasic] = useState<Record<string, string>>({ iso: "", name: "", version: "" });
  const [pwFields, setPwFields] = useState({ smtp_passw: "", ftp_passw: "", db_passw: "" });
  const [apis, setApis] = useState({ ivoter_api_url: "", ivoter_api_key: "", sisAhliV1_api_url: "", sisAhliV1_api_key: "" });
  const [fb, setFb] = useState<Record<string, string>>({});
  const [saJson, setSaJson] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoVer, setLogoVer] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const apply = (s: any) => {
    setSettings(s || {});
    const b: Record<string, string> = {};
    for (const k of ["iso", "name", "version", ...BASIC_FIELDS]) b[k] = String(s?.[k] ?? "");
    setBasic(b);
    setApis({
      ivoter_api_url: String(s?.ivoter_api_url ?? ""),
      ivoter_api_key: "",
      sisAhliV1_api_url: String(s?.sisAhliV1_api_url ?? ""),
      sisAhliV1_api_key: "",
    });
    const f: Record<string, string> = {};
    for (const k of FIREBASE_FIELDS) f[k] = String(s?.[k] ?? "");
    setFb(f);
    setSaJson("");
  };

  const load = useCallback(async () => {
    setLoading(true);
    const r = await api(`/system/settings?user=${ctx.user?.id || 0}`, { scope: null });
    if (r.ok) apply(r.data?.settings || {});
    else ctx.toast(r.error || "Gagal memuatkan tetapan sistem.", "error");
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const uploadLogo = async (f: File | null) => {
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
    const r = await api("/project/logo", { method: "POST", body: { kind: "project", data }, scope: null });
    setLogoBusy(false);
    if (!r.ok) {
      ctx.toast(r.error || "Logo gagal dimuat naik. Sila cuba lagi.", "error");
      return;
    }
    ctx.toast("Logo projek berjaya dimuat naik.");
    setSettings((s: any) => ({ ...(s || {}), logo: r.data?.logo || s?.logo }));
    setLogoVer((v) => v + 1);
  };

  const submit = async (password: string, _note: string): Promise<string | null> => {
    const action = pwAction;
    let r;
    if (action === "live") {
      const next = String(settings?._live || "YES").toUpperCase() === "YES" ? "NO" : "YES";
      r = await api("/system/live", { method: "POST", body: { user: ctx.user?.id, live: next, password }, scope: null });
    } else if (action === "basic") {
      const body: Record<string, any> = { user: ctx.user?.id, password, ...basic, ...pwFields };
      for (const k of ["smtp_passw", "ftp_passw", "db_passw"]) if (!body[k]) delete body[k];
      r = await api("/system/basic", { method: "POST", body, scope: null });
    } else if (action === "apis") {
      const body: Record<string, any> = { user: ctx.user?.id, password, ...apis };
      if (!body.ivoter_api_key) delete body.ivoter_api_key;
      if (!body.sisAhliV1_api_key) delete body.sisAhliV1_api_key;
      r = await api("/system/apis", { method: "POST", body, scope: null });
    } else if (action === "firebase") {
      const body: Record<string, any> = { user: ctx.user?.id, password, ...fb };
      if (saJson.trim()) body.firebase_service_account = saJson.trim();
      r = await api("/system/firebase", { method: "POST", body, scope: null });
    } else return null;
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      return r.error || "Ralat tidak dijangka. Sila cuba lagi.";
    }
    setErrs({});
    apply(r.data?.settings || settings);
    const msg =
      action === "live"
        ? `Sistem kini dalam mod ${String(r.data?.settings?._live || "").toUpperCase() === "YES" ? "LIVE" : "MAINTENANCE"}.`
        : action === "basic"
        ? "Tetapan asas berjaya disimpan."
        : action === "apis"
        ? "Tetapan API berjaya disimpan."
        : "Tetapan Firebase berjaya disimpan.";
    ctx.toast(msg);
    if (action === "live") ctx.setProject(r.data?.settings ? { ...(ctx.project || {}), _live: r.data.settings._live } : ctx.project);
    setPwAction("");
    return null;
  };

  const live = String(settings?._live || "").toUpperCase() === "YES";
  const logoUrl = settings?.logo ? `${API}/project/logo?kind=project&v=${encodeURIComponent(settings.logo)}&t=${logoVer}` : "";
  const setB = (k: string, v: string) => setBasic((s) => ({ ...s, [k]: v }));
  const setPw = (k: string, v: string) => setPwFields((s) => ({ ...s, [k]: v }));
  const setF = (k: string, v: string) => setFb((s) => ({ ...s, [k]: v }));

  const pwTitle =
    pwAction === "live"
      ? live
        ? "Masuk Mod MAINTENANCE"
        : "Hidupkan Mod LIVE"
      : pwAction === "basic"
      ? "Simpan Tetapan Asas"
      : pwAction === "apis"
      ? "Simpan Tetapan API"
      : "Simpan Tetapan Firebase";
  const pwSub =
    pwAction === "live"
      ? live
        ? "Semua pengguna akan dilog keluar dan tidak boleh log masuk semasa mod penyelenggaraan."
        : "Sistem akan beroperasi seperti biasa dan semua pengguna boleh log masuk semula."
      : "Masukkan kata laluan akaun anda untuk mengesahkan perubahan.";

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Sistem · Tetapan Sistem"
        title="Tetapan Sistem"
        sub="Konfigurasi asas sistem, pangkalan data, pelayan mel, API luaran dan Firebase."
        chip={settings ? <Chip tone={live ? "success" : "warning"}>{live ? "LIVE" : "MAINTENANCE"}</Chip> : undefined}
      />

      {loading && !settings ? (
        <div className="card"><Loader /></div>
      ) : (
        <div className="col gap16">
          <div className="card">
            <div className="card-title">Basic Setting</div>
            <div className="card-sub">Identiti projek, logo dan mod operasi sistem.</div>
            {errs._general ? <div className="note danger mt12">{errs._general}</div> : null}
            <div className="form-grid mt16">
              <Field label="Nama projek" error={errs.name}>
                <input className={"input" + (errs.name ? " err" : "")} value={basic.name || ""} onChange={(e) => setB("name", e.target.value)} />
              </Field>
              <Field label="ISO projek" error={errs.iso}>
                <input className={"input" + (errs.iso ? " err" : "")} value={basic.iso || ""} onChange={(e) => setB("iso", e.target.value)} />
              </Field>
              <Field label="Versi" error={errs.version}>
                <input className={"input" + (errs.version ? " err" : "")} value={basic.version || ""} onChange={(e) => setB("version", e.target.value)} />
              </Field>
              <Field label="Mod sistem">
                <div className="row wrap">
                  <Chip tone={live ? "success" : "neutral"}>{live ? "LIVE" : "MAINTENANCE"}</Chip>
                  <button className={"btn sm " + (live ? "ghost" : "success")} onClick={() => { setErrs({}); setPwAction("live"); }}>
                    {live ? "Masuk Mod MAINTENANCE" : "Hidupkan Mod LIVE"}
                  </button>
                </div>
              </Field>
            </div>
            <div className="mt16">
              <div className="micro mb8">LOGO PROJEK</div>
              <div className="row wrap" style={{ gap: 14 }}>
                <div style={{ width: 110, height: 110, borderRadius: 16, background: "#F6F7FA", border: "1px dashed #D0D5DD", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                  {logoUrl ? <img src={logoUrl} alt="Logo projek" style={{ maxWidth: "82%", maxHeight: "82%", objectFit: "contain" }} /> : <span className="tiny faint">Tiada logo</span>}
                </div>
                <div className="col" style={{ justifyContent: "center", gap: 8 }}>
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }} onChange={(e) => { uploadLogo(e.target.files?.[0] || null); e.target.value = ""; }} />
                  <button className="btn ghost sm" onClick={() => fileRef.current?.click()} disabled={logoBusy}>
                    {logoBusy ? <Loader2 size={14} className="spin" /> : <ImageUp size={14} />} {settings?.logo ? "Tukar Logo" : "Muat Naik"}
                  </button>
                  <span className="tiny faint">Dipaparkan pada dokumen PDF, eksport dan laporan projek. Maksimum 3MB.</span>
                </div>
              </div>
            </div>
            <div className="row mt16" style={{ justifyContent: "flex-end" }}>
              <button className="btn" onClick={() => { setErrs({}); setPwAction("basic"); }}><Save size={15} /> Simpan</button>
            </div>
          </div>

          <div className="cols-2">
            <div className="card">
              <div className="card-title">DB Setting</div>
              <div className="card-sub">Sambungan pangkalan data utama sistem.</div>
              <div className="col gap14 mt16">
                <Field label="DB host" error={errs.db_host}>
                  <input className={"input" + (errs.db_host ? " err" : "")} value={basic.db_host || ""} placeholder="localhost" onChange={(e) => setB("db_host", e.target.value)} />
                </Field>
                <Field label="Nama pangkalan data" error={errs.db_name}>
                  <input className={"input" + (errs.db_name ? " err" : "")} value={basic.db_name || ""} placeholder="v3myamanah" onChange={(e) => setB("db_name", e.target.value)} />
                </Field>
                <Field label="Nama pengguna DB" error={errs.db_user}>
                  <input className={"input" + (errs.db_user ? " err" : "")} value={basic.db_user || ""} placeholder="root" onChange={(e) => setB("db_user", e.target.value)} />
                </Field>
                <Field label="Kata laluan DB" hint={settings?.has_db_passw ? "Kata laluan tersimpan. Biarkan kosong untuk kekalkan." : "Belum ditetapkan."}>
                  <input className="input" type="password" value={pwFields.db_passw} placeholder="Biarkan kosong untuk kekalkan" onChange={(e) => setPw("db_passw", e.target.value)} />
                </Field>
              </div>
            </div>

            <div className="card">
              <div className="card-title">SMTP Setting</div>
              <div className="card-sub">Pelayan mel keluar untuk notifikasi dan e-mel sistem.</div>
              <div className="col gap14 mt16">
                <div className="form-grid">
                  <Field label="SMTP host" error={errs.smtp_host}>
                    <input className={"input" + (errs.smtp_host ? " err" : "")} value={basic.smtp_host || ""} placeholder="mail.myamanah.my" onChange={(e) => setB("smtp_host", e.target.value)} />
                  </Field>
                  <Field label="Port" error={errs.smtp_port}>
                    <input className={"input" + (errs.smtp_port ? " err" : "")} value={basic.smtp_port || ""} placeholder="465" onChange={(e) => setB("smtp_port", e.target.value)} />
                  </Field>
                </div>
                <Field label="E-mel SMTP" error={errs.smtp_email}>
                  <input className={"input" + (errs.smtp_email ? " err" : "")} value={basic.smtp_email || ""} placeholder="sekretariat@amanah.org.my" onChange={(e) => setB("smtp_email", e.target.value)} />
                </Field>
                <Field label="Kata laluan SMTP" hint={settings?.has_smtp_passw ? "Kata laluan tersimpan. Biarkan kosong untuk kekalkan." : "Belum ditetapkan."}>
                  <input className="input" type="password" value={pwFields.smtp_passw} placeholder="Biarkan kosong untuk kekalkan" onChange={(e) => setPw("smtp_passw", e.target.value)} />
                </Field>
              </div>
            </div>

            <div className="card">
              <div className="card-title">FTP Setting</div>
              <div className="card-sub">Akses pelayan fail untuk muat naik dan sandaran sistem.</div>
              <div className="col gap14 mt16">
                <div className="form-grid">
                  <Field label="FTP host" error={errs.ftp_host}>
                    <input className={"input" + (errs.ftp_host ? " err" : "")} value={basic.ftp_host || ""} placeholder="ftp.myamanah.my" onChange={(e) => setB("ftp_host", e.target.value)} />
                  </Field>
                  <Field label="Port" error={errs.ftp_port}>
                    <input className={"input" + (errs.ftp_port ? " err" : "")} value={basic.ftp_port || ""} placeholder="21" onChange={(e) => setB("ftp_port", e.target.value)} />
                  </Field>
                </div>
                <Field label="Penyulitan" error={errs.ftp_encryption}>
                  <Picker
                    value={basic.ftp_encryption || ""}
                    onChange={(v) => setB("ftp_encryption", String(v))}
                    placeholder="Pilih penyulitan"
                    options={[{ value: "", label: "Tiada" }, { value: "ftp", label: "ftp" }, { value: "ftps", label: "ftps" }]}
                  />
                </Field>
                <Field label="Nama pengguna FTP" error={errs.ftp_username}>
                  <input className={"input" + (errs.ftp_username ? " err" : "")} value={basic.ftp_username || ""} onChange={(e) => setB("ftp_username", e.target.value)} />
                </Field>
                <Field label="Kata laluan FTP" hint={settings?.has_ftp_passw ? "Kata laluan tersimpan. Biarkan kosong untuk kekalkan." : "Belum ditetapkan."}>
                  <input className="input" type="password" value={pwFields.ftp_passw} placeholder="Biarkan kosong untuk kekalkan" onChange={(e) => setPw("ftp_passw", e.target.value)} />
                </Field>
              </div>
            </div>

            <div className="card">
              <div className="card-title">iVoter &amp; Sistem Keahlian V1</div>
              <div className="card-sub">Kelayakan pengundi SPR dan rekod keahlian rasmi untuk pengesahan ahli.</div>
              <div className="col gap14 mt16">
                <Field label="iVoter API URL" error={errs.ivoter_api_url}>
                  <input className={"input" + (errs.ivoter_api_url ? " err" : "")} value={apis.ivoter_api_url} placeholder="https://" onChange={(e) => setApis((a) => ({ ...a, ivoter_api_url: e.target.value }))} />
                </Field>
                <Field label="iVoter API Key" error={errs.ivoter_api_key} hint={settings?.has_ivoter_api_key ? "Kunci tersimpan. Biarkan kosong untuk kekalkan." : undefined}>
                  <input className="input" type="password" value={apis.ivoter_api_key} placeholder="Biarkan kosong untuk kekalkan" onChange={(e) => setApis((a) => ({ ...a, ivoter_api_key: e.target.value }))} />
                </Field>
                <Field label="Sistem Keahlian V1 API URL" error={errs.sisAhliV1_api_url}>
                  <input className={"input" + (errs.sisAhliV1_api_url ? " err" : "")} value={apis.sisAhliV1_api_url} placeholder="https://" onChange={(e) => setApis((a) => ({ ...a, sisAhliV1_api_url: e.target.value }))} />
                </Field>
                <Field label="Sistem Keahlian V1 API Key" error={errs.sisAhliV1_api_key} hint={settings?.has_sisAhliV1_api_key ? "Kunci tersimpan. Biarkan kosong untuk kekalkan." : undefined}>
                  <input className="input" type="password" value={apis.sisAhliV1_api_key} placeholder="Biarkan kosong untuk kekalkan" onChange={(e) => setApis((a) => ({ ...a, sisAhliV1_api_key: e.target.value }))} />
                </Field>
                <div className="row" style={{ justifyContent: "flex-end" }}>
                  <button className="btn" onClick={() => { setErrs({}); setPwAction("apis"); }}><Save size={15} /> Simpan Tetapan API</button>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="row between wrap">
              <div>
                <div className="card-title">Firebase &amp; SQL Connect</div>
                <div className="card-sub">Firebase Authentication &amp; SQL Connect.</div>
              </div>
              <Chip tone={settings?.firebase_enabled ? "success" : "neutral"}>{settings?.firebase_enabled ? "FIREBASE AKTIF" : "FIREBASE BELUM AKTIF"}</Chip>
            </div>
            <div className="form-grid mt16">
              <Field label="Firebase project ID" error={errs.firebase_project_id}>
                <input className={"input" + (errs.firebase_project_id ? " err" : "")} value={fb.firebase_project_id || ""} placeholder="myamanah-prod" onChange={(e) => setF("firebase_project_id", e.target.value)} />
              </Field>
              <Field label="Web API key" error={errs.firebase_api_key}>
                <input className={"input" + (errs.firebase_api_key ? " err" : "")} value={fb.firebase_api_key || ""} placeholder="AIza..." onChange={(e) => setF("firebase_api_key", e.target.value)} />
              </Field>
              <Field label="Auth domain" error={errs.firebase_auth_domain}>
                <input className="input" value={fb.firebase_auth_domain || ""} placeholder="myamanah-prod.firebaseapp.com" onChange={(e) => setF("firebase_auth_domain", e.target.value)} />
              </Field>
              <Field label="App ID" error={errs.firebase_app_id}>
                <input className={"input" + (errs.firebase_app_id ? " err" : "")} value={fb.firebase_app_id || ""} placeholder="1:123:web:abc" onChange={(e) => setF("firebase_app_id", e.target.value)} />
              </Field>
              <Field label="Messaging sender ID" error={errs.firebase_sender_id}>
                <input className={"input" + (errs.firebase_sender_id ? " err" : "")} value={fb.firebase_sender_id || ""} placeholder="1234567890" onChange={(e) => setF("firebase_sender_id", e.target.value)} />
              </Field>
              <Field label="Measurement ID" error={errs.firebase_measurement_id}>
                <input className="input" value={fb.firebase_measurement_id || ""} placeholder="G-XXXXXXX" onChange={(e) => setF("firebase_measurement_id", e.target.value)} />
              </Field>
              <Field label="SQL Connect service ID" error={errs.sqlconnect_service_id}>
                <input className="input" value={fb.sqlconnect_service_id || ""} placeholder="v3myamanah-service" onChange={(e) => setF("sqlconnect_service_id", e.target.value)} />
              </Field>
              <Field label="Lokasi" error={errs.sqlconnect_location}>
                <input className="input" value={fb.sqlconnect_location || ""} placeholder="asia-southeast1" onChange={(e) => setF("sqlconnect_location", e.target.value)} />
              </Field>
              <Field label="Cloud SQL instance ID" error={errs.sqlconnect_instance_id}>
                <input className="input" value={fb.sqlconnect_instance_id || ""} placeholder="v3myamanah" onChange={(e) => setF("sqlconnect_instance_id", e.target.value)} />
              </Field>
              <Field label="Nama pangkalan data" error={errs.sqlconnect_database}>
                <input className="input" value={fb.sqlconnect_database || ""} placeholder="v3myamanah" onChange={(e) => setF("sqlconnect_database", e.target.value)} />
              </Field>
              <Field
                label="Service account JSON"
                className="span2"
                error={errs.firebase_service_account}
                hint={settings?.has_firebase_service_account ? `Akaun servis: ${settings.firebase_service_account_email || "-"}. Biarkan kosong untuk kekalkan.` : "Tampal kandungan fail JSON service account."}
              >
                <textarea className={"textarea" + (errs.firebase_service_account ? " err" : "")} style={{ minHeight: 110, fontFamily: "monospace", fontSize: 11 }} value={saJson} placeholder='{"client_email": "...", "private_key": "..."}' onChange={(e) => setSaJson(e.target.value)} />
              </Field>
            </div>
            <div className="row mt16" style={{ justifyContent: "flex-end" }}>
              <button className="btn" onClick={() => { setErrs({}); setPwAction("firebase"); }}><ShieldCheck size={15} /> Simpan Tetapan Firebase</button>
            </div>
          </div>

          <div className="note info">
            <CloudUpload size={16} /> Sandaran dan pemulihan pangkalan data boleh diurus melalui menu <b>Sandaran &amp; Pemulihan</b>.
          </div>
        </div>
      )}

      <PasswordModal
        open={!!pwAction}
        title={pwTitle}
        sub={pwSub}
        confirmLabel="Sahkan & Simpan"
        danger={pwAction === "live" && live}
        onClose={() => setPwAction("")}
        onSubmit={submit}
      />
    </div>
  );
}
