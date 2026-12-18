"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { api, fmtDate, fmtNum } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Chip, Empty, Loader, Modal, PageHead, SearchInput, Tabs, useShowMore } from "../ui";

const TYPE_LABEL: Record<string, string> = { ANN: "Pengumuman", SYSTEM: "Sistem", TINDAKAN: "Tindakan", "PENA PIMPINAN": "Pena Pimpinan" };
const TYPE_TONE: Record<string, string> = { ANN: "brand", SYSTEM: "info", TINDAKAN: "warning", "PENA PIMPINAN": "violet" };

export function NotifikasiPage() {
  const ctx = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const mob = useShowMore(rows, 3, 5);

  const load = useCallback(async () => {
    setLoading(true);
    const p = new URLSearchParams();
    p.set("user", String(ctx.user?.id || 0));
    if (type) p.set("type", type);
    const r = await api("/notifications?" + p.toString());
    if (r.ok) setRows(r.data?.notifications || []);
    else ctx.toast(r.error || "Gagal memuatkan notifikasi.", "error");
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, ctx.user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    if (!kw) return rows;
    return rows.filter((n) => `${n.title || ""} ${n.note || ""} ${n.ref_no || ""}`.toLowerCase().includes(kw));
  }, [rows, q]);

  const totalRead = rows.filter((n) => Number(n.read_count || 0) > 0).length;
  const unreadNoti = rows.length - totalRead;
  const totalRecipients = rows.reduce((s, n) => s + Number(n.recipients || 0), 0);
  const totalReads = rows.reduce((s, n) => s + Number(n.read_count || 0), 0);

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Sistem · Notifikasi"
        title="Notifikasi"
        sub="Senarai notifikasi yang dihantar kepada anda dan status pembacaan."
      />

      <div className="summary-row hide-860">
        <div className="stat-tile"><span className="stat-label">JUMLAH NOTIFIKASI</span><span className="stat-value">{fmtNum(rows.length)}</span></div>
        <div className="stat-tile"><span className="stat-label">SUDAH DIBACA</span><span className="stat-value" style={{ color: "#0E9F6E" }}>{fmtNum(totalRead)}</span></div>
        <div className="stat-tile"><span className="stat-label">BELUM DIBACA</span><span className="stat-value" style={{ color: "#B45309" }}>{fmtNum(unreadNoti)}</span></div>
      </div>

      <div className="card flush">
        <div style={{ padding: "16px 20px 0" }}>
          <div className="row between wrap">
            <div>
              <div className="card-title">Senarai Notifikasi</div>
              <div className="card-sub">{fmtNum(filtered.length)} notifikasi · {fmtNum(totalReads)}/{fmtNum(totalRecipients)} pembacaan</div>
            </div>
            <SearchInput value={q} onChange={setQ} placeholder="Cari notifikasi..." style={{ maxWidth: 300 }} />
          </div>
          <div className="mt12" style={{ paddingBottom: 12 }}>
            <Tabs
              tabs={[
                { key: "", label: "Semua" },
                { key: "ANN", label: "ANN" },
                { key: "SYSTEM", label: "SYSTEM" },
                { key: "TINDAKAN", label: "TINDAKAN" },
                { key: "PENA PIMPINAN", label: "PENA PIMPINAN" },
              ]}
              value={type}
              onChange={setType}
            />
          </div>
        </div>
        <div style={{ padding: "0 20px 18px" }}>
          {loading ? (
            <Loader />
          ) : filtered.length === 0 ? (
            <Empty title="Tiada notifikasi" sub="Belum ada notifikasi dihantar untuk pertubuhan anda." />
          ) : (
            <>
              <div className="table-wrap desktop-only" style={{ margin: 0, padding: 0 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Rujukan</th>
                      <th>Tajuk</th>
                      <th>Tarikh</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((n) => {
                      const allRead = Number(n.recipients || 0) > 0 && Number(n.read_count || 0) >= Number(n.recipients || 0);
                      return (
                        <tr key={n.id} style={{ cursor: "pointer" }} onClick={() => setOpenId(n.id)}>
                          <td className="tiny faint w700 nowrap">{n.ref_no || `N-${n.id}`}</td>
                          <td>
                            <div className="cell-main">{n.title}</div>
                            <div className="cell-sub"><Chip tone={TYPE_TONE[n.type] || "neutral"} sm>{TYPE_LABEL[n.type] || n.type}</Chip> · {n.sender || "Sistem"}</div>
                          </td>
                          <td className="nowrap">{fmtDate(n.date, true)}</td>
                          <td>
                            <Chip tone={allRead ? "success" : "warning"} sm>{allRead ? "Dibaca" : "Belum"}</Chip>
                            <div className="cell-sub">{n.read_count || 0}/{n.recipients || 0} penerima</div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="mobile-list">
                {mob.visible.map((n) => (
                  <div className="mobile-card" key={n.id} onClick={() => setOpenId(n.id)}>
                    <div className="row between">
                      <Chip tone={TYPE_TONE[n.type] || "neutral"} sm>{TYPE_LABEL[n.type] || n.type}</Chip>
                      <span className="tiny faint">{fmtDate(n.date)}</span>
                    </div>
                    <div className="h3 mt4">{n.title}</div>
                    <div className="tiny muted mt4">{n.read_count || 0}/{n.recipients || 0} penerima membaca</div>
                  </div>
                ))}
                {mob.hasMore ? <button className="show-more" onClick={mob.open}>Papar {mob.expanded} notifikasi terkini</button> : null}
              </div>
            </>
          )}
        </div>
      </div>

      {openId ? <NotiDetail id={openId} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}

function NotiDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const ctx = useApp();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api(`/notification?id=${id}&user=${ctx.user?.id || 0}`).then((r) => {
      if (r.ok) setData(r.data);
      else ctx.toast(r.error || "Notifikasi tidak ditemui.", "error");
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const n = data?.notification;
  const sends = data?.sends || [];
  return (
    <Modal open title={n ? n.title : "Notifikasi"} sub={n ? `${TYPE_LABEL[n.type] || n.type} · ${fmtDate(n.date, true)}` : ""} onClose={onClose} size="wide">
      {loading && !n ? (
        <Loader />
      ) : n ? (
        <div className="col gap16">
          <div className="note" style={{ whiteSpace: "pre-wrap" }}>{n.note || "Tiada kandungan."}</div>
          <div>
            <div className="micro mb8">SENARAI PENERIMA ({sends.length})</div>
            {sends.length === 0 ? (
              <div className="empty" style={{ padding: 14 }}>Tiada penerima direkodkan.</div>
            ) : (
              <div style={{ maxHeight: 300, overflowY: "auto" }}>
                {sends.map((s: any) => (
                  <div className="row between" key={s.id} style={{ padding: "8px 0", borderBottom: "1px solid #E9ECF2" }}>
                    <div>
                      <div className="cell-main">{s.name || "-"}</div>
                      <div className="cell-sub">{s.email || "-"}</div>
                    </div>
                    <Chip tone={s.read_at ? "success" : "warning"} sm>{s.read_at ? `Dibaca ${fmtDate(s.read_at, true)}` : "Belum dibaca"}</Chip>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
