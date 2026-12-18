"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowLeftRight, FileText, ImageUp, Loader2, Plus, Save, Trash2, UserMinus, UserPlus, Users } from "lucide-react";
import { api, fmtDate, fmtRM } from "@/lib/client";
import { exportTablePdf } from "@/lib/pdf";
import { useApp } from "../AppProvider";
import { Avatar, Chip, Field, Loader, Modal, PageHead, PasswordModal, Picker, StatusChip } from "../ui";

const LEVELS = ["NASIONAL", "NEGERI", "KAWASAN", "CAWANGAN"] as const;

export function KeahlianDetail({ id }: { id: number }) {
  const ctx = useApp();
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [states, setStates] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [all, setAll] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", email: "", tel: "", mykad: "", state: "", address: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [pwOpen, setPwOpen] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarVer, setAvatarVer] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const [tukarOpen, setTukarOpen] = useState(false);
  const [berhentiOpen, setBerhentiOpen] = useState(false);
  const [hapusOpen, setHapusOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [u, s, p, l] = await Promise.all([
      api(`/users/${id}`, { scope: null }),
      api("/states", { scope: null }),
      api(`/profile/lokaliti?user=${id}`, { scope: null }),
      api("/lokaliti", { scope: null }),
    ]);
    if (u.ok && u.data?.user) {
      const row = u.data.user;
      setUser(row);
      setForm({
        name: row.name || "",
        email: row.email || "",
        tel: row.tel || "",
        mykad: row.mykad || "",
        state: row.state_id ? String(row.state_id) : "",
        address: row.address || "",
      });
    } else ctx.toast(u.error || "Ahli tidak ditemui.", "error");
    if (s.ok) setStates(s.data?.states || []);
    if (p.ok) setProfile(p.data || null);
    if (l.ok) setAll(l.data?.lokaliti || []);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (password: string): Promise<string | null> => {
    const r = await api("/users/update", {
      method: "POST",
      body: { user: ctx.user?.id, id, password, ...form },
      scope: null,
    });
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      if (r.data?.errors?.password) return r.data.errors.password;
      ctx.toast(r.error || "Gagal menyimpan perubahan.", "error");
      return null;
    }
    setErrs({});
    setPwOpen(false);
    ctx.toast("Maklumat ahli dikemas kini.");
    if (r.data?.user) setUser(r.data.user);
    return null;
  };

  const pickAvatar = async (f: File | null) => {
    if (!f) return;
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
    const r = await api("/users/avatar", { method: "POST", body: { user: ctx.user?.id, id, data }, scope: null });
    setAvatarBusy(false);
    if (!r.ok) {
      ctx.toast(r.error || "Gagal memuat naik avatar.", "error");
      return;
    }
    ctx.toast("Avatar ahli dikemas kini.");
    setAvatarVer((v) => v + 1);
    const u = await api(`/users/${id}`, { scope: null });
    if (u.ok && u.data?.user) setUser(u.data.user);
  };

  const pdf = async () => {
    if (!user) return;
    const ak = profile?.lokaliti;
    const rows: (string | number)[][] = [
      ["No. ahli", user.ref_no || "-"],
      ["Nama penuh", user.name || "-"],
      ["No. Kad Pengenalan", user.mykad || "-"],
      ["E-mel", user.email || "-"],
      ["No. telefon", user.tel || "-"],
      ["Alamat", user.address || "-"],
      ["Peranan", user.role_name || user.type || "-"],
      ["Pertubuhan", ak ? `${ak.name} (${ak.type_name || "-"})` : user.lokaliti_name || "-"],
      ["Ahli sejak", user.date_start ? fmtDate(user.date_start) : "-"],
    ];
    await exportTablePdf("Profil Ahli", ["Maklumat", "Butiran"], rows, `profil-ahli-${String(user.ref_no || id).replace(/[^A-Za-z0-9_-]/g, "-")}.pdf`, `${user.name || ""} · ${user.ref_no || ""}`);
  };

  if (loading && !user) return <div className="card"><Loader label="Memuatkan profil ahli..." /></div>;
  if (!user) {
    return (
      <div className="col gap16">
        <button className="btn ghost sm" style={{ width: "fit-content" }} onClick={() => router.push("/keahlian")}><ArrowLeft size={14} /> Kembali</button>
        <div className="card"><div className="empty">Ahli tidak ditemui.</div></div>
      </div>
    );
  }

  const activeLok: any[] = profile?.lokalitis || [];
  const activeIds = new Set<number>(activeLok.map((l: any) => Number(l.id)));
  const pending = profile?.pending;

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Keahlian · Profil Ahli"
        title={user.name || "Ahli"}
        sub={`No. ahli ${user.ref_no || "-"} · ${user.role_name || "-"} · ${user.lokaliti_name || "-"}`}
        chip={<StatusChip status={user.status} />}
        actions={<button className="btn ghost sm" onClick={() => router.push("/keahlian")}><ArrowLeft size={14} /> Kembali</button>}
      />

      <div className="row between wrap" style={{ gap: 10 }}>
        <div className="small muted">Kemas kini maklumat dengan butang Simpan di atas.</div>
        <div className="row" style={{ gap: 8 }}>
          <button className="icon-btn outline" title="Muat turun PDF profil" onClick={pdf}><FileText size={17} /></button>
          <button className="btn" style={{ background: "#E1710E" }} onClick={() => { setErrs({}); setPwOpen(true); }}><Save size={15} /> Simpan Perubahan</button>
        </div>
      </div>

      <div className="cols-7-5">
        <div className="card">
          <div className="card-title">Maklumat Ahli</div>
          <div className="card-sub">Butiran peribadi dan hubungan ahli.</div>
          <div className="row mt16" style={{ gap: 14, alignItems: "center" }}>
            <Avatar name={user.name} userId={user.id} token={ctx.token} hasPhoto={!!user.face_registered_at} size={64} useAsset />
            <div className="col" style={{ gap: 6 }}>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }} onChange={(e) => { pickAvatar(e.target.files?.[0] || null); e.target.value = ""; }} />
              <button className="btn ghost sm" onClick={() => fileRef.current?.click()} disabled={avatarBusy}>
                {avatarBusy ? <Loader2 size={14} className="spin" /> : <ImageUp size={14} />} Muat Naik Avatar
              </button>
              <span className="tiny faint">JPG, PNG atau WEBP. Maksimum 3MB.</span>
            </div>
          </div>
          <div className="col gap14 mt16">
            <Field label="Nama penuh" error={errs.name}>
              <input className={"input" + (errs.name ? " err" : "")} value={form.name} onChange={(e) => set("name", e.target.value.toUpperCase())} />
            </Field>
            <div className="form-grid">
              <Field label="E-mel" error={errs.email} hint="Hanya @gmail.com">
                <input className={"input" + (errs.email ? " err" : "")} value={form.email} onChange={(e) => set("email", e.target.value)} />
              </Field>
              <Field label="No. telefon" error={errs.tel} hint="Tanpa -">
                <input className={"input" + (errs.tel ? " err" : "")} value={form.tel} onChange={(e) => set("tel", e.target.value.replace(/[^\d+]/g, ""))} />
              </Field>
              <Field label="No. Kad Pengenalan" error={errs.mykad} hint="12 digit tanpa -">
                <input className={"input" + (errs.mykad ? " err" : "")} value={form.mykad} maxLength={12} onChange={(e) => set("mykad", e.target.value.replace(/\D/g, ""))} />
              </Field>
              <Field label="Negeri" error={errs.state}>
                <Picker value={form.state} onChange={(v) => set("state", String(v))} placeholder="Pilih negeri" options={states.map((s) => ({ value: String(s.id), label: s.name, detail: s.code }))} />
              </Field>
            </div>
            <Field label="Alamat" error={errs.address}>
              <textarea className={"textarea" + (errs.address ? " err" : "")} style={{ minHeight: 84 }} value={form.address} onChange={(e) => set("address", e.target.value)} />
            </Field>
            <div className="tiny faint">Avatar semasa: {user.face_registered_at ? `dikemas kini ${fmtDate(user.face_registered_at)}` : "tiada"}{avatarVer ? "" : ""}</div>
          </div>
        </div>

        <div className="col gap16">
          <div className="card">
            <div className="row between">
              <div className="card-title">Hierarki Pertubuhan Ahli</div>
              {pending ? <Chip tone="warning" sm>MENUNGGU KELULUSAN</Chip> : null}
            </div>
            <div className="card-sub">Keahlian aktif dan peranan dalam pertubuhan.</div>
            <div className="col gap8 mt16">
              {activeLok.length === 0 ? (
                <div className="empty" style={{ padding: 14 }}>Tiada keahlian pertubuhan aktif.</div>
              ) : (
                activeLok.map((l) => (
                  <div key={l.id} className="note">
                    <div className="row between" style={{ gap: 8 }}>
                      <div style={{ minWidth: 0 }}>
                        <div className="w700 ink" style={{ fontSize: 12.5 }}>{l.name}</div>
                        <div className="tiny faint mt4">{l.iso || "-"} · {l.role_name || "-"}</div>
                      </div>
                      <Chip tone="info" sm>{l.type_name || "-"}</Chip>
                    </div>
                  </div>
                ))
              )}
              {pending ? <div className="note warn small">Permohonan tukar ke {pending.name} sedang menunggu kelulusan{pending.date ? ` (${fmtDate(pending.date)})` : ""}.</div> : null}
            </div>
            <div className="kv mt16"><span className="k">No. ahli</span><span className="v">{user.ref_no || "-"}</span></div>
            <div className="kv"><span className="k">Ahli sejak</span><span className="v">{user.date_start ? fmtDate(user.date_start) : "-"}</span></div>
            <div className="kv"><span className="k">Peranan</span><span className="v">{user.role_name || user.type || "-"}</span></div>
          </div>

          <div className="card">
            <div className="card-title">Tindakan</div>
            <div className="card-sub">Permohonan dan tindakan keahlian ahli.</div>
            <div className="col gap10 mt16">
              <button className="btn block" style={{ background: "#1570EF" }} onClick={() => setTukarOpen(true)}><ArrowLeftRight size={15} /> Mohon Tukar Pertubuhan</button>
              <button className="btn block" style={{ background: "#FEF0C7", color: "#B54708" }} onClick={() => setBerhentiOpen(true)}><UserMinus size={15} /> Mohon Berhenti Keahlian</button>
              <button className="btn danger block" onClick={() => setHapusOpen(true)}><Trash2 size={15} /> Hapus Ahli</button>
            </div>
          </div>
        </div>
      </div>

      <PasswordModal
        open={pwOpen}
        title="Simpan Perubahan"
        sub="Pengesahan kata laluan diperlukan untuk menyimpan perubahan."
        confirmLabel="Simpan"
        passwordOnly
        onClose={() => setPwOpen(false)}
        onSubmit={save}
      />

      {tukarOpen ? (
        <TukarModal
          user={user}
          all={all}
          activeIds={activeIds}
          onClose={() => setTukarOpen(false)}
          onSaved={() => { setTukarOpen(false); load(); }}
        />
      ) : null}

      {berhentiOpen ? (
        <AlasanModal
          title="Mohon Berhenti Keahlian"
          sub="Permohonan berhenti keahlian akan dihantar untuk kelulusan."
          label="Alasan berhenti keahlian"
          placeholder="Nyatakan sebab ingin berhenti keahlian"
          confirmLabel="Hantar Permohonan"
          onSubmit={async (excuse) => {
            const r = await api("/users/apply", { method: "POST", body: { user: ctx.user?.id, id, type: "BERHENTI", excuse }, scope: null });
            if (!r.ok) {
              if (r.data?.errors?.excuse) return r.data.errors.excuse;
              return r.error || "Gagal menghantar permohonan.";
            }
            ctx.toast("Permohonan berhenti keahlian dihantar untuk kelulusan.");
            setBerhentiOpen(false);
            load();
            return null;
          }}
          onClose={() => setBerhentiOpen(false)}
        />
      ) : null}

      <PasswordModal
        open={hapusOpen}
        title="Hapus Ahli"
        sub="Pengesahan kata laluan diperlukan untuk tindakan pemadaman."
        confirmLabel="Hapus"
        danger
        passwordOnly
        onClose={() => setHapusOpen(false)}
        onSubmit={async (password) => {
          const r = await api("/users/delete", { method: "POST", body: { user: ctx.user?.id, id, password }, scope: null });
          if (!r.ok) {
            if (r.data?.errors?.password) return r.data.errors.password;
            ctx.toast(r.error || "Gagal memadam ahli.", "error");
            return null;
          }
          ctx.toast("Ahli berjaya dipadam.");
          setHapusOpen(false);
          router.push("/keahlian");
          return null;
        }}
      />
    </div>
  );
}

