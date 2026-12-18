"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Receipt, Trash2 } from "lucide-react";
import { api, fmtDate, fmtNum, fmtRM } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Chip, Empty, Field, Loader, Modal, PageHead, PasswordModal, Picker, SearchInput, StatusChip, Tabs, useShowMore } from "../ui";

const METHOD_LABEL: Record<string, string> = { ALL: "Semua", CASH: "Tunai", FPX: "FPX", CARD: "Kad", "E-WALLET": "E-Wallet" };
const METHODS = ["CASH", "FPX", "CARD", "E-WALLET"];

export function YuranPage() {
  const ctx = useApp();
  const router = useRouter();
  const [rows, setRows] = useState<any[]>([]);
  const [fees, setFees] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("");
  const [q, setQ] = useState("");
  const [method, setMethod] = useState("ALL");
  const [memberId, setMemberId] = useState("");
  const [lokId, setLokId] = useState("");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [addOpen, setAddOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const mob = useShowMore(rows, 3, 5);

  const load = useCallback(async () => {
    setLoading(true);
    const [r, m, f] = await Promise.all([
      api(`/user_fees/list?user=${ctx.user?.id || 0}`),
      api(`/user_fees/members?user=${ctx.user?.id || 0}`),
      api("/fees", { scope: null }),
    ]);
    if (r.ok) setRows(r.data?.fees || []);
    else ctx.toast(r.error || "Gagal memuatkan yuran.", "error");
    if (m.ok) setMembers(m.data?.members || []);
    if (f.ok) setFees(f.data?.fees || []);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.scope?.id, ctx.user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return rows.filter((f) => {
      if (tab && f.status !== tab) return false;
      if (method !== "ALL" && String(f.method || "").toUpperCase() !== method) return false;
      if (memberId && String(f.user) !== memberId) return false;
      if (lokId && String(f.lokaliti) !== lokId) return false;
      if (kw) {
        const hay = `${f.user_name || ""} ${f.ref_no || ""} ${f.fee_name || ""} ${f.pay_ref || ""} ${f.mykad || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [rows, tab, method, memberId, lokId, q]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { "": rows.length, PAID: 0, WAITING: 0, HOLD: 0 };
    rows.forEach((f) => {
      if (c[f.status] !== undefined) c[f.status]++;
    });
    return c;
  }, [rows]);

  const totalRM = useMemo(() => filtered.reduce((s, f) => s + Number(f.rm || 0), 0), [filtered]);
  const lokOptions = useMemo(() => {
    const seen: Record<string, string> = {};
    rows.forEach((f) => {
      if (f.lokaliti) seen[String(f.lokaliti)] = f.lokaliti_name2 || f.lokaliti_name || "-";
    });
    return Object.keys(seen).map((k) => ({ value: k, label: seen[k] }));
  }, [rows]);

  const toggle = (id: number) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const pageIds = filtered.map((f) => Number(f.id));
  const allSel = pageIds.length > 0 && pageIds.every((id) => sel.has(id));

  const doPay = async (password: string, payRef: string): Promise<string | null> => {
    const r = await api("/user_fees/pay", { method: "POST", body: { user: ctx.user?.id, ids: Array.from(sel), method: METHOD_LABEL[method] === "FPX" ? "FPX" : "CASH", pay_ref: payRef, password } });
    if (!r.ok) return r.error || "Gagal merekod bayaran.";
    if (r.data?.payment_url) {
      window.open(r.data.payment_url, "_blank");
      ctx.toast("Halaman pembayaran ToyyibPay dibuka.");
    } else ctx.toast("Bayaran direkodkan.");
    setSel(new Set());
    load();
    return null;
  };

  const doDelete = async (password: string): Promise<string | null> => {
    const r = await api("/user_fees/delete", { method: "POST", body: { user: ctx.user?.id, ids: Array.from(sel), password } });
    if (!r.ok) return r.error || "Gagal memadam rekod yuran.";
    ctx.toast(`${sel.size} rekod yuran dipadam.`);
    setSel(new Set());
    load();
    return null;
  };

  const [payMethod, setPayMethod] = useState("CASH");
  const [payRef, setPayRef] = useState("");

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Yuran · Kutipan & Tunggakan"
        title="Yuran"
        sub="Pantau rekod yuran ahli bagi pertubuhan anda, rekod bayaran dan padam rekod yang tidak sah."
        actions={<button className="btn" onClick={() => setAddOpen(true)}><Plus size={15} /> Tambah Yuran</button>}
      />

      <div className="card flush">
        <div style={{ padding: "16px 20px 0" }}>
          <div className="row between wrap">
            <div>
              <div className="card-title">Senarai Yuran</div>
              <div className="card-sub">{fmtNum(filtered.length)} rekod · Jumlah {fmtRM(totalRM)}</div>
            </div>
            <SearchInput value={q} onChange={setQ} placeholder="Cari nama, rujukan..." style={{ maxWidth: 300 }} />
          </div>
          <div className="mt12">
            <Tabs
              tabs={[
                { key: "", label: "Semua", count: counts[""] },
                { key: "PAID", label: "Dibayar", count: counts.PAID },
                { key: "WAITING", label: "Menunggu", count: counts.WAITING },
                { key: "HOLD", label: "Ditahan", count: counts.HOLD },
              ]}
              value={tab}
              onChange={setTab}
            />
          </div>
          <div className="row wrap mt12">
            <Field label="Kaedah bayaran" style={{ flex: "1 1 140px" }}>
              <Picker value={method} onChange={(v) => setMethod(String(v))} options={Object.keys(METHOD_LABEL).map((k) => ({ value: k, label: METHOD_LABEL[k] }))} />
            </Field>
            <Field label="Ahli" style={{ flex: "1 1 190px" }}>
              <Picker
                value={memberId}
                onChange={(v) => setMemberId(String(v))}
                options={[{ value: "", label: "Semua ahli" }, ...filtered.slice(0, 300).map((f) => ({ value: String(f.user), label: f.user_name, detail: f.mykad || f.ref_no }))]}
              />
            </Field>
            <Field label="Pertubuhan" style={{ flex: "1 1 190px" }}>
              <Picker value={lokId} onChange={(v) => setLokId(String(v))} options={[{ value: "", label: "Semua pertubuhan" }, ...lokOptions]} />
            </Field>
            <button className="btn ghost sm" style={{ alignSelf: "flex-end" }} onClick={() => { setMethod("ALL"); setMemberId(""); setLokId(""); setQ(""); setTab(""); }}>
              Set semula
            </button>
          </div>
          {sel.size > 0 ? (
            <div className="row between wrap mt12" style={{ background: "#FFF9F2", border: "1px solid #FDE3C4", borderRadius: 13, padding: "9px 12px" }}>
              <label className="row small w600" style={{ gap: 8, cursor: "pointer" }}>
                <input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(pageIds))} style={{ width: 15, height: 15 }} />
                <span>{sel.size} rekod dipilih</span>
              </label>
              <div className="row">
                <button className="btn danger sm" onClick={() => setDelOpen(true)}><Trash2 size={14} /> Padam</button>
                <button className="btn success sm" onClick={() => setPayOpen(true)}><Receipt size={14} /> Daftar Bayaran</button>
              </div>
            </div>
          ) : null}
        </div>
        <div style={{ padding: "10px 20px 18px" }}>
          {loading ? (
            <Loader />
          ) : filtered.length === 0 ? (
            <Empty title="Tiada rekod yuran" sub="Tiada rekod sepadan dengan penapis semasa." />
          ) : (
            <>
              <div className="table-wrap desktop-only" style={{ margin: 0, padding: 0 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th style={{ width: 32 }}>
                        <input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(pageIds))} style={{ width: 15, height: 15 }} />
                      </th>
                      <th>Ahli</th>
                      <th>Pertubuhan</th>
                      <th>Yuran</th>
                      <th>Tarikh</th>
                      <th>Kaedah</th>
                      <th className="right">Jumlah (RM)</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((f) => (
                      <tr key={f.id}>
                        <td><input type="checkbox" checked={sel.has(Number(f.id))} onChange={() => toggle(Number(f.id))} style={{ width: 15, height: 15 }} /></td>
                        <td>
                          <button className="link blue w700" style={{ fontSize: 12.5, textAlign: "left" }} onClick={() => router.push(`/keahlian/detail?id=${f.user}`)}>{f.user_name}</button>
                          <div className="cell-sub">{f.ref_no} · {f.mykad}</div>
                        </td>
                        <td style={{ fontSize: 11.5 }}>{f.lokaliti_name2 || f.lokaliti_name || "-"}</td>
                        <td style={{ fontSize: 11.5 }}>{f.fee_name || "-"}</td>
                        <td className="nowrap">{fmtDate(f.date)}</td>
                        <td>{METHOD_LABEL[f.method] || f.method || "-"}</td>
                        <td className="right w800 ink">{fmtRM(f.rm)}</td>
                        <td><StatusChip status={f.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mobile-list">
                {mob.visible.map((f) => (
                  <div className="mobile-card" key={f.id}>
                    <div className="row between">
                      <button className="link blue w700" style={{ fontSize: 12.5 }} onClick={() => router.push(`/keahlian/detail?id=${f.user}`)}>{f.user_name}</button>
                      <StatusChip status={f.status} />
                    </div>
                    <div className="row between mt8 small muted">
                      <span>{f.fee_name || "-"} · {fmtDate(f.date)}</span>
                      <span className="w800 ink">{fmtRM(f.rm)}</span>
                    </div>
                  </div>
                ))}
                {mob.hasMore ? <button className="show-more" onClick={mob.open}>Papar {mob.expanded} rekod terkini</button> : null}
              </div>
            </>
          )}
        </div>
      </div>

      {addOpen ? <TambahYuran fees={fees} members={members} onClose={() => setAddOpen(false)} onSaved={() => { setAddOpen(false); load(); }} /> : null}

      <Modal
        open={payOpen}
        title="Daftar Bayaran"
        sub={`${sel.size} rekod dipilih untuk direkodkan sebagai dibayar.`}
        onClose={() => setPayOpen(false)}
        footer={
          <>
            <button className="btn ghost" onClick={() => setPayOpen(false)}>Batal</button>
            <button className="btn" onClick={() => setPayOpen(true)} style={{ display: "none" }} />
          </>
        }
      >
        <PayForm onCancel={() => setPayOpen(false)} onSubmit={async (m, ref, pw) => {
          const r = await api("/user_fees/pay", { method: "POST", body: { user: ctx.user?.id, ids: Array.from(sel), method: m, pay_ref: ref, password: pw } });
          if (!r.ok) return r.error || "Gagal merekod bayaran.";
          if (r.data?.payment_url) {
            window.open(r.data.payment_url, "_blank");
            ctx.toast("Halaman pembayaran ToyyibPay dibuka.");
          } else ctx.toast("Bayaran direkodkan.");
          setSel(new Set());
          setPayOpen(false);
          load();
          return null;
        }} />
      </Modal>

      <PasswordModal
        open={delOpen}
        title="Padam Rekod Yuran"
        sub={`${sel.size} rekod yuran akan dipadam.`}
        confirmLabel="Padam"
        danger
        onClose={() => setDelOpen(false)}
        onSubmit={doDelete}
      />
    </div>
  );
}

function TambahYuran({ fees, members, onClose, onSaved }: { fees: any[]; members: any[]; onClose: () => void; onSaved: () => void }) {
  const ctx = useApp();
  const [member, setMember] = useState("");
  const [feeId, setFeeId] = useState("");
  const [method, setMethod] = useState("CASH");
  const [payRef, setPayRef] = useState("");
  const [password, setPassword] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const selFee = fees.find((f) => String(f.id) === feeId);
  const save = async () => {
    setBusy(true);
    setErrs({});
    const r = await api("/user_fees/create", { method: "POST", body: { user: ctx.user?.id, member: Number(member || 0), fees: Number(feeId || 0), method, pay_ref: payRef, password } });
    setBusy(false);
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      ctx.toast(r.error || "Gagal menambah rekod yuran.", "error");
      return;
    }
    ctx.toast("Rekod yuran ditambah dan dibayar.");
    onSaved();
  };
  return (
    <Modal
      open
      title="Tambah Yuran"
      sub="Rekod yuran baharu (PAID) untuk ahli."
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Batal</button>
          <button className="btn" onClick={save} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : null} Simpan Yuran</button>
        </>
      }
    >
      <div className="col gap14">
        <Field label="Ahli" error={errs.member}>
          <Picker
            value={member}
            onChange={(v) => setMember(String(v))}
            placeholder="Cari nama atau MyKad..."
            options={members.map((m) => ({ value: String(m.id), label: m.name, detail: `${m.mykad || ""} · ${m.ref_no || ""} ${m.lokaliti_name || ""}` }))}
          />
        </Field>
        <Field label="Jenis yuran" error={errs.fees} hint={selFee ? `Jumlah: ${fmtRM(selFee.rm)}` : undefined}>
          <Picker value={feeId} onChange={(v) => setFeeId(String(v))} placeholder="Pilih jenis yuran" options={fees.map((f) => ({ value: String(f.id), label: f.name, detail: fmtRM(f.rm) }))} />
        </Field>
        <div className="form-grid">
          <Field label="Kaedah bayaran" error={errs.method}>
            <Picker value={method} onChange={(v) => setMethod(String(v))} options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }))} />
          </Field>
          <Field label="No. rujukan bayaran" error={errs.pay_ref}>
            <input className="input" value={payRef} placeholder="Pilihan" onChange={(e) => setPayRef(e.target.value)} />
          </Field>
        </div>
        <Field label="Kata laluan" error={errs.password}>
          <input className={"input" + (errs.password ? " err" : "")} type="password" value={password} placeholder="Kata laluan akaun" onChange={(e) => setPassword(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function PayForm({ onSubmit, onCancel }: { onSubmit: (method: string, payRef: string, password: string) => Promise<string | null>; onCancel: () => void }) {
  const [method, setMethod] = useState("CASH");
  const [payRef, setPayRef] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    setErr(null);
    const res = await onSubmit(method, payRef.trim(), password);
    setBusy(false);
    if (res) setErr(res);
  };
  return (
    <div className="col gap14">
      {err ? <div className="note danger">{err}</div> : null}
      <div className="form-grid">
        <Field label="Kaedah bayaran">
          <Picker value={method} onChange={(v) => setMethod(String(v))} options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }))} />
        </Field>
        <Field label="No. rujukan bayaran" hint={method === "FPX" ? "Kosongkan untuk jana bil ToyyibPay." : undefined}>
          <input className="input" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
        </Field>
      </div>
      <Field label="Kata laluan">
        <input className="input" type="password" value={password} placeholder="Kata laluan akaun" onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button className="btn ghost" onClick={onCancel}>Batal</button>
        <button className="btn" onClick={go} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : null} Daftar Bayaran</button>
      </div>
    </div>
  );
}
