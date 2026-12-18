"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, Clock, Download, ExternalLink, MapPin, Plus, Sparkles, Users } from "lucide-react";
import { API, api, fmtDate, fmtNum, fmtRM, getQueryParam } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Avatar, Chip, Empty, Field, Loader, PageHead, Picker, SearchInput, StatusChip, Tabs, useShowMore } from "../ui";
import { exportTablePdf } from "@/lib/pdf";

const ACT_TONE: Record<string, string> = { WAITING: "warning", "ON PROGRESS": "info", DONE: "success" };

function groupOf(a: any): "MESYUARAT" | "AKTIVITI" {
  return String(a.type_group || "").toUpperCase() === "MESYUARAT" ? "MESYUARAT" : "AKTIVITI";
}

export function AktivitiList({ group }: { group: "MESYUARAT" | "AKTIVITI" }) {
  const ctx = useApp();
  const router = useRouter();
  const [rows, setRows] = useState<any[]>([]);
  const [all, setAll] = useState<any[]>([]);
  const [types, setTypes] = useState<any[]>([]);
  const [lok, setLok] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [typeId, setTypeId] = useState("");
  const [lokId, setLokId] = useState("");
  const [status, setStatus] = useState("");
  const mob = useShowMore(rows, 3, 5);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    if (typeId) params.set("type", typeId);
    if (lokId) params.set("lokaliti", lokId);
    const [a, t, l] = await Promise.all([api("/activities?" + params.toString()), api("/activity_types"), api("/lokaliti")]);
    if (a.ok) setRows(a.data?.activities || []);
    else ctx.toast(a.error || "Gagal memuatkan aktiviti.", "error");
    if (t.ok) setTypes(t.data?.types || t.data?.activity_types || []);
    if (l.ok) setLok(l.data?.lokaliti || []);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, end, typeId, lokId, ctx.scope?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const groupTypes = useMemo(() => types.filter((t) => (group === "MESYUARAT" ? String(t.type || "").toUpperCase() === "MESYUARAT" : String(t.type || "").toUpperCase() !== "MESYUARAT")), [types, group]);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return rows.filter((a) => {
      if (groupOf(a) !== group) return false;
      if (status && a.status !== status) return false;
      if (typeId && String(a.type) !== typeId) return false;
      if (kw) {
        const hay = `${a.name || ""} ${a.ref_no || ""} ${a.venue || ""} ${a.lokaliti_name || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [rows, group, status, typeId, q]);

  const statusCounts = useMemo(() => {
    const base = rows.filter((a) => groupOf(a) === group && (!typeId || String(a.type) === typeId));
    const c: Record<string, number> = { "": base.length, WAITING: 0, "ON PROGRESS": 0, DONE: 0 };
    base.forEach((a) => {
      if (c[a.status] !== undefined) c[a.status]++;
    });
    return c;
  }, [rows, group, typeId]);

  const title = group === "MESYUARAT" ? "Mesyuarat" : "Aktiviti";
  const noun = group === "MESYUARAT" ? "Mesyuarat" : "Aktiviti";

  const exportPdf = async () => {
    await exportTablePdf(
      `Senarai ${noun}`,
      ["Rujukan", "Nama", "Jenis", "Pertubuhan", "Tarikh", "Hadir", "Status"],
      filtered.map((a) => [a.ref_no || "-", a.name || "-", a.type_name || "-", a.lokaliti_name || "-", fmtDate(a.date_start, true), a.hadir || 0, a.status || "-"]),
      `senarai-${noun.toLowerCase()}.pdf`,
      `Pertubuhan: ${ctx.scope?.name || "Semua"} · ${fmtNum(filtered.length)} rekod`
    );
  };

  return (
    <div className="col gap16">
      <PageHead
        eyebrow={`${title} · ${group === "MESYUARAT" ? "Agenda & Kehadiran" : "Program & Kehadiran"}`}
        title={title}
        sub={
          group === "MESYUARAT"
            ? "Urus mesyuarat pertubuhan, agenda, perwakilan dan kehadiran ahli."
            : "Urus program dan aktiviti pertubuhan, kehadiran serta dokumentasi."
        }
        actions={
          <>
            <button className="btn ghost hide-860" onClick={exportPdf}><Download size={15} /> PDF</button>
            <button className="btn" onClick={() => router.push(`/aktiviti/baru?group=${group.toLowerCase()}`)}><Plus size={15} /> {noun} Baharu</button>
          </>
        }
      />

      <div className="card flush">
        <div style={{ padding: "16px 20px 0" }}>
          <div className="row between wrap">
            <div>
              <div className="card-title">Senarai {noun}</div>
              <div className="card-sub">{fmtNum(filtered.length)} dipaparkan</div>
            </div>
            <SearchInput value={q} onChange={setQ} placeholder={`Cari ${noun.toLowerCase()}...`} style={{ maxWidth: 300 }} />
          </div>
          <div className="row wrap mt12">
            <Field label="Tarikh Mula" style={{ flex: "1 1 150px" }}>
              <input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label="Tarikh Akhir" style={{ flex: "1 1 150px" }}>
              <input className="input" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
            </Field>
            <Field label="Jenis" style={{ flex: "1 1 170px" }}>
              <Picker
                value={typeId}
                onChange={(v) => setTypeId(String(v))}
                options={[{ value: "", label: "Semua jenis" }, ...groupTypes.map((t) => ({ value: String(t.id), label: t.name, detail: t.iso || "" }))]}
              />
            </Field>
            <Field label="Pertubuhan" style={{ flex: "1 1 190px" }}>
              <Picker
                value={lokId}
                onChange={(v) => setLokId(String(v))}
                options={[{ value: "", label: "Semua pertubuhan" }, ...lok.map((l) => ({ value: String(l.id), label: l.name2 || l.name, detail: l.type_name }))]}
              />
            </Field>
            <button className="btn ghost sm" style={{ alignSelf: "flex-end" }} onClick={() => { setStart(""); setEnd(""); setTypeId(""); setLokId(""); setQ(""); setStatus(""); }}>
              Set semula
            </button>
          </div>
          <div className="mt12" style={{ paddingBottom: 12 }}>
            <Tabs
              tabs={[
                { key: "", label: "Semua", count: statusCounts[""] || 0 },
                { key: "WAITING", label: "Akan Datang", count: statusCounts.WAITING || 0 },
                { key: "ON PROGRESS", label: "Berlangsung", count: statusCounts["ON PROGRESS"] || 0 },
                { key: "DONE", label: "Selesai", count: statusCounts.DONE || 0 },
              ]}
              value={status}
              onChange={setStatus}
            />
          </div>
        </div>
        <div style={{ padding: "0 20px 18px" }}>
          {loading ? (
            <Loader />
          ) : filtered.length === 0 ? (
            <Empty title={`Tiada ${noun.toLowerCase()}`} sub="Tiada rekod sepadan dengan penapis semasa." />
          ) : (
            <>
              <div className="table-wrap desktop-only" style={{ margin: 0, padding: 0 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Rujukan</th>
                      <th>Nama</th>
                      <th>Pertubuhan</th>
                      <th>Tarikh</th>
                      <th className="center">Hadir</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((a) => (
                      <tr key={a.id} style={{ cursor: "pointer" }} onClick={() => router.push(`/aktiviti/detail?id=${a.id}`)}>
                        <td className="nowrap tiny w700 faint">{a.ref_no || "-"}</td>
                        <td>
                          <div className="cell-main">{a.name}</div>
                          <div className="cell-sub">{a.type_name || a.type_group || "-"}</div>
                        </td>
                        <td style={{ fontSize: 11.5 }}>{a.lokaliti_name2 || a.lokaliti_name || "-"}</td>
                        <td className="nowrap">{fmtDate(a.date_start, true)}</td>
                        <td className="center w700 ink">{fmtNum(a.hadir)}</td>
                        <td><Chip tone={ACT_TONE[a.status] || "neutral"} sm>{a.status}</Chip></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mobile-list">
                {mob.visible.map((a) => (
                  <div className="mobile-card" key={a.id} onClick={() => router.push(`/aktiviti/detail?id=${a.id}`)}>
                    <div className="row between">
                      <span className="tiny faint w700">{a.ref_no || "-"}</span>
                      <Chip tone={ACT_TONE[a.status] || "neutral"} sm>{a.status}</Chip>
                    </div>
                    <div className="h3 mt8">{a.name}</div>
                    <div className="row wrap tiny muted mt8" style={{ gap: 12 }}>
                      <span className="row" style={{ gap: 4 }}><CalendarDays size={12} /> {fmtDate(a.date_start, true)}</span>
                      <span className="row" style={{ gap: 4 }}><Users size={12} /> {a.hadir || 0} hadir</span>
                    </div>
                  </div>
                ))}
                {mob.hasMore ? <button className="show-more" onClick={mob.open}>Papar {mob.expanded} {noun.toLowerCase()} terkini</button> : null}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function AktivitiDetail({ id }: { id: number }) {
  const ctx = useApp();
  const router = useRouter();
  const [a, setA] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"maklumat" | "agenda" | "kehadiran">("maklumat");

  useEffect(() => {
    setLoading(true);
    api(`/activity?id=${id}&user=${ctx.user?.id || 0}`).then((r) => {
      if (r.ok) setA(r.data?.activity);
      else ctx.toast(r.error || "Aktiviti tidak ditemui.", "error");
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) return <div className="card"><Loader label="Memuatkan aktiviti..." /></div>;
  if (!a) return <div className="card"><Empty title="Aktiviti tidak ditemui" /></div>;
  const img = a.photo ? `${API}/upload/activity/${a.photo}` : "/images/aktiviti_default_banner.jpg";
  const agendas = a.agendas || [];
  const attendees = a.attendees || [];
  const docs = a.documents || [];

  return (
    <div className="col gap16">
      <div className="row between wrap">
        <button className="btn ghost sm" onClick={() => router.push(groupOf(a) === "MESYUARAT" ? "/mesyuarat" : "/aktiviti")}><ArrowLeft size={14} /> Kembali</button>
        <div className="row">
          <button className="btn ghost sm" onClick={() => router.push(`/aktiviti/edit?id=${id}`)}>Kemas Kini</button>
        </div>
      </div>

      <div className="card flush">
        <div style={{ position: "relative", height: 200, overflow: "hidden" }}>
          <img src={img} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(13,21,38,0.1), rgba(13,21,38,0.82))" }} />
          <div style={{ position: "absolute", left: 22, right: 22, bottom: 16, color: "#fff" }}>
            <div className="row wrap" style={{ gap: 8 }}>
              <Chip tone="brand">{a.type_name || a.type_group || "AKTIVITI"}</Chip>
              <Chip tone={ACT_TONE[a.status] || "neutral"}>{a.status}</Chip>
              <span className="tiny" style={{ opacity: 0.75 }}>{a.ref_no}</span>
            </div>
            <h1 style={{ margin: "8px 0 0", fontSize: 22, fontWeight: 800, letterSpacing: -0.5, color: "#fff" }}>{a.name}</h1>
          </div>
        </div>
        <div style={{ padding: "12px 20px 0" }}>
          <Tabs
            tabs={[
              { key: "maklumat", label: "Maklumat" },
              { key: "agenda", label: "Agenda", count: agendas.length },
              { key: "kehadiran", label: "Kehadiran", count: attendees.length },
            ]}
            value={tab}
            onChange={(k) => setTab(k as any)}
          />
        </div>
        <div style={{ padding: "16px 20px 20px" }}>
          {tab === "maklumat" ? (
            <div className="cols-2">
              <div>
                <div className="kv"><span className="k">Tarikh &amp; masa</span><span className="v">{fmtDate(a.date_start, true)} – {fmtDate(a.date_end, true)}</span></div>
                <div className="kv"><span className="k">Tempat</span><span className="v">{a.venue || "Akan dimaklumkan"}</span></div>
                <div className="kv"><span className="k">Pertubuhan</span><span className="v">{a.lokaliti_name2 || a.lokaliti_name || "-"}</span></div>
              </div>
              <div>
                <div className="kv"><span className="k">Yuran</span><span className="v">{Number(a.fees || 0) > 0 ? fmtRM(a.fees) : "Percuma"}</span></div>
                <div className="kv"><span className="k">Kehadiran</span><span className="v">{fmtNum(a.hadir)} ahli direkod hadir</span></div>
                <div className="kv">
                  <span className="k">Google Maps</span>
                  <span className="v">
                    {a.gmap ? (
                      <a className="link" href={a.gmap} target="_blank" rel="noreferrer">Buka di Google Maps <ExternalLink size={11} style={{ verticalAlign: -1 }} /></a>
                    ) : (
                      "-"
                    )}
                  </span>
                </div>
              </div>
              {docs.length ? (
                <div className="span2" style={{ gridColumn: "span 2" }}>
                  <div className="micro mb8">LAMPIRAN</div>
                  <div className="row wrap">
                    {docs.map((d: any) => (
                      <a key={d.id} className="btn ghost sm" href={`${API}/upload/activity/${encodeURIComponent(d.file)}?token=${encodeURIComponent(ctx.token)}`} target="_blank" rel="noreferrer">
                        {d.name}
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : tab === "agenda" ? (
            agendas.length === 0 ? (
              <Empty title="Tiada agenda" sub="Belum ada agenda direkodkan." />
            ) : (
              <div className="col">
                {agendas.map((g: any, i: number) => (
                  <div className="row top" key={g.id || i} style={{ padding: "10px 0", borderBottom: "1px solid #E9ECF2" }}>
                    <span style={{ width: 26, height: 26, borderRadius: 8, background: "#FFF3E2", color: "#E1710E", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 11, flex: "none" }}>
                      {i + 1}
                    </span>
                    <div className="grow">
                      <div className="cell-main">{g.title || g.name || g.agenda || "-"}</div>
                      {g.note ? <div className="tiny muted">{g.note}</div> : null}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : attendees.length === 0 ? (
            <Empty title="Tiada kehadiran" sub="Belum ada ahli direkodkan hadir." />
          ) : (
            <div className="col">
              {attendees.map((p: any) => (
                <div className="row" key={p.id || p.user} style={{ padding: "8px 0", borderBottom: "1px solid #E9ECF2" }}>
                  <Avatar name={p.name} userId={p.user} token={ctx.token} hasPhoto={!!p.face_registered_at} size={34} useAsset />
                  <div className="grow">
                    <div className="cell-main">{p.name}</div>
                    <div className="cell-sub">{fmtDate(p.date, true)}{p.pay_method ? ` · ${p.pay_method}` : ""}</div>
                  </div>
                  <Chip tone={p.status === "HADIR" || !p.status ? "success" : p.status === "MAYBE" ? "warning" : "danger"} sm>{p.status || "HADIR"}</Chip>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AktivitiForm({ id }: { id?: number }) {
  const ctx = useApp();
  const router = useRouter();
  const editing = !!id;
  const [types, setTypes] = useState<any[]>([]);
  const [lok, setLok] = useState<any[]>([]);
  const [group, setGroup] = useState<"MESYUARAT" | "AKTIVITI">("AKTIVITI");
  const [form, setForm] = useState<any>({
    name: "",
    type: "",
    status: "WAITING",
    locality: "",
    venue: "",
    gmap: "",
    fees: "0",
    date_start: "",
    date_end: "",
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const g = getQueryParam("group");
    if (g === "mesyuarat") setGroup("MESYUARAT");
    Promise.all([api("/activity_types"), api("/lokaliti"), editing ? api(`/activity?id=${id}&user=${ctx.user?.id || 0}`) : Promise.resolve(null as any)]).then(([t, l, a]) => {
      setTypes(t.ok ? t.data?.types || t.data?.activity_types || [] : []);
      const loks: any[] = l.ok ? l.data?.lokaliti || [] : [];
      setLok(loks);
      if (editing && a?.ok && a.data?.activity) {
        const x = a.data.activity;
        setGroup(groupOf(x) === "MESYUARAT" ? "MESYUARAT" : "AKTIVITI");
        setForm({
          name: x.name || "",
          type: String(x.type || ""),
          status: x.status || "WAITING",
          locality: String(x.locality || ""),
          venue: x.venue || "",
          gmap: x.gmap || "",
          fees: String(x.fees ?? 0),
          date_start: String(x.date_start || "").replace(" ", "T").slice(0, 16),
          date_end: String(x.date_end || "").replace(" ", "T").slice(0, 16),
        });
      } else if (!editing) {
        const loc = loks.find((x) => String(x.id) === String(ctx.scope?.id)) || loks.find((x) => x.type_name === "NASIONAL") || loks[0];
        if (loc) setForm((f: any) => ({ ...f, locality: String(loc.id) }));
      }
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));
  const groupTypes = useMemo(
    () => types.filter((t) => (group === "MESYUARAT" ? String(t.type || "").toUpperCase() === "MESYUARAT" : String(t.type || "").toUpperCase() !== "MESYUARAT")),
    [types, group]
  );

  const save = async () => {
    setBusy(true);
    setErrs({});
    const body: any = {
      user: ctx.user?.id,
      name: form.name.trim(),
      type: Number(form.type || 0),
      status: form.status,
      locality: Number(form.locality || 0),
      venue: form.venue,
      gmap: form.gmap,
      fees: form.fees,
      date_start: form.date_start.replace("T", " "),
      date_end: form.date_end.replace("T", " "),
    };
    if (editing) body.id = id;
    const r = await api("/activity/save", { method: "POST", body });
    setBusy(false);
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      ctx.toast(r.error || "Gagal menyimpan aktiviti.", "error");
      return;
    }
    ctx.toast(editing ? "Aktiviti dikemas kini." : "Aktiviti disimpan.");
    router.push(`/aktiviti/detail?id=${r.data?.activity?.id || r.data?.id || id}`);
  };

  if (loading) return <div className="card"><Loader /></div>;
  const noun = group === "MESYUARAT" ? "Mesyuarat" : "Aktiviti";

  return (
    <div className="col gap16">
      <div className="row between wrap">
        <button className="btn ghost sm" onClick={() => router.push(group === "MESYUARAT" ? "/mesyuarat" : "/aktiviti")}><ArrowLeft size={14} /> Kembali</button>
        <button className="btn" onClick={save} disabled={busy}>{busy ? "Menyimpan..." : "Simpan"}</button>
      </div>
      <div>
        <div className="eyebrow">{group} · {editing ? "Kemas Kini" : "Pendaftaran Baharu"}</div>
        <h1 className="h1">{editing ? `Kemas Kini ${noun}` : `${noun} Baharu`}</h1>
      </div>
      <div className="card">
        <div className="form-grid">
          <Field label="Nama" className="span2" error={errs.name}>
            <input className={"input" + (errs.name ? " err" : "")} value={form.name} placeholder={`Nama ${noun.toLowerCase()}`} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label="Jenis" error={errs.type}>
            <Picker
              value={form.type}
              onChange={(v) => set("type", String(v))}
              placeholder="Pilih jenis"
              options={groupTypes.map((t) => ({ value: String(t.id), label: t.name, detail: t.iso }))}
            />
          </Field>
          <Field label="Status" error={errs.status}>
            <Picker
              value={form.status}
              onChange={(v) => set("status", String(v))}
              options={[
                { value: "WAITING", label: "Akan Datang" },
                { value: "ON PROGRESS", label: "Berlangsung" },
                { value: "DONE", label: "Selesai" },
              ]}
            />
          </Field>
          <Field label="Pertubuhan" className="span2" error={errs.locality}>
            <Picker
              value={form.locality}
              onChange={(v) => set("locality", String(v))}
              options={lok.map((l) => ({ value: String(l.id), label: l.name2 || l.name, detail: `${l.type_name} · ${l.name}` }))}
            />
          </Field>
          <Field label="Tarikh mula" error={errs.date_start}>
            <input className="input" type="datetime-local" value={form.date_start} onChange={(e) => set("date_start", e.target.value)} />
          </Field>
          <Field label="Tarikh tamat" error={errs.date_end}>
            <input className="input" type="datetime-local" value={form.date_end} onChange={(e) => set("date_end", e.target.value)} />
          </Field>
          <Field label="Tempat">
            <input className="input" value={form.venue} onChange={(e) => set("venue", e.target.value)} />
          </Field>
          <Field label="Yuran (RM)">
            <input className="input" type="number" value={form.fees} onChange={(e) => set("fees", e.target.value)} />
          </Field>
          <Field label="Pautan Google Maps" className="span2">
            <input className="input" value={form.gmap} placeholder="https://maps.google.com/..." onChange={(e) => set("gmap", e.target.value)} />
          </Field>
        </div>
      </div>
    </div>
  );
}
