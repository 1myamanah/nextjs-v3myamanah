"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileText, Loader2, Paperclip, Plus, Wallet } from "lucide-react";
import { api, fmtDate, fmtNum, fmtRM } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Chip, Empty, Field, Loader, Modal, PageHead, Picker, SearchInput, Tabs } from "../ui";
import { exportTablePdf } from "@/lib/pdf";

export function KewanganPage() {
  const ctx = useApp();
  const [trans, setTrans] = useState<any[]>([]);
  const [accs, setAccs] = useState<any[]>([]);
  const [types, setTypes] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"ALL" | "PENDAPATAN" | "PERBELANJAAN">("ALL");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [accId, setAccId] = useState("");
  const [typeId, setTypeId] = useState("");
  const [q, setQ] = useState("");
  const [accOpen, setAccOpen] = useState(false);
  const [trOpen, setTrOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const p = new URLSearchParams();
    if (start) p.set("start", start);
    if (end) p.set("end", end);
    if (accId) p.set("acc", accId);
    if (typeId) p.set("type", typeId);
    const [t, a, ty] = await Promise.all([api("/finance_trans?" + p.toString()), api("/finance_accs"), api("/finance_types")]);
    if (t.ok) {
      setTrans(t.data?.trans || []);
      setSummary(t.data?.summary || {});
    } else ctx.toast(t.error || "Gagal memuatkan transaksi.", "error");
    if (a.ok) setAccs(a.data?.accs || []);
    if (ty.ok) setTypes(ty.data?.types || []);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, end, accId, typeId, ctx.scope?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const accMap = useMemo(() => {
    const m: Record<string, any> = {};
    accs.forEach((a) => (m[String(a.id)] = a));
    return m;
  }, [accs]);

  const rows = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return trans.filter((t) => {
      const ope = String(t.ope || "").toUpperCase();
      if (tab === "PENDAPATAN" && ope !== "PENDAPATAN") return false;
      if (tab === "PERBELANJAAN" && ope !== "PERBELANJAAN") return false;
      if (kw) {
        const hay = `${t.ref || t.trans_no || ""} ${t.note || ""} ${t.description || ""} ${t.bank || ""} ${t.type_name || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [trans, tab, q]);

  const totalAcc = useMemo(() => accs.reduce((s, a) => s + Number(a.balance || 0), 0), [accs]);
  const totalCash = useMemo(
    () => accs.filter((a) => String(a.type || "").toUpperCase() === "TUNAI" || String(a.acc_no || "").toUpperCase().includes("TUNAI")).reduce((s, a) => s + Number(a.balance || 0), 0),
    [accs]
  );

  const exportPdf = async () => {
    await exportTablePdf(
      "Penyata Kewangan",
      ["Rujukan", "Keterangan", "Bank", "Tarikh", "Trans Type", "Ope", "Jumlah (RM)"],
      rows.map((t) => [t.ref || t.trans_no || "-", t.note || t.description || "-", t.bank || accMap[String(t.acc)]?.bank || "-", fmtDate(t.date), t.type_name || "-", t.ope, Number(t.amount || t.rm || 0).toFixed(2)]),
      "penyata-kewangan.pdf",
      `Skop: ${ctx.scope?.name || "Semua"} · ${fmtNum(rows.length)} transaksi`
    );
  };

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Kewangan · Akaun & Transaksi"
        title="Kewangan"
        sub="Rekod aliran tunai pertubuhan, bantuan kebajikan dan perbelanjaan operasi secara telus."
        actions={
          <>
            <button className="btn ghost hide-860" onClick={exportPdf}><FileText size={15} /> PDF</button>
            <button className="btn ghost" onClick={() => setAccOpen(true)}><Plus size={15} /> Acc</button>
            <button className="btn" onClick={() => setTrOpen(true)}><Plus size={15} /> Trans</button>
          </>
        }
      />

      <div className="summary-row">
        <div className="stat-tile">
          <span className="stat-label">BAKI AKAUN</span>
          <span className="stat-value">{fmtRM(totalAcc)}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">BAKI TUNAI DI TANGAN</span>
          <span className="stat-value">{fmtRM(totalCash)}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">PENDAPATAN</span>
          <span className="stat-value" style={{ color: "#0E9F6E" }}>{fmtRM(summary.income || 0)}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">PERBELANJAAN</span>
          <span className="stat-value" style={{ color: "#EF4444" }}>{fmtRM(summary.expense || 0)}</span>
        </div>
      </div>

      <div className="card flush">
        <div style={{ padding: "16px 20px 0" }}>
          <div className="row between wrap">
            <div>
              <div className="card-title">Senarai Transaksi</div>
              <div className="card-sub">{fmtNum(rows.length)} transaksi</div>
            </div>
            <SearchInput value={q} onChange={setQ} placeholder="Cari transaksi..." style={{ maxWidth: 300 }} />
          </div>
          <div className="mt12">
            <Tabs
              tabs={[
                { key: "ALL", label: "Semua" },
                { key: "PENDAPATAN", label: "Pendapatan" },
                { key: "PERBELANJAAN", label: "Perbelanjaan" },
              ]}
              value={tab}
              onChange={(k) => setTab(k as any)}
            />
          </div>
          <div className="row wrap mt12" style={{ paddingBottom: 12 }}>
            <Field label="Tarikh Mula" style={{ flex: "1 1 140px" }}>
              <input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label="Tarikh Akhir" style={{ flex: "1 1 140px" }}>
              <input className="input" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
            </Field>
            <Field label="Akaun Bank" style={{ flex: "1 1 180px" }}>
              <Picker
                value={accId}
                onChange={(v) => setAccId(String(v))}
                options={[{ value: "", label: "Semua akaun bank" }, ...accs.map((a) => ({ value: String(a.id), label: a.bank || a.acc_no, detail: `${a.acc_no} · ${fmtRM(a.balance)}` }))]}
              />
            </Field>
            <Field label="Trans Type" style={{ flex: "1 1 180px" }}>
              <Picker
                value={typeId}
                onChange={(v) => setTypeId(String(v))}
                options={[{ value: "", label: "Semua jenis transaksi" }, ...types.map((t) => ({ value: String(t.id), label: t.name, detail: t.ope }))]}
              />
            </Field>
            <button className="btn ghost sm" style={{ alignSelf: "flex-end" }} onClick={() => { setStart(""); setEnd(""); setAccId(""); setTypeId(""); setQ(""); }}>
              Set semula
            </button>
          </div>
        </div>
        <div style={{ padding: "0 20px 18px" }}>
          {loading ? (
            <Loader />
          ) : rows.length === 0 ? (
            <Empty title="Tiada transaksi" sub="Tiada rekod kewangan sepadan dengan penapis." />
          ) : (
            <div className="table-wrap desktop-only" style={{ margin: 0, padding: 0 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Rujukan</th>
                    <th>Keterangan</th>
                    <th>Bank</th>
                    <th>Tarikh</th>
                    <th>Trans Type</th>
                    <th>Ope</th>
                    <th className="right">Jumlah (RM)</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => {
                    const amt = Number(t.amount || t.rm || 0);
                    const isIn = String(t.ope).toUpperCase() === "PENDAPATAN";
                    return (
                      <tr key={t.id}>
                        <td className="tiny faint w700">{t.ref || t.trans_no || `TR-${t.id}`}</td>
                        <td>
                          <div className="cell-main" style={{ fontWeight: 600, fontSize: 12 }}>{t.note || t.description || "-"}</div>
                        </td>
                        <td style={{ fontSize: 11.5 }}>{t.bank || accMap[String(t.acc)]?.bank || "-"}</td>
                        <td className="nowrap">{fmtDate(t.date)}</td>
                        <td style={{ fontSize: 11.5 }}>{t.type_name || "-"}</td>
                        <td><Chip tone={isIn ? "success" : "danger"} sm>{isIn ? "Pendapatan" : "Perbelanjaan"}</Chip></td>
                        <td className={"right " + (isIn ? "money-pos" : "money-neg")}>{isIn ? "" : "-"}{fmtRM(amt)}</td>
                        <td className="center">{t.attachment || t.file ? <Paperclip size={14} color="#98A2B3" /> : null}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="mobile-list">
            {rows.slice(0, 10).map((t) => {
              const amt = Number(t.amount || t.rm || 0);
              const isIn = String(t.ope).toUpperCase() === "PENDAPATAN";
              return (
                <div className="mobile-card" key={t.id}>
                  <div className="row between">
                    <span className="tiny faint w700">{t.ref || t.trans_no || `TR-${t.id}`}</span>
                    <span className={isIn ? "money-pos" : "money-neg"}>{isIn ? "" : "-"}{fmtRM(amt)}</span>
                  </div>
                  <div className="cell-main mt4">{t.note || t.description || "-"}</div>
                  <div className="tiny faint mt4">{fmtDate(t.date)} · {t.type_name || "-"} · {t.bank || accMap[String(t.acc)]?.bank || "-"}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <AkaunModal open={accOpen} onClose={() => setAccOpen(false)} onSaved={() => { setAccOpen(false); load(); }} />
      <TransModal open={trOpen} onClose={() => setTrOpen(false)} accs={accs} types={types} onSaved={() => { setTrOpen(false); load(); }} />
    </div>
  );
}

function AkaunModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const ctx = useApp();
  const [bank, setBank] = useState("");
  const [banks, setBanks] = useState<any[]>([]);
  const [accNo, setAccNo] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setBank("");
    setAccNo("");
    setErrs({});
    api("/banks").then((r) => {
      if (r.ok) setBanks((r.data?.banks || []).filter((b: any) => String(b.iso || "").toUpperCase() !== "TUNAI" && !String(b.name).toUpperCase().includes("TUNAI")));
    });
  }, [open]);
  const save = async () => {
    setBusy(true);
    setErrs({});
    const r = await api("/finance_acc/save", { method: "POST", body: { user: ctx.user?.id, bank, acc_no: accNo } });
    setBusy(false);
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      ctx.toast(r.error || "Gagal menyimpan akaun.", "error");
      return;
    }
    ctx.toast("Akaun bank disimpan.");
    onSaved();
  };
  return (
    <Modal
      open={open}
      title="Akaun Bank Baharu"
      sub="Daftarkan akaun bank bagi pertubuhan dalam skop semasa."
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Batal</button>
          <button className="btn" onClick={save} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : null} Simpan Akaun</button>
        </>
      }
    >
      <div className="col gap14">
        {banks.length ? (
          <Field label="Bank" error={errs.bank}>
            <Picker value={bank} onChange={(v) => setBank(String(v))} placeholder="Pilih bank" options={banks.map((b) => ({ value: b.name, label: b.name }))} />
          </Field>
        ) : (
          <Field label="Bank" error={errs.bank}>
            <input className={"input" + (errs.bank ? " err" : "")} value={bank} placeholder="Contoh: MAYBANK" onChange={(e) => setBank(e.target.value.toUpperCase())} />
          </Field>
        )}
        <Field label="No. akaun" error={errs.acc_no}>
          <input className={"input" + (errs.acc_no ? " err" : "")} value={accNo} placeholder="Contoh: 1234567890" onChange={(e) => setAccNo(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function TransModal({
  open,
  onClose,
  accs,
  types,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  accs: any[];
  types: any[];
  onSaved: () => void;
}) {
  const ctx = useApp();
  const [date, setDate] = useState("");
  const [acc, setAcc] = useState("");
  const [type, setType] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [att, setAtt] = useState<{ name: string; data: string } | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      const d = new Date();
      const p = (x: number) => String(x).padStart(2, "0");
      setDate(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`);
      setAcc(accs[0] ? String(accs[0].id) : "");
      setType("");
      setAmount("");
      setNote("");
      setAtt(null);
      setErrs({});
    }
  }, [open, accs]);
  const pickFile = (f: File | null) => {
    if (!f) return setAtt(null);
    if (f.size > 6 * 1024 * 1024) {
      ctx.toast("Saiz fail melebihi 6MB.", "error");
      return;
    }
    const fr = new FileReader();
    fr.onload = () => setAtt({ name: f.name, data: String(fr.result || "") });
    fr.readAsDataURL(f);
  };
  const save = async () => {
    setBusy(true);
    setErrs({});
    const r = await api("/finance_trans/save", {
      method: "POST",
      body: {
        user: ctx.user?.id,
        date,
        acc: Number(acc || 0),
        type: Number(type || 0),
        amount,
        note,
        attachment_name: att?.name || "",
        attachment_data: att?.data || "",
      },
    });
    setBusy(false);
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      ctx.toast(r.error || "Gagal menyimpan transaksi.", "error");
      return;
    }
    ctx.toast("Transaksi disimpan.");
    onSaved();
  };
  return (
    <Modal
      open={open}
      title="Transaksi Baharu"
      sub="Rekod aliran masuk atau keluar bagi akaun pertubuhan."
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Batal</button>
          <button className="btn" onClick={save} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : null} Simpan Transaksi</button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Tarikh" error={errs.date}>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Akaun" error={errs.acc}>
          <Picker value={acc} onChange={(v) => setAcc(String(v))} options={accs.map((a) => ({ value: String(a.id), label: a.bank || a.acc_no, detail: a.acc_no }))} />
        </Field>
        <Field label="Jenis transaksi" error={errs.type}>
          <Picker
            value={type}
            onChange={(v) => setType(String(v))}
            placeholder="Pilih jenis"
            options={types.map((t) => ({ value: String(t.id), label: t.name, detail: String(t.ope) === "INCOME" ? "Pendapatan" : "Perbelanjaan" }))}
          />
        </Field>
        <Field label="Jumlah (RM)" error={errs.amount}>
          <input className="input" type="number" step="0.01" value={amount} placeholder="0.00" onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Keterangan" className="span2" error={errs.note}>
          <textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Field label="Lampiran (pilihan)" className="span2" error={errs.attachment}>
          <div className="row wrap">
            <label className="btn ghost sm" style={{ cursor: "pointer" }}>
              <Paperclip size={14} /> Pilih fail
              <input type="file" style={{ display: "none" }} onChange={(e) => pickFile(e.target.files?.[0] || null)} />
            </label>
            {att ? <span className="small muted">{att.name}</span> : <span className="small faint">Tiada fail dipilih</span>}
          </div>
        </Field>
      </div>
    </Modal>
  );
}
