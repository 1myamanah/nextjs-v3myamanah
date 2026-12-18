"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, MessageSquarePlus, Paperclip, Send } from "lucide-react";
import { API, api, fmtDate, fmtNum, isManagement } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Chip, Empty, Field, Loader, Modal, PageHead, Picker, SearchInput, Tabs, useShowMore } from "../ui";

const TYPE_LABEL: Record<string, string> = { TERBUKA: "Terbuka", SYSTEM: "Sistem", DISPLIN: "Disiplin", ORGANISASI: "Organisasi" };
const URG_LABEL: Record<string, string> = { NORMAL: "Sederhana", URGENT: "Tinggi", EMERGENCY: "Mendesak" };
const URG_TONE: Record<string, string> = { NORMAL: "info", URGENT: "warning", EMERGENCY: "danger" };
const STATUS_LABEL: Record<string, string> = { NEW: "Baharu", "ON PROGRESS": "Dalam Tindakan", COMPLETED: "Selesai", HOLD: "Ditahan" };
const STATUS_TONE: Record<string, string> = { NEW: "warning", "ON PROGRESS": "info", COMPLETED: "success", HOLD: "neutral" };

function titleOf(note?: string) {
  const s = String(note || "");
  const i = s.indexOf("\n");
  return i >= 0 ? s.slice(0, i).trim() : s.trim();
}
function bodyOf(note?: string) {
  const s = String(note || "");
  const i = s.indexOf("\n");
  return i >= 0 ? s.slice(i + 1).trim() : "";
}

