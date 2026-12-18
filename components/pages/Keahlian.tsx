"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Download, Loader2, UserPlus, Users, UserCheck, Clock3 } from "lucide-react";
import { api, fmtDate, fmtNum, fmtRM, getQueryParam } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Avatar, Chip, Empty, Loader, PageHead, PasswordModal, Picker, SearchInput, StatusChip, Tabs } from "../ui";
import { exportTablePdf } from "@/lib/pdf";

const TABS = [
  { key: "", label: "Semua" },
  { key: "ACTIVE", label: "Aktif" },
  { key: "HOLD", label: "Ditahan" },
  { key: "WAITING", label: "Tunggu Lulus - Keahlian Baru" },
  { key: "TRANSFER", label: "Tunggu Lulus - Tukar Pertubuhan" },
  { key: "BERHENTI", label: "Tunggu Lulus - Berhenti Keahlian" },
];

export function KeahlianPage() {
  const ctx = useApp();
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(100);
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [modal, setModal] = useState<null | "approve" | "decline">(null);
  const [detail, setDetail] = useState<any>(null);
  const first = useRef(true);

  useEffect(() => {
    const st = getQueryParam("status");
    if (st) setStatus(st);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set("per_page", String(perPage));
    params.set("page", String(page));
    if (status) params.set("status", status);
    if (q.trim()) params.set("q", q.trim());
    if (ctx.user?.id) params.set("user", String(ctx.user.id));
    const r = await api("/users?" + params.toString());
    if (r.ok) {
      setRows(r.data?.users || []);
      setTotal(Number(r.data?.total || 0));
      setCounts(r.data?.counts || {});
    } else {
      ctx.toast(r.error || "Gagal memuatkan senarai ahli.", "error");
    }
    setLoading(false);
  }, [status, q, page, perPage, ctx.user?.id, ctx.scope?.id]);

  useEffect(() => {
    if (first.current) {
      const st = getQueryParam("status");
      if (st) {
        first.current = false;
        return;
      }
      first.current = false;
    }
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  useEffect(() => {
    setSel(new Set());
  }, [status, page, perPage, q]);

  const pendingKey = status === "TRANSFER" || status === "BERHENTI" || status === "WAITING" ? status : "";
  const selectable = pendingKey !== "";
  const pageIds = useMemo(() => rows.map((r) => Number(r.id)), [rows]);
  const allSelected = selectable && pageIds.length > 0 && pageIds.every((id) => sel.has(id));

  const toggleAll = () => {
    if (allSelected) setSel(new Set());
    else setSel(new Set(pageIds));
  };
  const toggle = (id: number) => {
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  const submitApproval = async (password: string, note: string): Promise<string | null> => {
    if (!ctx.user) return "Sesi tidak sah.";
    const ids = Array.from(sel);
    const action = modal === "approve" ? "APPROVE" : "DECLINE";
    let r;
    if (pendingKey === "TRANSFER" || pendingKey === "BERHENTI") {
      r = await api("/users/application", { method: "POST", body: { user: ctx.user.id, type: pendingKey, action, ids, password, note } });
    } else {
      r = await api("/users/status", { method: "POST", body: { user: ctx.user.id, action, ids, password, note } });
    }
    if (!r.ok) return r.error || "Tindakan gagal.";
    ctx.toast(action === "APPROVE" ? `${ids.length} rekod diluluskan.` : `${ids.length} rekod ditolak.`);
    setModal(null);
    setSel(new Set());
    load();
    return null;
  };

  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const start = total === 0 ? 0 : (page - 1) * perPage + 1;
  const end = Math.min(total, page * perPage);

  const exportPdf = async () => {
    const cols = ["No. Ahli", "Nama Ahli", "No. Kad Pengurusan", "Pertubuhan", "No. Telefon", "E-mel", "Status"];
    const body = rows.map((u) => [u.ref_no || "-", u.name || "-", u.mykad || "-", u.lokaliti_name || u.kawasan_name || "-", u.tel || "-", u.email || "-", u.status || "-"]);
    await exportTablePdf("Senarai Ahli", cols, body, "senarai-ahli.pdf", `Pertubuhan: ${ctx.scope?.name || "Semua"} · ${fmtNum(total)} rekod`);
  };

  const tabCount = (k: string) => {
    if (k === "") return counts.ALL;
    return counts[k];
  };

  const openDetail = async (u: any) => {
    router.push(`/keahlian/detail?id=${u.id}`);
  };

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Keahlian · Pendaftaran & Pengurusan"
        title="Keahlian"
        sub="Urus pendaftaran ahli, pengesahan permohonan dan status yuran di seluruh pertubuhan."
        actions={
          <>
            <button className="btn ghost hide-860" onClick={exportPdf}><Download size={15} /> PDF</button>
            <button className="btn ghost" onClick={() => router.push("/keahlian/pukal")}><Users size={15} /> Daftar Ahli Pukal</button>
            <button className="btn" onClick={() => router.push("/keahlian/baru")}><UserPlus size={15} /> Daftar Ahli Baru</button>
          </>
        }
      />

      <div className="card flush">
        <div style={{ padding: "16px 20px 0" }}>
          <div className="row between wrap">
            <div>
              <div className="card-title">Senarai Ahli</div>
              <div className="card-sub">{fmtNum(total)} dipaparkan</div>
            </div>
            <div className="row wrap" style={{ flex: "1 1 420px", justifyContent: "flex-end" }}>
              <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Cari nama atau MyKad..." />
              <div className="row" style={{ gap: 6 }}>
                <span className="tiny faint w700">SETIAP HALAMAN</span>
                <Picker
                  value={perPage}
                  style={{ width: 92 }}
                  options={[20, 50, 100].map((n) => ({ value: n, label: String(n) }))}
                  onChange={(v) => { setPerPage(Number(v)); setPage(1); }}
                />
              </div>
            </div>
          </div>
          <div className="mt12">
            <Tabs
              tabs={TABS.map((t) => ({ ...t, count: tabCount(t.key) }))}
              value={status}
              onChange={(k) => {
                setStatus(k);
                setPage(1);
              }}
            />
          </div>
          {pendingKey ? (
            <div className="row between wrap mt12" style={{ background: "#FFF9F2", border: "1px solid #FDE3C4", borderRadius: 13, padding: "9px 12px" }}>
              <label className="row small w600" style={{ gap: 8, cursor: "pointer" }}>
                {selectable ? (
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} style={{ width: 15, height: 15 }} />
                ) : null}
                <span>{sel.size > 0 ? `${sel.size} ahli dipilih` : "Pilih semua"}</span>
              </label>
              <div className="row">
                <button className="btn danger-soft sm" disabled={sel.size === 0} onClick={() => setModal("decline")} style={{ background: "#FEEBEB", color: "#B91C1C" }}>
                  Tolak
                </button>
                <button className="btn success sm" disabled={sel.size === 0} onClick={() => setModal("approve")}>
                  <UserCheck size={14} /> Lulus
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div style={{ padding: "8px 20px 16px" }}>
          {loading ? (
            <Loader />
          ) : rows.length === 0 ? (
            <Empty
              title="Tiada rekod"
              sub={
                status === "TRANSFER"
                  ? "Tiada permohonan tukar pertubuhan menunggu kelulusan."
                  : status === "BERHENTI"
                  ? "Tiada permohonan berhenti keahlian menunggu kelulusan."
                  : status === "WAITING"
                  ? "Tiada permohonan keahlian baharu menunggu kelulusan."
                  : "Tiada ahli ditemui."
              }
            />
          ) : (
            <>
              <div className="table-wrap desktop-only" style={{ margin: 0, padding: 0 }}>
                <table className="table">
                  <thead>
                    <tr>
                      {selectable ? <th style={{ width: 34 }} /> : null}
                      <th>No. Ahli</th>
                      <th>Nama Ahli</th>
                      <th>No. Kad Pengurusan</th>
                      <th>Pertubuhan</th>
                      <th>No. Telefon</th>
                      <th>E-mel</th>
                      <th>Status</th>
                      <th>Yuran</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((u) => (
                      <tr key={u.id}>
                        {selectable ? (
                          <td>
                            <input type="checkbox" checked={sel.has(Number(u.id))} onChange={() => toggle(Number(u.id))} style={{ width: 15, height: 15 }} />
                          </td>
                        ) : null}
                        <td className="nowrap tiny faint w700">{u.ref_no || "-"}</td>
                        <td>
                          <button className="row" style={{ border: 0, background: "transparent", padding: 0, textAlign: "left", gap: 9 }} onClick={() => openDetail(u)}>
                            <Avatar name={u.name} userId={u.id} token={ctx.token} hasPhoto={!!u.face_registered_at} size={32} useAsset />
                            <span>
                              <span className="cell-main link blue" style={{ textDecoration: "underline" }}>{u.name}</span>
                              {u.transfer_name || u.berhenti_date ? (
                                <span className="cell-sub">
                                  {u.transfer_name ? `Tukar ke: ${u.transfer_name}` : ""}
                                  {u.transfer_excuse || u.berhenti_excuse ? ` · ${u.transfer_excuse || u.berhenti_excuse}` : ""}
                                </span>
                              ) : null}
                            </span>
                          </button>
                        </td>
                        <td className="nowrap">{u.mykad || "-"}</td>
                        <td>
                          <div className="cell-main" style={{ fontWeight: 600, fontSize: 12 }}>{u.lokaliti_name2 || u.kawasan_name || "-"}</div>
                          {u.lokaliti_type ? <div className="cell-sub">{u.lokaliti_type}</div> : null}
                        </td>
                        <td className="nowrap">{u.tel || "-"}</td>
                        <td className="ellipsis" style={{ maxWidth: 180 }}>{u.email || "-"}</td>
                        <td>
                          <StatusChip status={u.status} />
                          {u.transfer_date ? <div className="cell-sub">Mohon: {fmtDate(u.transfer_date)}</div> : null}
                          {u.berhenti_date ? <div className="cell-sub">Mohon: {fmtDate(u.berhenti_date)}</div> : null}
                        </td>
                        <td>
                          {u.fee_name ? (
                            <div>
                              <div className="tiny w700" style={{ color: "#0D1526" }}>{u.fee_name}</div>
                              <div className="cell-sub">{fmtDate(u.fee_date)} · {fmtRM(u.fee_rm)}</div>
                            </div>
                          ) : (
                            <span className="tiny faint">Belum bayar</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mobile-list">
                {rows.map((u) => (
                  <div className="mobile-card" key={u.id}>
                    <div className="row top">
                      {selectable ? (
                        <input type="checkbox" checked={sel.has(Number(u.id))} onChange={() => toggle(Number(u.id))} style={{ width: 16, height: 16, marginTop: 3 }} />
                      ) : null}
                      <Avatar name={u.name} userId={u.id} token={ctx.token} hasPhoto={!!u.face_registered_at} size={38} useAsset />
                      <div className="grow">
                        <button className="link blue w700" style={{ fontSize: 12.5, textAlign: "left" }} onClick={() => openDetail(u)}>{u.name}</button>
                        <div className="tiny faint">{u.ref_no || "-"} · {u.mykad || "-"}</div>
                        <div className="tiny muted mt4">{u.lokaliti_name2 || u.kawasan_name || "-"}</div>
                      </div>
                      <StatusChip status={u.status} />
                    </div>
                    {u.transfer_excuse || u.berhenti_excuse ? (
                      <div className="note mt8" style={{ fontSize: 11 }}>{u.transfer_excuse || u.berhenti_excuse}</div>
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="row between wrap mt16">
                <div className="small muted">Menunjukkan {start}–{end} daripada {fmtNum(total)}</div>
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn ghost sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                    <ChevronLeft size={14} /> Sebelum
                  </button>
                  <span className="small w700" style={{ padding: "0 8px" }}>{page} / {totalPages}</span>
                  <button className="btn ghost sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                    Seterusnya <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <PasswordModal
        open={modal !== null}
        title={modal === "approve" ? "Lulus Permohonan" : "Tolak Permohonan"}
        sub={`${sel.size} rekod dipilih. Masukkan kata laluan dan catatan untuk pengesahan.`}
        confirmLabel={modal === "approve" ? "Lulus" : "Tolak"}
        danger={modal === "decline"}
        requireNote
        notePlaceholder="Catatan kelulusan"
        onClose={() => setModal(null)}
        onSubmit={submitApproval}
      />
    </div>
  );
}