function TukarModal({
  user, all, activeIds, onClose, onSaved,
}: { user: any; all: any[]; activeIds: Set<number>; onClose: () => void; onSaved: () => void }) {
  const ctx = useApp();
  const [lokaliti, setLokaliti] = useState("");
  const [excuse, setExcuse] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const options = useMemo(
    () =>
      LEVELS.flatMap((lvl) =>
        all
          .filter((l) => String(l.type_name || "").toUpperCase() === lvl && !activeIds.has(Number(l.id)))
          .map((l) => ({ value: String(l.id), label: l.name2 || l.name, detail: `${l.type_name} · ${l.ros_ref || "-"}` }))
      ),
    [all, activeIds]
  );
  const save = async () => {
    setBusy(true);
    setErrs({});
    const r = await api("/users/apply", { method: "POST", body: { user: ctx.user?.id, id: user.id, type: "TRANSFER", lokaliti: Number(lokaliti || 0), excuse }, scope: null });
    setBusy(false);
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      ctx.toast(r.error || "Sila semak maklumat permohonan.", "error");
      return;
    }
    ctx.toast("Permohonan tukar pertubuhan dihantar untuk kelulusan.");
    onSaved();
  };
  return (
    <Modal
      open
      title="Mohon Tukar Pertubuhan"
      sub="Pilih pertubuhan baharu dan nyatakan alasan pertukaran."
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Batal</button>
          <button className="btn" onClick={save} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : null} Hantar Permohonan</button>
        </>
      }
    >
      <div className="col gap14">
        <div className="note">
          <div className="w700 ink">Pertubuhan semasa</div>
          <div className="small muted mt4">{user.lokaliti_name || "-"}</div>
        </div>
        <Field label="Pertubuhan baharu" error={errs.lokaliti}>
          <Picker value={lokaliti} onChange={(v) => setLokaliti(String(v))} placeholder="Pilih pertubuhan baharu" options={options} error={!!errs.lokaliti} />
        </Field>
        <Field label="Alasan pertukaran" error={errs.excuse}>
          <textarea className={"textarea" + (errs.excuse ? " err" : "")} style={{ minHeight: 84 }} value={excuse} placeholder="Nyatakan sebab ingin bertukar pertubuhan" onChange={(e) => setExcuse(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function AlasanModal({
  title, sub, label, placeholder, confirmLabel, onSubmit, onClose,
}: {
  title: string; sub: string; label: string; placeholder: string; confirmLabel: string;
  onSubmit: (excuse: string) => Promise<string | null>; onClose: () => void;
}) {
  const [excuse, setExcuse] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setErr("");
    const e = await onSubmit(excuse);
    setBusy(false);
    if (e) setErr(e);
  };
  return (
    <Modal
      open
      title={title}
      sub={sub}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Batal</button>
          <button className="btn" onClick={submit} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : null} {confirmLabel}</button>
        </>
      }
    >
      <div className="col gap14">
        <Field label={label} error={err}>
          <textarea className={"textarea" + (err ? " err" : "")} style={{ minHeight: 90 }} value={excuse} placeholder={placeholder} onChange={(e) => setExcuse(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function useKeahlianRefs() {
  const [states, setStates] = useState<any[]>([]);
  const [all, setAll] = useState<any[]>([]);
  const [fees, setFees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([api("/states", { scope: null }), api("/lokaliti", { scope: null }), api("/fees", { scope: null })]).then(([s, l, f]) => {
      if (s.ok) setStates(s.data?.states || []);
      if (l.ok) setAll(l.data?.lokaliti || []);
      if (f.ok) setFees(f.data?.fees || []);
      setLoading(false);
    });
  }, []);
  return { states, all, fees, loading };
}

function HierarkiFields({
  states, all, fees, state, setState, picks, setPicks, fee, setFee, errs,
}: {
  states: any[]; all: any[]; fees: any[];
  state: string; setState: (v: string) => void;
  picks: Record<string, string>; setPicks: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  fee: string; setFee: (v: string) => void;
  errs: Record<string, string>;
}) {
  const negeris = useMemo(() => all.filter((l) => l.type_name === "NEGERI"), [all]);
  const rootN = useMemo(() => all.find((l) => l.type_name === "NASIONAL"), [all]);
  const kawasans = useMemo(() => all.filter((l) => l.type_name === "KAWASAN" && (!picks.NEGERI || String(l.parent) === picks.NEGERI)), [all, picks.NEGERI]);
  const cawangans = useMemo(() => all.filter((l) => l.type_name === "CAWANGAN" && (!picks.KAWASAN || String(l.parent) === picks.KAWASAN)), [all, picks.KAWASAN]);
  const feeTotal = (f: any) => {
    let amount = Math.round(Number(f?.rm || 0) * 100) / 100;
    if (String(f?.name || "").toUpperCase().includes("KEAHLIAN TAHUNAN")) amount += 5;
    return amount;
  };
  return (
    <>
      <div className="form-grid">
        <Field label="Negeri" error={errs.state}>
          <Picker value={state} onChange={(v) => setState(String(v))} placeholder="Pilih negeri" options={states.map((s) => ({ value: s.code, label: s.name, detail: s.code }))} error={!!errs.state} />
        </Field>
        <Field label="Yuran" error={errs.fee}>
          <Picker
            value={fee}
            onChange={(v) => setFee(String(v))}
            placeholder="Pilih yuran"
            options={fees.map((f) => ({ value: String(f.id), label: `${f.name} (${fmtRM(f.rm)})`, detail: `Jumlah bayaran ${fmtRM(feeTotal(f))}` }))}
            error={!!errs.fee}
          />
        </Field>
      </div>
      <div className="form-grid">
        <Field label="Pertubuhan Negeri" error={errs.lokaliti}>
          <Picker
            value={picks.NEGERI || ""}
            onChange={(v) => setPicks((p) => ({ ...p, NEGERI: String(v), KAWASAN: "", CAWANGAN: "" }))}
            placeholder="Pilih pertubuhan negeri"
            options={negeris.map((l) => ({ value: String(l.id), label: l.name2 || l.name, detail: l.ros_ref || "-" }))}
            error={!!errs.lokaliti}
          />
        </Field>
        <Field label="Pertubuhan Kawasan">
          <Picker
            value={picks.KAWASAN || ""}
            onChange={(v) => setPicks((p) => ({ ...p, KAWASAN: String(v), CAWANGAN: "" }))}
            placeholder="Pilih pertubuhan kawasan"
            disabled={!picks.NEGERI}
            options={kawasans.map((l) => ({ value: String(l.id), label: l.name2 || l.name, detail: l.ros_ref || "-" }))}
          />
        </Field>
      </div>
      <Field label="Pertubuhan Cawangan" error={errs.lokaliti}>
        <Picker
          value={picks.CAWANGAN || ""}
          onChange={(v) => setPicks((p) => ({ ...p, CAWANGAN: String(v) }))}
          placeholder="Pilih cawangan"
          disabled={!picks.KAWASAN}
          options={cawangans.map((l) => ({ value: String(l.id), label: l.name2 || l.name, detail: l.ros_ref || "-" }))}
          error={!!errs.lokaliti}
        />
      </Field>
      {rootN ? <div className="tiny faint">Hierarki: {rootN.name}{picks.NEGERI ? ` → ${all.find((l) => String(l.id) === picks.NEGERI)?.name || ""}` : ""}{picks.KAWASAN ? ` → ${all.find((l) => String(l.id) === picks.KAWASAN)?.name || ""}` : ""}{picks.CAWANGAN ? ` → ${all.find((l) => String(l.id) === picks.CAWANGAN)?.name || ""}` : ""}</div> : null}
    </>
  );
}

export function KeahlianBaru() {
  const ctx = useApp();
  const router = useRouter();
  const { states, all, fees, loading } = useKeahlianRefs();
  const [name, setName] = useState("");
  const [mykad, setMykad] = useState("");
  const [email, setEmail] = useState("");
  const [tel, setTel] = useState("");
  const [address, setAddress] = useState("");
  const [state, setState] = useState("");
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [fee, setFee] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [mykadMsg, setMykadMsg] = useState("");
  const [pwOpen, setPwOpen] = useState(false);

  useEffect(() => {
    const digits = mykad.replace(/\D/g, "");
    if (digits.length !== 12) {
      setMykadMsg("");
      return;
    }
    const t = setTimeout(async () => {
      const r = await api(`/register/check-mykad?value=${digits}`, { scope: null });
      if (r.ok && r.data?.exists) setMykadMsg("MyKad ini telah didaftarkan. Sila log masuk atau gunakan MyKad lain.");
      else setMykadMsg("");
    }, 300);
    return () => clearTimeout(t);
  }, [mykad]);

  const submit = async (password: string): Promise<string | null> => {
    setErrs({});
    const r = await api("/register/bulk", {
      method: "POST",
      body: {
        user: ctx.user?.id,
        password,
        state,
        lokaliti: Number(picks.CAWANGAN || 0),
        fee: Number(fee || 0),
        members: [{ name, mykad, tel, email, address }],
      },
      scope: null,
    });
    const payload = r.data || {};
    if (!r.ok || payload.error || (payload.errors && Object.keys(payload.errors).length)) {
      const rowErrs = payload.errors?.["0"] || {};
      const outerPw = payload.errors?.password || "";
      setErrs({ ...payload.errors, ...rowErrs });
      if (outerPw) return outerPw;
      ctx.toast(payload.error || r.error || "Gagal mendaftar ahli.", "error");
      return null;
    }
    const created = payload.created?.[0];
    ctx.toast(`Ahli berjaya didaftarkan${created?.ref_no ? ` — No. ahli ${created.ref_no}.` : "."}`);
    setPwOpen(false);
    router.push("/keahlian");
    return null;
  };

  if (loading) return <div className="card"><Loader label="Memuatkan borang..." /></div>;

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Keahlian · Pendaftaran"
        title="Daftar Ahli Baru"
        sub="Isi maklumat ahli dan pilih pertubuhan cawangan bagi pendaftaran keahlian."
        actions={<button className="btn ghost sm" onClick={() => router.push("/keahlian")}><ArrowLeft size={14} /> Kembali</button>}
      />

      <div className="cols-7-5">
        <div className="card">
          <div className="card-title">Maklumat Ahli</div>
          <div className="card-sub">Butiran peribadi ahli baharu.</div>
          <div className="col gap14 mt16">
            <Field label="Nama penuh" error={errs.name}>
              <input className={"input" + (errs.name ? " err" : "")} value={name} placeholder="Nama penuh seperti dalam MyKad" onChange={(e) => setName(e.target.value.toUpperCase())} />
            </Field>
            <div className="form-grid">
              <Field label="No. MyKad" error={errs.mykad || mykadMsg}>
                <input className={"input" + (errs.mykad || mykadMsg ? " err" : "")} value={mykad} maxLength={12} placeholder="12 digit tanpa -" onChange={(e) => setMykad(e.target.value.replace(/\D/g, ""))} />
              </Field>
              <Field label="No. telefon" error={errs.tel} hint="Tanpa -">
                <input className={"input" + (errs.tel ? " err" : "")} value={tel} placeholder="0123456789" onChange={(e) => setTel(e.target.value.replace(/[^\d+]/g, ""))} />
              </Field>
            </div>
            <Field label="E-mel" error={errs.email} hint="Hanya @gmail.com">
              <input className={"input" + (errs.email ? " err" : "")} value={email} placeholder="nama@gmail.com" onChange={(e) => setEmail(e.target.value.toLowerCase())} />
            </Field>
            <Field label="Alamat" error={errs.address}>
              <textarea className={"textarea" + (errs.address ? " err" : "")} style={{ minHeight: 78 }} value={address} placeholder="Alamat kediaman" onChange={(e) => setAddress(e.target.value)} />
            </Field>
          </div>
        </div>

        <div className="col gap16">
          <div className="card">
            <div className="card-title">Keahlian &amp; Pertubuhan</div>
            <div className="card-sub">Pilih pertubuhan cawangan dan jenis yuran keahlian.</div>
            <div className="col gap14 mt16">
              <HierarkiFields states={states} all={all} fees={fees} state={state} setState={setState} picks={picks} setPicks={setPicks} fee={fee} setFee={setFee} errs={errs} />
            </div>
          </div>
          <div className="card">
            <div className="card-sub">Kata laluan pengguna akan dijana secara automatik berdasarkan No. ahli dan dihantar melalui e-mel.</div>
            <div className="row" style={{ justifyContent: "flex-end", gap: 8 }} >
              <button className="btn ghost" onClick={() => router.push("/keahlian")}>Batal</button>
              <button className="btn" onClick={() => { setErrs({}); setPwOpen(true); }}><UserPlus size={15} /> Simpan</button>
            </div>
          </div>
        </div>
      </div>

      <PasswordModal
        open={pwOpen}
        title="Daftar Ahli Baru"
        sub="Masukkan kata laluan akaun anda untuk mengesahkan pendaftaran."
        confirmLabel="Simpan"
        passwordOnly
        onClose={() => setPwOpen(false)}
        onSubmit={submit}
      />
    </div>
  );
}

type BulkRow = { mykad: string; name: string; tel: string; email: string };

export function KeahlianPukal() {
  const ctx = useApp();
  const router = useRouter();
  const { states, all, fees, loading } = useKeahlianRefs();
  const [rows, setRows] = useState<BulkRow[]>([{ mykad: "", name: "", tel: "", email: "" }]);
  const [state, setState] = useState("");
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [fee, setFee] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [rowErrs, setRowErrs] = useState<Record<number, Record<string, string>>>({});
  const [pwOpen, setPwOpen] = useState(false);
  const [result, setResult] = useState<{ created: any[] } | null>(null);

  const setRow = (i: number, k: keyof BulkRow, v: string) => {
    setRows((list) => list.map((r, idx) => (idx === i ? { ...r, [k]: v } : r)));
    setRowErrs((m) => ({ ...m, [i]: { ...(m[i] || {}), [k]: "" } }));
  };

  const submit = async (password: string): Promise<string | null> => {
    setErrs({});
    const r = await api("/register/bulk", {
      method: "POST",
      body: {
        user: ctx.user?.id,
        password,
        state,
        lokaliti: Number(picks.CAWANGAN || 0),
        fee: Number(fee || 0),
        members: rows.map((x) => ({ mykad: x.mykad, name: x.name, tel: x.tel, email: x.email })),
      },
      scope: null,
    });
    const payload = r.data || {};
    const outerPw = payload.errors?.password || "";
    if (!r.ok || outerPw || (payload.error && !payload.created?.length && !Object.keys(payload.errors || {}).some((k) => /^\d+$/.test(k)))) {
      if (payload.errors) setErrs(payload.errors);
      if (outerPw) return outerPw;
      ctx.toast(payload.error || r.error || "Gagal mendaftar ahli.", "error");
      return null;
    }
    const errors: Record<string, Record<string, string>> = payload.errors || {};
    const created: any[] = payload.created || [];
    const nextRows: BulkRow[] = [];
    const nextErrs: Record<number, Record<string, string>> = {};
    rows.forEach((row, i) => {
      const isCreated = created.some((c) => Number(c.row) === i);
      if (isCreated) return;
      const ni = nextRows.length;
      nextRows.push(row);
      if (errors[String(i)]) nextErrs[ni] = errors[String(i)];
    });
    setRows(nextRows.length ? nextRows : [{ mykad: "", name: "", tel: "", email: "" }]);
    setRowErrs(nextErrs);
    setPwOpen(false);
    const failed = rows.length - created.length;
    if (created.length) {
      setResult({ created });
      ctx.toast(failed > 0 ? `${created.length} ahli berjaya, ${failed} perlu dibetulkan.` : `${created.length} ahli berjaya didaftarkan.`);
    } else if (failed > 0) {
      ctx.toast("Tiada ahli berjaya didaftarkan. Sila betulkan baris yang ditandakan.", "error");
    }
    return null;
  };

  if (loading) return <div className="card"><Loader label="Memuatkan borang..." /></div>;

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Keahlian · Pendaftaran"
        title="Daftar Ahli Pukal"
        sub="Daftarkan sehingga 20 ahli serentak bagi pertubuhan cawangan yang sama."
        actions={<button className="btn ghost sm" onClick={() => router.push("/keahlian")}><ArrowLeft size={14} /> Kembali</button>}
      />

      <div className="card">
        <div className="row between wrap" style={{ gap: 10 }}>
          <div>
            <div className="card-title">Senarai Ahli</div>
            <div className="card-sub">{rows.length} ahli · maksimum 20</div>
          </div>
          <button className="btn ghost sm" disabled={rows.length >= 20} onClick={() => setRows((l) => [...l, { mykad: "", name: "", tel: "", email: "" }])}><Plus size={14} /> Tambah Ahli</button>
        </div>
        <div className="col gap12 mt16">
          {rows.map((row, i) => (
            <div key={i} className="note">
              <div className="row between">
                <span className="w700 ink" style={{ fontSize: 12 }}>Ahli {i + 1}</span>
                {rows.length > 1 ? (
                  <button className="icon-btn" title="Buang baris" onClick={() => { setRows((l) => l.filter((_, idx) => idx !== i)); setRowErrs({}); }}><Trash2 size={14} /></button>
                ) : null}
              </div>
              <div className="form-grid mt8">
                <Field label="No. MyKad" error={(rowErrs[i] || {}).mykad}>
                  <input className={"input" + ((rowErrs[i] || {}).mykad ? " err" : "")} value={row.mykad} maxLength={12} placeholder="12 digit tanpa -" onChange={(e) => setRow(i, "mykad", e.target.value.replace(/\D/g, ""))} />
                </Field>
                <Field label="Nama penuh" error={(rowErrs[i] || {}).name}>
                  <input className={"input" + ((rowErrs[i] || {}).name ? " err" : "")} value={row.name} placeholder="Nama penuh" onChange={(e) => setRow(i, "name", e.target.value.toUpperCase())} />
                </Field>
                <Field label="No. telefon" error={(rowErrs[i] || {}).tel}>
                  <input className={"input" + ((rowErrs[i] || {}).tel ? " err" : "")} value={row.tel} placeholder="0123456789" onChange={(e) => setRow(i, "tel", e.target.value.replace(/[^\d+]/g, ""))} />
                </Field>
                <Field label="E-mel" error={(rowErrs[i] || {}).email}>
                  <input className={"input" + ((rowErrs[i] || {}).email ? " err" : "")} value={row.email} placeholder="nama@gmail.com" onChange={(e) => setRow(i, "email", e.target.value.toLowerCase())} />
                </Field>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="cols-7-5">
        <div className="card">
          <div className="card-title">Keahlian &amp; Pertubuhan</div>
          <div className="card-sub">Pilihan dikongsi untuk semua ahli dalam senarai ini.</div>
          <div className="col gap14 mt16">
            <HierarkiFields states={states} all={all} fees={fees} state={state} setState={setState} picks={picks} setPicks={setPicks} fee={fee} setFee={setFee} errs={errs} />
          </div>
        </div>
        <div className="card">
          <div className="card-title">Hantar Pendaftaran</div>
          <div className="card-sub">Pilih negeri, cawangan dan yuran sebelum menghantar.</div>
          <button className="btn block mt16" disabled={!state || !picks.CAWANGAN || !fee || rows.length === 0} onClick={() => { setErrs({}); setPwOpen(true); }}><Users size={15} /> Daftar Semua Ahli</button>
          <button className="btn ghost block mt8" onClick={() => router.push("/keahlian")}>Kembali</button>
        </div>
      </div>

      <PasswordModal
        open={pwOpen}
        title="Hantar Pendaftaran"
        sub="Masukkan kata laluan akaun anda untuk mengesahkan pendaftaran pukal."
        confirmLabel="Hantar"
        passwordOnly
        onClose={() => setPwOpen(false)}
        onSubmit={submit}
      />

      <Modal
        open={!!result}
        title="Pendaftaran pukal selesai"
        sub={result ? `${result.created.length} ahli telah didaftarkan.` : ""}
        onClose={() => setResult(null)}
        footer={<button className="btn" onClick={() => setResult(null)}>Selesai</button>}
      >
        <div className="col gap8">
          {(result?.created || []).map((c) => (
            <div key={c.row} className="row between note" style={{ gap: 8 }}>
              <span className="w700 ink" style={{ fontSize: 12.5 }}>{c.name}</span>
              <Chip tone="success" sm>{c.ref_no}</Chip>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