export function AduanPage() {
  const ctx = useApp();
  const mgmt = isManagement(ctx.user);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const mob = useShowMore(rows, 3, 5);

  const load = useCallback(async () => {
    setLoading(true);
    const p = new URLSearchParams();
    p.set("user", String(ctx.user?.id || 0));
    p.set("limit", "300");
    if (q.trim()) p.set("q", q.trim());
    const r = await api("/complaints?" + p.toString());
    if (r.ok) setRows(r.data?.complaints || []);
    else ctx.toast(r.error || "Gagal memuatkan aduan.", "error");
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, ctx.scope?.id, ctx.user?.id]);

  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const filtered = useMemo(() => rows.filter((a) => (tab ? a.status === tab : true)), [rows, tab]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { "": rows.length, NEW: 0, "ON PROGRESS": 0, COMPLETED: 0 };
    rows.forEach((a) => {
      if (c[a.status] !== undefined) c[a.status]++;
    });
    return c;
  }, [rows]);

  const total = rows.length;
  const baharu = rows.filter((a) => a.status === "NEW").length;
  const dalam = rows.filter((a) => a.status === "ON PROGRESS").length;
  const selesai = rows.filter((a) => a.status === "COMPLETED").length;

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Aduan · Sokongan & Tindakan"
        title="Aduan"
        sub="Terima, tugaskan dan pantau penyelesaian aduan ahli berkaitan kebajikan, kemudahan dan sistem."
        actions={
          <button className="btn" onClick={() => setNewOpen(true)}><MessageSquarePlus size={15} /> Aduan Baharu</button>
        }
      />

      <div className="summary-row hide-860">
        <div className="stat-tile"><span className="stat-label">JUMLAH ADUAN</span><span className="stat-value">{fmtNum(total)}</span></div>
        <div className="stat-tile"><span className="stat-label">ADUAN BAHARU</span><span className="stat-value" style={{ color: "#B45309" }}>{fmtNum(baharu)}</span></div>
        <div className="stat-tile"><span className="stat-label">DALAM TINDAKAN</span><span className="stat-value" style={{ color: "#1D4ED8" }}>{fmtNum(dalam)}</span></div>
        <div className="stat-tile"><span className="stat-label">SELESAI</span><span className="stat-value" style={{ color: "#0E9F6E" }}>{fmtNum(selesai)}</span></div>
      </div>

      <div className="card flush">
        <div style={{ padding: "16px 20px 0" }}>
          <div className="row between wrap">
            <div>
              <div className="card-title">Senarai Aduan</div>
              <div className="card-sub">{fmtNum(filtered.length)} aduan</div>
            </div>
            <SearchInput value={q} onChange={setQ} placeholder="Cari aduan, rujukan atau pengadu..." style={{ maxWidth: 320 }} />
          </div>
          <div className="mt12" style={{ paddingBottom: 12 }}>
            <Tabs
              tabs={[
                { key: "", label: "Semua", count: counts[""] },
                { key: "NEW", label: "Baharu", count: counts.NEW },
                { key: "ON PROGRESS", label: "Dalam Tindakan", count: counts["ON PROGRESS"] },
                { key: "COMPLETED", label: "Selesai", count: counts.COMPLETED },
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
            <Empty title="Tiada aduan" sub="Tiada aduan sepadan dengan penapis semasa." />
          ) : (
            <>
              <div className="table-wrap desktop-only" style={{ margin: 0, padding: 0 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Rujukan</th>
                      <th>Aduan</th>
                      <th>Tarikh</th>
                      <th>Keutamaan</th>
                      <th>Pegawai</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((a) => (
                      <tr key={a.id} style={{ cursor: "pointer" }} onClick={() => setOpenId(a.id)}>
                        <td className="tiny faint w700 nowrap">{a.ref_no}</td>
                        <td>
                          <div className="cell-main">{titleOf(a.note)}</div>
                          <div className="cell-sub">{TYPE_LABEL[a.type] || a.type}{a.complainant ? ` · ${a.complainant}` : ""}</div>
                        </td>
                        <td className="nowrap">{fmtDate(a.date)}</td>
                        <td><Chip tone={URG_TONE[a.urgency] || "info"} sm>{URG_LABEL[a.urgency] || a.urgency}</Chip></td>
                        <td style={{ fontSize: 11.5 }}>{a.officer || "-"}</td>
                        <td><Chip tone={STATUS_TONE[a.status] || "neutral"} sm>{STATUS_LABEL[a.status] || a.status}</Chip></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mobile-list">
                {mob.visible.map((a) => (
                  <div className="mobile-card" key={a.id} onClick={() => setOpenId(a.id)}>
                    <div className="row between">
                      <span className="tiny faint w700">{a.ref_no}</span>
                      <Chip tone={STATUS_TONE[a.status] || "neutral"} sm>{STATUS_LABEL[a.status] || a.status}</Chip>
                    </div>
                    <div className="h3 mt4">{titleOf(a.note)}</div>
                    <div className="row between mt8 tiny muted">
                      <span>{fmtDate(a.date)}</span>
                      <Chip tone={URG_TONE[a.urgency] || "info"} sm>{URG_LABEL[a.urgency] || a.urgency}</Chip>
                    </div>
                  </div>
                ))}
                {mob.hasMore ? <button className="show-more" onClick={mob.open}>Papar {mob.expanded} aduan terkini</button> : null}
              </div>
            </>
          )}
        </div>
      </div>

      {openId ? <AduanDetail id={openId} mgmt={mgmt} onClose={() => setOpenId(null)} onChanged={load} /> : null}
      {newOpen ? <AduanNew onClose={() => setNewOpen(false)} onSaved={() => { setNewOpen(false); load(); }} /> : null}
    </div>
  );
}

function AduanDetail({ id, mgmt, onClose, onChanged }: { id: number; mgmt: boolean; onClose: () => void; onChanged: () => void }) {
  const ctx = useApp();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [urgency, setUrgency] = useState("");
  const [pic, setPic] = useState("");
  const [reply, setReply] = useState("");
  const [team, setTeam] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await api(`/complaint?id=${id}&user=${ctx.user?.id || 0}`);
    if (r.ok) {
      setData(r.data);
      setStatus(r.data.complaint.status || "");
      setUrgency(r.data.complaint.urgency || "");
      setPic(r.data.complaint.pic ? String(r.data.complaint.pic) : "");
    } else ctx.toast(r.error || "Aduan tidak ditemui.", "error");
    setLoading(false);
  }, [id, ctx.user?.id]);

  useEffect(() => {
    load();
    if (mgmt) {
      api(`/users?team=1&limit=50&user=${ctx.user?.id || 0}`).then((r) => {
        if (r.ok) setTeam(r.data?.users || []);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const save = async () => {
    if (!mgmt) return;
    setBusy(true);
    const r = await api("/complaint/update", { method: "POST", body: { user: ctx.user?.id, id, status, urgency, pic: pic ? Number(pic) : 0 } });
    setBusy(false);
    if (!r.ok) {
      ctx.toast(r.error || "Gagal mengemas kini aduan.", "error");
      return;
    }
    ctx.toast("Aduan dikemas kini.");
    onChanged();
    load();
  };

  const sendReply = async () => {
    if (reply.trim().length < 3) {
      ctx.toast("Masukkan catatan tindakan sekurang-kurangnya 3 aksara.", "error");
      return;
    }
    setBusy(true);
    const r = await api("/complaint/reply", { method: "POST", body: { user: ctx.user?.id, id, note: reply.trim() } });
    setBusy(false);
    if (!r.ok) {
      ctx.toast(r.error || "Gagal menghantar balasan.", "error");
      return;
    }
    setReply("");
    ctx.toast("Balasan dihantar.");
    load();
  };

  const c = data?.complaint;
  const replies = data?.replies || [];

  return (
    <Modal open title={c ? c.ref_no : "Aduan"} sub="Butiran dan tindakan aduan" onClose={onClose} size="wide">
      {loading && !c ? (
        <Loader />
      ) : c ? (
        <div className="col gap16">
          <div>
            <div className="row wrap" style={{ gap: 8 }}>
              <Chip tone={STATUS_TONE[c.status] || "neutral"}>{STATUS_LABEL[c.status] || c.status}</Chip>
              <Chip tone={URG_TONE[c.urgency] || "info"}>{URG_LABEL[c.urgency] || c.urgency}</Chip>
              <Chip tone="neutral" dot={false}>{TYPE_LABEL[c.type] || c.type}</Chip>
            </div>
            <div className="h2 mt8">{titleOf(c.note)}</div>
            <div className="small muted mt4">{fmtDate(c.date, true)} · Pengadu: {c.complainant || "-"} · Pegawai: {c.officer || "Belum ditugaskan"}</div>
          </div>
          {bodyOf(c.note) ? <div className="note" style={{ whiteSpace: "pre-wrap" }}>{bodyOf(c.note)}</div> : null}
          {c.attach ? (
            <a className="btn ghost sm" style={{ width: "fit-content" }} href={`${API}/upload/aduan/${encodeURIComponent(c.attach)}?token=${encodeURIComponent(ctx.token)}`} target="_blank" rel="noreferrer">
              <Paperclip size={14} /> {c.attach}
            </a>
          ) : null}

          {mgmt ? (
            <div className="form-grid">
              <Field label="Status">
                <Picker value={status} onChange={(v) => setStatus(String(v))} options={Object.keys(STATUS_LABEL).map((k) => ({ value: k, label: STATUS_LABEL[k] }))} />
              </Field>
              <Field label="Keutamaan">
                <Picker value={urgency} onChange={(v) => setUrgency(String(v))} options={Object.keys(URG_LABEL).map((k) => ({ value: k, label: URG_LABEL[k] }))} />
              </Field>
              <Field label="Pegawai" className="span2">
                <Picker value={pic} onChange={(v) => setPic(String(v))} options={[{ value: "", label: "Belum ditugaskan" }, ...team.map((u) => ({ value: String(u.id), label: u.name, detail: u.email || u.type }))]} />
              </Field>
            </div>
          ) : null}

          <div>
            <div className="micro mb8">TINDAKAN &amp; BALASAN</div>
            {replies.length === 0 ? (
              <div className="empty" style={{ padding: 14 }}>Belum ada balasan.</div>
            ) : (
              <div className="col" style={{ gap: 8 }}>
                {replies.map((r: any) => (
                  <div key={r.id} className="note">
                    <div style={{ whiteSpace: "pre-wrap" }}>{r.note}</div>
                    <div className="tiny faint mt4">{r.user || "Sistem"} · {fmtDate(r.date, true)}</div>
                  </div>
                ))}
              </div>
            )}
            <div className="row top mt12">
              <textarea className="textarea grow" style={{ minHeight: 70 }} value={reply} placeholder="Tulis balasan atau catatan tindakan..." onChange={(e) => setReply(e.target.value)} />
              <button className="btn" onClick={sendReply} disabled={busy}><Send size={14} /> Hantar</button>
            </div>
          </div>

          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button className="btn ghost" onClick={onClose}>Tutup</button>
            {mgmt ? (
              <button className="btn" onClick={save} disabled={busy}>
                {busy ? <Loader2 size={15} className="spin" /> : null} Simpan Perubahan
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

function AduanNew({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const ctx = useApp();
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [type, setType] = useState("TERBUKA");
  const [urgency, setUrgency] = useState("NORMAL");
  const [att, setAtt] = useState<{ name: string; data: string } | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const pickFile = (f: File | null) => {
    if (!f) return setAtt(null);
    if (f.size > 8 * 1024 * 1024) {
      ctx.toast("Saiz fail melebihi 8MB.", "error");
      return;
    }
    const fr = new FileReader();
    fr.onload = () => setAtt({ name: f.name, data: String(fr.result || "") });
    fr.readAsDataURL(f);
  };
  const save = async () => {
    setBusy(true);
    setErrs({});
    const r = await api("/complaint/save", {
      method: "POST",
      body: {
        user: ctx.user?.id,
        title: title.trim(),
        description: desc.trim(),
        type,
        urgency,
        attachment_name: att?.name || "",
        attachment_data: att?.data || "",
      },
    });
    setBusy(false);
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      ctx.toast(r.error || "Gagal menghantar aduan.", "error");
      return;
    }
    ctx.toast("Aduan berjaya dihantar.");
    onSaved();
  };
  return (
    <Modal
      open
      title="Aduan Baharu"
      sub="Hantar aduan baharu untuk tindakan urus setia."
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Batal</button>
          <button className="btn" onClick={save} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : null} Hantar Aduan</button>
        </>
      }
    >
      <div className="col gap14">
        <Field label="Tajuk aduan" error={errs.title}>
          <input className={"input" + (errs.title ? " err" : "")} value={title} placeholder="Ringkasan aduan" onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Kategori">
          <div className="row wrap">
            {Object.keys(TYPE_LABEL).map((k) => (
              <button key={k} type="button" className={"tag-tab" + (type === k ? " active" : "")} onClick={() => setType(k)}>{TYPE_LABEL[k]}</button>
            ))}
          </div>
        </Field>
        <Field label="Keutamaan">
          <div className="row wrap">
            {Object.keys(URG_LABEL).map((k) => (
              <button key={k} type="button" className={"tag-tab" + (urgency === k ? " active" : "")} onClick={() => setUrgency(k)}>{URG_LABEL[k]}</button>
            ))}
          </div>
        </Field>
        <Field label="Butiran aduan" error={errs.description}>
          <textarea className={"textarea" + (errs.description ? " err" : "")} value={desc} placeholder="Terangkan butiran aduan anda..." onChange={(e) => setDesc(e.target.value)} />
        </Field>
        <Field label="Lampiran (pilihan)" error={errs.attachment}>
          <div className="row wrap">
            <label className="btn ghost sm" style={{ cursor: "pointer" }}>
              <Paperclip size={14} /> Pilih fail
              <input type="file" style={{ display: "none" }} onChange={(e) => pickFile(e.target.files?.[0] || null)} />
            </label>
            {att ? <span className="small muted">{att.name}</span> : <span className="small faint">Tiada fail dipilih</span>}
          </div>
        </Field>
        <div className="tiny faint">Urus setia akan menghubungi anda dalam tempoh 3 hari bekerja.</div>
      </div>
    </Modal>
  );
}
