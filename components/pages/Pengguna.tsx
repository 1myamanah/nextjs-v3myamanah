"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { KeyRound, Loader2, Plus } from "lucide-react";
import { api, fmtNum } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Avatar, Chip, Empty, Field, Loader, Modal, PageHead, PasswordModal, Picker, SearchInput, Tabs, useShowMore } from "../ui";

const ROLE_LABEL: Record<string, string> = { ADMIN: "Pentadbir", MANAGER: "Pengurus", STAFF: "Kakitangan" };
const ROLE_TONE: Record<string, string> = { ADMIN: "brand", MANAGER: "info", STAFF: "violet" };
const ROLE_OPTIONS = ["ADMIN", "MANAGER", "STAFF"];

export function PenggunaPage() {
  const ctx = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("");
  const [q, setQ] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [resetUser, setResetUser] = useState<any>(null);
  const [newPass, setNewPass] = useState<{ email: string; password: string } | null>(null);
  const mob = useShowMore(rows, 3, 5);
  const isAdmin = ctx.user?.type === "ADMIN";

  const load = useCallback(async () => {
    setLoading(true);
    const r = await api(`/users?team=1&limit=500&user=${ctx.user?.id || 0}`, { scope: null });
    if (r.ok) setRows(r.data?.users || []);
    else ctx.toast(r.error || "Gagal memuatkan pengguna.", "error");
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { "": rows.length, ADMIN: 0, MANAGER: 0, STAFF: 0 };
    rows.forEach((u) => {
      if (c[u.type] !== undefined) c[u.type]++;
    });
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return rows.filter((u) => {
      if (tab && u.type !== tab) return false;
      if (kw) {
        const hay = `${u.name || ""} ${u.email || ""} ${u.tel || ""} ${u.ref_no || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [rows, tab, q]);

  const doReset = async (password: string): Promise<string | null> => {
    if (!resetUser) return null;
    const r = await api("/users/reset-password", { method: "POST", body: { user: ctx.user?.id, target: resetUser.id, password } });
    if (!r.ok) return r.error || "Gagal menetapkan semula kata laluan.";
    if (r.data?.password) {
      setNewPass({ email: String(r.data.email || resetUser.email || ""), password: String(r.data.password) });
    } else {
      ctx.toast(`Kata laluan baharu dihantar ke ${r.data?.email || resetUser.email}.`);
    }
    setResetUser(null);
    return null;
  };

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Sistem · Pengguna"
        title="Pengguna"
        sub="Urus akaun kakitangan, pengurus dan pentadbir sistem MYAMANAH."
        actions={isAdmin ? <button className="btn" onClick={() => setAddOpen(true)}><Plus size={15} /> Daftar Pengguna</button> : undefined}
      />

      <div className="summary-row hide-860">
        <div className="stat-tile"><span className="stat-label">JUMLAH PENGGUNA</span><span className="stat-value">{fmtNum(counts[""])}</span></div>
        <div className="stat-tile"><span className="stat-label">PENTADBIR</span><span className="stat-value" style={{ color: "#E1710E" }}>{fmtNum(counts.ADMIN)}</span></div>
        <div className="stat-tile"><span className="stat-label">PENGURUS</span><span className="stat-value" style={{ color: "#1D4ED8" }}>{fmtNum(counts.MANAGER)}</span></div>
        <div className="stat-tile"><span className="stat-label">KAKITANGAN</span><span className="stat-value" style={{ color: "#7A5AF8" }}>{fmtNum(counts.STAFF)}</span></div>
      </div>

      <div className="card flush">
        <div style={{ padding: "16px 20px 0" }}>
          <div className="row between wrap">
            <div>
              <div className="card-title">Senarai Pengguna</div>
              <div className="card-sub">{fmtNum(filtered.length)} pengguna</div>
            </div>
            <SearchInput value={q} onChange={setQ} placeholder="Cari nama atau e-mel..." style={{ maxWidth: 300 }} />
          </div>
          <div className="mt12" style={{ paddingBottom: 12 }}>
            <Tabs
              tabs={[
                { key: "", label: "Semua", count: counts[""] },
                { key: "ADMIN", label: "Pentadbir", count: counts.ADMIN },
                { key: "MANAGER", label: "Pengurus", count: counts.MANAGER },
                { key: "STAFF", label: "Kakitangan", count: counts.STAFF },
              ]}
              value={tab}
              onChange={setTab}
            />
          </div>
        </div>
        <div style={{ padding: "0 20px 18px" }}>
          {loading ? (
            <Loader />
          ) : filtered.length === 0 ? (
            <Empty title="Tiada pengguna" sub="Tiada pengguna sepadan dengan penapis semasa." />
          ) : (
            <>
              <div className="table-wrap desktop-only" style={{ margin: 0, padding: 0 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Pengguna</th>
                      <th>E-mel</th>
                      <th>Telefon</th>
                      <th>Peranan</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <div className="avatar-cell">
                            <Avatar name={u.name} userId={u.id} token={ctx.token} hasPhoto={!!u.face_registered_at} size={32} useAsset />
                            <div style={{ minWidth: 0 }}>
                              <div className="cell-main">{u.name}</div>
                              <div className="cell-sub">{u.ref_no || "-"}</div>
                            </div>
                          </div>
                        </td>
                        <td style={{ fontSize: 12 }}>{u.email || "-"}</td>
                        <td className="nowrap" style={{ fontSize: 12 }}>{u.tel || "-"}</td>
                        <td><Chip tone={ROLE_TONE[u.type] || "neutral"}>{ROLE_LABEL[u.type] || u.type}</Chip></td>
                        <td><Chip tone={u.status === "ACTIVE" ? "success" : "warning"}>{u.status === "ACTIVE" ? "Aktif" : u.status || "-"}</Chip></td>
                        <td className="center">
                          {isAdmin && u.id !== ctx.user?.id ? (
                            <button className="icon-btn" title="Set semula kata laluan" onClick={() => setResetUser(u)}>
                              <KeyRound size={15} />
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mobile-list">
                {mob.visible.map((u) => (
                  <div className="mobile-card" key={u.id}>
                    <div className="row between">
                      <div className="avatar-cell">
                        <Avatar name={u.name} userId={u.id} token={ctx.token} hasPhoto={!!u.face_registered_at} size={30} useAsset />
                        <div style={{ minWidth: 0 }}>
                          <div className="cell-main">{u.name}</div>
                          <div className="cell-sub">{u.email || "-"}</div>
                        </div>
                      </div>
                      <Chip tone={ROLE_TONE[u.type] || "neutral"} sm>{ROLE_LABEL[u.type] || u.type}</Chip>
                    </div>
                    <div className="row between mt8">
                      <span className="tiny muted">{u.tel || "-"}</span>
                      {isAdmin && u.id !== ctx.user?.id ? (
                        <button className="btn ghost xs" onClick={() => setResetUser(u)}><KeyRound size={12} /> Reset</button>
                      ) : null}
                    </div>
                  </div>
                ))}
                {mob.hasMore ? <button className="show-more" onClick={mob.open}>Papar {mob.expanded} pengguna terkini</button> : null}
              </div>
            </>
          )}
        </div>
      </div>

      {addOpen ? <DaftarPengguna onClose={() => setAddOpen(false)} onSaved={() => { setAddOpen(false); load(); }} /> : null}

      <PasswordModal
        open={!!resetUser}
        title="Set Semula Kata Laluan"
        sub={resetUser ? `Kata laluan baharu akan dihantar ke ${resetUser.email || "e-mel berdaftar"}.` : ""}
        confirmLabel="Set Semula"
        passwordOnly
        onClose={() => setResetUser(null)}
        onSubmit={doReset}
      />

      <Modal open={!!newPass} title="Kata Laluan Baharu" sub="E-mel tidak dapat dihantar. Sila salin kata laluan baharu ini." onClose={() => setNewPass(null)} footer={<button className="btn" onClick={() => setNewPass(null)}>Tutup</button>}>
        {newPass ? (
          <div className="col gap14">
            <div className="note info">Serahkan kata laluan ini kepada pengguna secara selamat. Pengguna disaran menukarnya selepas log masuk.</div>
            <div className="kv">
              <div><span>E-mel</span><b>{newPass.email}</b></div>
              <div><span>Kata laluan baharu</span><b style={{ letterSpacing: 1 }}>{newPass.password}</b></div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function DaftarPengguna({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const ctx = useApp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [tel, setTel] = useState("");
  const [type, setType] = useState("STAFF");
  const [password, setPassword] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setErrs({});
    const r = await api("/users/create", {
      method: "POST",
      body: { user: ctx.user?.id, name, email, tel, type, password },
    });
    setBusy(false);
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      ctx.toast(r.error || "Gagal mendaftar pengguna.", "error");
      return;
    }
    ctx.toast("Pengguna berjaya didaftarkan.");
    onSaved();
  };
  return (
    <Modal
      open
      title="Daftar Pengguna"
      sub="Tambah akaun kakitangan atau pentadbir baharu."
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Batal</button>
          <button className="btn" onClick={save} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : null} Simpan Pengguna</button>
        </>
      }
    >
      <div className="col gap14">
        <Field label="Nama penuh" error={errs.name}>
          <input className={"input" + (errs.name ? " err" : "")} value={name} placeholder="Contoh: AHMAD FAIZAL BIN OSMAN" onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="form-grid">
          <Field label="E-mel" error={errs.email}>
            <input className={"input" + (errs.email ? " err" : "")} value={email} placeholder="nama@contoh.my" onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Telefon" error={errs.tel} hint="Tanpa tanda -">
            <input className={"input" + (errs.tel ? " err" : "")} value={tel} placeholder="0123456789" onChange={(e) => setTel(e.target.value.replace(/[^\d+]/g, ""))} />
          </Field>
        </div>
        <Field label="Peranan" error={errs.type}>
          <Picker value={type} onChange={(v) => setType(String(v))} options={ROLE_OPTIONS.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
        </Field>
        <Field label="Kata laluan" error={errs.password} hint="Sekurang-kurangnya 6 aksara.">
          <input className={"input" + (errs.password ? " err" : "")} type="password" value={password} placeholder="Kata laluan sementara" onChange={(e) => setPassword(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
