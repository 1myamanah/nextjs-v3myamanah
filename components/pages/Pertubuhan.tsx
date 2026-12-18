"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Download, Loader2, MapPin, Pencil, Plus, Users2, Trash2 } from "lucide-react";
import { api, fmtDate, fmtNum } from "@/lib/client";
import { useApp } from "../AppProvider";
import { Avatar, Chip, Empty, Field, Loader, PageHead, PasswordModal, Picker, SearchInput, Tabs, useShowMore } from "../ui";
import { exportTablePdf } from "@/lib/pdf";

const TYPE_TONE: Record<string, string> = { NASIONAL: "violet", NEGERI: "info", KAWASAN: "teal", CAWANGAN: "brand" };

export function PertubuhanList() {
  const ctx = useApp();
  const router = useRouter();
  const [all, setAll] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState("SEMUA");
  const [q, setQ] = useState("");
  const [negeri, setNegeri] = useState<string>("");
  const [kawasan, setKawasan] = useState<string>("");
  const [cawangan, setCawangan] = useState<string>("");
  const [page, setPage] = useState(1);
  const perPage = 50;

  useEffect(() => {
    setLoading(true);
    api("/lokaliti").then((r) => {
      if (r.ok) setAll(r.data?.lokaliti || []);
      else ctx.toast(r.error || "Gagal memuatkan pertubuhan.", "error");
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.scope?.id]);

  const negeris = useMemo(() => all.filter((r) => r.type_name === "NEGERI"), [all]);
  const kawasans = useMemo(
    () => all.filter((r) => r.type_name === "KAWASAN" && (!negeri || String(r.parent) === negeri)),
    [all, negeri]
  );
  const cawangans = useMemo(
    () => all.filter((r) => r.type_name === "CAWANGAN" && (!kawasan ? (!negeri || String(r.parent) === negeri) : String(r.parent) === kawasan)),
    [all, negeri, kawasan]
  );
  // when only negeri selected, cawangan parent = kawasan whose parent = negeri; need chain map
  const parentMap = useMemo(() => {
    const m: Record<string, any> = {};
    all.forEach((r) => (m[String(r.id)] = r));
    return m;
  }, [all]);

  const rows = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return all.filter((r) => {
      if (type !== "SEMUA" && r.type_name !== type) return false;
      if (negeri) {
        // descendant of negeri
        let cur = r;
        let ok = false;
        let guard = 0;
        while (cur && guard++ < 6) {
          if (String(cur.id) === negeri) {
            ok = true;
            break;
          }
          cur = cur.parent ? parentMap[String(cur.parent)] : null;
        }
        if (!ok) return false;
      }
      if (kawasan) {
        let cur = r;
        let ok = false;
        let guard = 0;
        while (cur && guard++ < 6) {
          if (String(cur.id) === kawasan) {
            ok = true;
            break;
          }
          cur = cur.parent ? parentMap[String(cur.parent)] : null;
        }
        if (!ok) return false;
      }
      if (cawangan && String(r.id) !== cawangan) return false;
      if (kw) {
        const hay = `${r.name || ""} ${r.name2 || ""} ${r.ros_ref || ""} ${r.parent_name || ""} ${r.parent_name2 || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [all, type, q, negeri, kawasan, cawangan, parentMap]);

  useEffect(() => setPage(1), [type, q, negeri, kawasan, cawangan]);

  const typeCounts = useMemo(() => {
    const c: Record<string, number> = { SEMUA: all.length, NASIONAL: 0, NEGERI: 0, KAWASAN: 0, CAWANGAN: 0 };
    all.forEach((r) => {
      if (c[r.type_name] !== undefined) c[r.type_name]++;
    });
    return c;
  }, [all]);

  const totalPimpinan = useMemo(() => all.reduce((s, r) => s + Number(r.pimpinan || 0), 0), [all]);
  const totalAhli = useMemo(() => all.reduce((s, r) => s + Number(r.ahli || 0), 0), [all]);

  const totalPages = Math.max(1, Math.ceil(rows.length / perPage));
  const paged = rows.slice((page - 1) * perPage, page * perPage);
  const mob = useShowMore(rows, 3, 5);

  const exportPdf = async () => {
    await exportTablePdf(
      "Senarai Pertubuhan",
      ["ROS Ref No", "Jenis", "Pertubuhan", "Induk", "Tel", "E-mel", "Pimpinan", "Ahli"],
      rows.map((r) => [r.ros_ref || "-", r.type_name || "-", r.name2 ? `${r.name2} (${r.name})` : r.name, r.parent_name2 || r.parent_name || "-", r.tel || "-", r.email || "-", r.pimpinan || 0, r.ahli || 0]),
      "senarai-pertubuhan.pdf",
      `Skop: ${ctx.scope?.name || "Semua"} · ${fmtNum(rows.length)} rekod`
    );
  };

  const reset = () => {
    setType("SEMUA");
    setQ("");
    setNegeri("");
    setKawasan("");
    setCawangan("");
  };

  return (
    <div className="col gap16">
      <PageHead
        eyebrow="Pertubuhan · Rangkaian Pertubuhan"
        title="Pertubuhan"
        sub="Daftar pertubuhan berdaftar ROS dan rangkaian pertubuhan — tapis mengikut negeri, kawasan dan cawangan."
        actions={
          <>
            <button className="btn ghost hide-860" onClick={exportPdf}><Download size={15} /> PDF</button>
            <button className="btn" onClick={() => router.push("/pertubuhan/baru")}><Plus size={15} /> Daftar Pertubuhan Baru</button>
          </>
        }
      />

      <div className="summary-row hide-980">
        <div className="stat-tile">
          <span className="stat-label">JUMLAH PERTUBUHAN</span>
          <span className="stat-value">{fmtNum(rows.length)}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">TOTAL PIMPINAN</span>
          <span className="stat-value">{fmtNum(totalPimpinan)}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">TOTAL AHLI</span>
          <span className="stat-value">{fmtNum(totalAhli)}</span>
        </div>
      </div>

      <div className="card flush">
        <div style={{ padding: "16px 20px 0" }}>
          <div className="row between wrap">
            <div>
              <div className="card-title">Senarai Pertubuhan</div>
              <div className="card-sub">{fmtNum(rows.length)} dipaparkan</div>
            </div>
            <SearchInput value={q} onChange={setQ} placeholder="Cari nama, ROS ref, induk..." style={{ maxWidth: 320 }} />
          </div>
          <div className="mt12">
            <Tabs
              tabs={["SEMUA", "NASIONAL", "NEGERI", "KAWASAN", "CAWANGAN"].map((t) => ({ key: t, label: t === "SEMUA" ? "Semua" : t, count: typeCounts[t] || 0 }))}
              value={type}
              onChange={setType}
            />
          </div>
          <div className="row wrap mt12">
            <Picker
              value={negeri}
              onChange={(v) => { setNegeri(String(v)); setKawasan(""); setCawangan(""); }}
              placeholder="Semua negeri"
              style={{ flex: "1 1 160px" }}
              options={[{ value: "", label: "Semua negeri" }, ...negeris.map((n) => ({ value: String(n.id), label: n.name2 || n.name, detail: n.name }))]}
            />
            <Picker
              value={kawasan}
              onChange={(v) => { setKawasan(String(v)); setCawangan(""); }}
              placeholder="Semua kawasan"
              style={{ flex: "1 1 160px" }}
              options={[{ value: "", label: "Semua kawasan" }, ...kawasans.map((n) => ({ value: String(n.id), label: n.name2 || n.name, detail: n.name }))]}
            />
            <Picker
              value={cawangan}
              onChange={(v) => setCawangan(String(v))}
              placeholder="Semua cawangan"
              style={{ flex: "1 1 160px" }}
              options={[{ value: "", label: "Semua cawangan" }, ...(cawangan ? cawangans : cawangans.slice(0, 800)).map((n) => ({ value: String(n.id), label: n.name2 || n.name, detail: n.name }))]}
            />
            <button className="btn ghost sm" onClick={reset}>Set semula</button>
          </div>
        </div>

        <div style={{ padding: "10px 20px 18px" }}>
          {loading ? (
            <Loader />
          ) : rows.length === 0 ? (
            <Empty title="Tiada pertubuhan ditemui" sub="Cuba laraskan penapis atau carian anda." />
          ) : (
            <>
              <div className="table-wrap desktop-only" style={{ margin: 0, padding: 0 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>ROS Ref No</th>
                      <th>Jenis</th>
                      <th>Pertubuhan</th>
                      <th>Induk</th>
                      <th>Tel / E-mel</th>
                      <th className="center">Pimpinan</th>
                      <th className="center">Ahli</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paged.map((r) => (
                      <tr key={r.id} style={{ cursor: "pointer" }} onClick={() => router.push(`/pertubuhan/detail?id=${r.id}`)}>
                        <td className="nowrap w700" style={{ color: "#0D1526", fontSize: 11.5 }}>{r.ros_ref || "-"}</td>
                        <td><Chip tone={TYPE_TONE[r.type_name] || "neutral"} sm>{r.type_name}</Chip></td>
                        <td>
                          <div className="cell-main">{r.name2 || r.name}</div>
                          <div className="cell-sub">{r.name}</div>
                        </td>
                        <td style={{ fontSize: 11.5 }}>{r.parent_name2 || r.parent_name || "-"}</td>
                        <td>
                          <div style={{ fontSize: 11.5 }}>{r.tel || "-"}</div>
                          <div className="cell-sub">{r.email || "-"}</div>
                        </td>
                        <td className="center w700" style={{ color: "#0D1526" }}>{fmtNum(r.pimpinan)}</td>
                        <td className="center w700" style={{ color: "#0D1526" }}>{fmtNum(r.ahli)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mobile-list">
                {mob.visible.map((r) => (
                  <div className="mobile-card" key={r.id} onClick={() => router.push(`/pertubuhan/detail?id=${r.id}`)}>
                    <div className="row between">
                      <Chip tone={TYPE_TONE[r.type_name] || "neutral"} sm>{r.type_name}</Chip>
                      <span className="tiny faint w700">{r.ros_ref || "-"}</span>
                    </div>
                    <div className="h3 mt8">{r.name2 || r.name}</div>
                    <div className="tiny muted">{r.name}</div>
                    <div className="row between mt8 small muted">
                      <span>{r.parent_name2 || r.parent_name || "-"}</span>
                      <span className="w700 ink">{fmtNum(r.ahli)} ahli</span>
                    </div>
                  </div>
                ))}
                {mob.hasMore ? (
                  <button className="show-more" onClick={mob.open}>Papar {mob.expanded} pertubuhan terkini</button>
                ) : null}
              </div>

              {totalPages > 1 ? (
                <div className="row between wrap mt16 desktop-only">
                  <div className="small muted">Halaman {page} daripada {totalPages}</div>
                  <div className="row" style={{ gap: 6 }}>
                    <button className="btn ghost sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Sebelum</button>
                    <button className="btn ghost sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Seterusnya</button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function PertubuhanDetail({ id }: { id: number }) {
  const ctx = useApp();
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [acts, setActs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"ahli" | "pimpinan" | "aktiviti">("ahli");
  const [delOpen, setDelOpen] = useState(false);
  const [uTotal, setUTotal] = useState(0);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api(`/lokaliti/${id}`),
      api(`/users?per_page=100&page=1&user=${ctx.user?.id || 0}`, { scope: id }),
      api(`/activities`, { scope: id }),
    ]).then(([d, u, a]) => {
      if (d.ok) setData(d.data);
      else ctx.toast(d.error || "Pertubuhan tidak ditemui.", "error");
      if (u.ok) {
        setUsers(u.data?.users || []);
        setUTotal(Number(u.data?.total || 0));
      }
      if (a.ok) setActs(a.data?.activities || []);
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const doDelete = async (password: string): Promise<string | null> => {
    const r = await api("/lokaliti/delete", { method: "POST", body: { user: ctx.user?.id, id, password } });
    if (!r.ok) return r.error || "Gagal memadam pertubuhan.";
    ctx.toast("Pertubuhan dipadam.");
    setDelOpen(false);
    router.push("/pertubuhan");
    return null;
  };

  if (loading) return <div className="card"><Loader label="Memuatkan pertubuhan..." /></div>;
  if (!data?.lokaliti) return <div className="card"><Empty title="Pertubuhan tidak ditemui" /></div>;
  const l = data.lokaliti;
  const people = data.people || [];
  const children = data.children || [];

  return (
    <div className="col gap16">
      <div className="row between wrap">
        <button className="btn ghost sm" onClick={() => router.push("/pertubuhan")}><ArrowLeft size={14} /> Kembali</button>
        <div className="row">
          <button className="btn ghost sm" onClick={() => router.push(`/pertubuhan/edit?id=${id}`)}><Pencil size={14} /> Kemas Kini</button>
          <button className="btn danger-soft sm" onClick={() => setDelOpen(true)}><Trash2 size={14} /> Hapus</button>
        </div>
      </div>

      <div className="card">
        <div className="row between wrap top">
          <div className="row top" style={{ gap: 14 }}>
            <span style={{ width: 52, height: 52, borderRadius: 15, background: "#F2EEFF", color: "#7A5AF8", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
              <Building2 size={24} />
            </span>
            <div>
              <div className="row wrap" style={{ gap: 8 }}>
                <h1 className="h1">{l.name}</h1>
                <Chip tone={TYPE_TONE[l.type_name] || "neutral"}>{l.type_name}</Chip>
              </div>
              <div className="small muted mt4">{l.name2 || "-"}</div>
              <div className="row wrap small muted mt8" style={{ gap: 14 }}>
                <span className="row" style={{ gap: 5 }}><MapPin size={13} /> {l.address || "Tiada alamat"}</span>
              </div>
            </div>
          </div>
          <div className="row wrap">
            <div className="stat-tile" style={{ minWidth: 110, padding: "10px 14px" }}>
              <span className="stat-label">ROS REF</span>
              <span className="w700 ink" style={{ fontSize: 13 }}>{l.ros_ref || "-"}</span>
            </div>
            <div className="stat-tile" style={{ minWidth: 90, padding: "10px 14px" }}>
              <span className="stat-label">AHLI</span>
              <span className="stat-value" style={{ fontSize: 20 }}>{fmtNum(l.ahli)}</span>
            </div>
            <div className="stat-tile" style={{ minWidth: 90, padding: "10px 14px" }}>
              <span className="stat-label">PIMPINAN</span>
              <span className="stat-value" style={{ fontSize: 20 }}>{fmtNum(l.pimpinan)}</span>
            </div>
          </div>
        </div>
        <div className="cols-2 mt16">
          <div>
            <div className="kv"><span className="k">Induk</span><span className="v">{l.parent_name || "-"}</span></div>
            <div className="kv"><span className="k">Telefon</span><span className="v">{l.tel || "-"}</span></div>
          </div>
          <div>
            <div className="kv"><span className="k">E-mel</span><span className="v">{l.email || "-"}</span></div>
            <div className="kv"><span className="k">Sub-pertubuhan</span><span className="v">{children.length}</span></div>
          </div>
        </div>
        {children.length ? (
          <div className="row wrap mt12">
            {children.slice(0, 12).map((c: any) => (
              <button key={c.id} className="chip info" style={{ border: 0 }} onClick={() => router.push(`/pertubuhan/detail?id=${c.id}`)}>{c.name}</button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="card flush">
        <div style={{ padding: "16px 20px 0" }}>
          <Tabs
            tabs={[
              { key: "ahli", label: "Ahli", count: uTotal },
              { key: "pimpinan", label: "Pimpinan", count: people.length },
              { key: "aktiviti", label: "Aktiviti", count: acts.length },
            ]}
            value={tab}
            onChange={(k) => setTab(k as any)}
          />
        </div>
        <div style={{ padding: "14px 20px 20px" }}>
          {tab === "pimpinan" ? (
            people.length === 0 ? (
              <Empty title="Tiada pimpinan direkodkan" />
            ) : (
              <div className="col">
                {people.map((p: any) => (
                  <div className="row top" key={p.user + "-" + p.role} style={{ padding: "10px 0", borderBottom: "1px solid #E9ECF2" }}>
                    <Avatar name={p.name} size={40} useAsset />
                    <div className="grow">
                      <div className="row wrap" style={{ gap: 8 }}>
                        <span className="cell-main">{p.name}</span>
                        <Chip tone="brand" sm>{p.role_name}</Chip>
                      </div>
                      <div className="row wrap tiny muted mt4" style={{ gap: 14 }}>
                        <span>Tel: {p.tel || "-"}</span>
                        <span>E-mel: {p.email || "-"}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : tab === "aktiviti" ? (
            acts.length === 0 ? (
              <Empty title="Tiada aktiviti" sub="Tiada aktiviti direkodkan untuk pertubuhan ini." />
            ) : (
              <div className="col">
                {acts.map((a: any) => (
                  <button key={a.id} className="row between" style={{ border: 0, background: "transparent", padding: "10px 0", borderBottom: "1px solid #E9ECF2", textAlign: "left" }} onClick={() => router.push(`/aktiviti/detail?id=${a.id}`)}>
                    <span>
                      <span className="cell-main" style={{ display: "block" }}>{a.name}</span>
                      <span className="tiny faint">{fmtDate(a.date_start, true)} · {a.venue || "-"}</span>
                    </span>
                    <Chip tone="brand" sm>{a.type_name || a.type_group || "AKTIVITI"}</Chip>
                  </button>
                ))}
              </div>
            )
          ) : users.length === 0 ? (
            <Empty title="Tiada ahli" sub="Tiada ahli aktif di bawah pertubuhan ini dalam skop semasa." />
          ) : (
            <div className="table-wrap desktop-only" style={{ margin: 0, padding: 0 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>No. Ahli</th>
                    <th>Nama</th>
                    <th>MyKad</th>
                    <th>Telefon</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} style={{ cursor: "pointer" }} onClick={() => router.push(`/keahlian/detail?id=${u.id}`)}>
                      <td className="tiny faint w700">{u.ref_no}</td>
                      <td>
                        <span className="row" style={{ gap: 8 }}>
                          <Avatar name={u.name} size={28} useAsset />
                          <span className="cell-main">{u.name}</span>
                        </span>
                      </td>
                      <td>{u.mykad || "-"}</td>
                      <td>{u.tel || "-"}</td>
                      <td><Chip tone="success" sm>{u.status || "-"}</Chip></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <PasswordModal
        open={delOpen}
        title="Hapus Pertubuhan"
        sub="Tindakan ini tidak boleh dibatalkan."
        confirmLabel="Hapus"
        danger
        onClose={() => setDelOpen(false)}
        onSubmit={doDelete}
      />
    </div>
  );
}

type TypeDef = { id: number; name: string };

export function PertubuhanForm({ id }: { id?: number }) {
  const ctx = useApp();
  const router = useRouter();
  const editing = !!id;
  const [types, setTypes] = useState<TypeDef[]>([]);
  const [all, setAll] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [typeId, setTypeId] = useState<number>(0);
  const [rosRef, setRosRef] = useState("");
  const [name, setName] = useState("");
  const [name2, setName2] = useState("");
  const [tel, setTel] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [picks, setPicks] = useState<Record<number, string>>({});
  const [setiausaha, setSetiausaha] = useState<string>("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [members, setMembers] = useState<any[]>([]);
  const [memberQ, setMemberQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [pwOpen, setPwOpen] = useState(false);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api("/lokaliti_types"),
      api("/lokaliti", { scope: null }),
      api("/roles"),
      editing ? api(`/lokaliti/${id}`) : Promise.resolve(null as any),
    ]).then(([t, l, r, d]) => {
      const listTypes: TypeDef[] = t.ok ? t.data?.types || [] : [];
      setTypes(listTypes);
      const arr: any[] = l.ok ? l.data?.lokaliti || [] : [];
      setAll(arr);
      setRoles(r.ok ? r.data?.roles || [] : []);
      if (editing && d?.ok && d.data?.lokaliti) {
        const row = d.data.lokaliti;
        setTypeId(Number(row.type));
        setRosRef(row.ros_ref || "");
        setName(row.name || "");
        setName2(row.name2 || "");
        setTel(row.tel || "");
        setEmail(row.email || "");
        setAddress(row.address || "");
        const map: Record<number, string> = {};
        const byId: Record<string, any> = {};
        arr.forEach((x) => (byId[String(x.id)] = x));
        const tn = row.type_name || listTypes.find((x) => x.id === Number(row.type))?.name;
        const par = byId[String(row.parent || 0)];
        if (tn === "NEGERI" && par) map[1] = String(par.id);
        if (tn === "KAWASAN" && par) map[2] = String(par.id);
        if (tn === "CAWANGAN" && par) {
          map[3] = String(par.id);
          const gp = byId[String(par.parent || 0)];
          if (gp) map[2] = String(gp.id);
        }
        setPicks(map);
      } else if (!editing) {
        setTypeId(listTypes[0]?.id || 0);
      }
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (!memberQ && members.length > 0) return;
      const r = await api(`/users?q=${encodeURIComponent(memberQ)}&type=AHLI&free=1&limit=25&user=${ctx.user?.id || 0}`);
      if (r.ok) setMembers(r.data?.users || []);
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberQ, ctx.user?.id]);

  const typeName = types.find((t) => t.id === typeId)?.name || "";
  const negeris = useMemo(() => all.filter((r) => r.type_name === "NEGERI"), [all]);
  const kawasans = useMemo(() => all.filter((r) => r.type_name === "KAWASAN" && (!picks[2] || String(r.parent) === picks[2])), [all, picks]);
  const rootN = useMemo(() => all.find((r) => r.type_name === "NASIONAL"), [all]);

  const parentId = useMemo(() => {
    if (typeName === "NASIONAL") return 0;
    if (typeName === "NEGERI") return Number(picks[1] || rootN?.id || 0);
    if (typeName === "KAWASAN") return Number(picks[2] || 0);
    if (typeName === "CAWANGAN") return Number(picks[3] || 0);
    return 0;
  }, [typeName, picks, rootN]);

  const setiaRole = useMemo(() => {
    const cands = roles.filter((r) => String(r.name || "").toUpperCase().startsWith("SETIAUSAHA"));
    return cands.find((r) => Number(r.lokaliti_type) === typeId) || cands[0];
  }, [roles, typeId]);

  const submit = async (password: string): Promise<string | null> => {
    const e: Record<string, string> = {};
    if (name.trim().length < 3) e.name = "Masukkan nama pertubuhan.";
    setErrs(e);
    if (Object.keys(e).length) return "Sila semak maklumat pertubuhan.";
    const body: any = {
      user: ctx.user?.id,
      type: typeId,
      parent: parentId,
      ros_ref: rosRef,
      name: name.trim(),
      name2: name2.trim(),
      tel: tel.trim(),
      email: email.trim(),
      address: address.trim(),
      password,
    };
    if (editing) body.id = id;
    if (!editing && setiausaha && setiaRole) {
      body.pimpinan = [{ user: Number(setiausaha), role: Number(setiaRole.id) }];
    }
    const r = await api(editing ? "/lokaliti/update" : "/lokaliti/create", { method: "POST", body });
    if (!r.ok) {
      if (r.data?.errors) setErrs(r.data.errors);
      return r.error || "Gagal menyimpan pertubuhan.";
    }
    ctx.toast(editing ? "Pertubuhan dikemas kini." : "Pertubuhan didaftarkan.");
    setPwOpen(false);
    const newId = r.data?.lokaliti?.id || id;
    router.push(`/pertubuhan/detail?id=${newId}`);
    return null;
  };

  if (loading) return <div className="card"><Loader label="Memuatkan borang..." /></div>;

  return (
    <div className="col gap16">
      <div className="row between wrap">
        <button className="btn ghost sm" onClick={() => router.push(editing ? `/pertubuhan/detail?id=${id}` : "/pertubuhan")}><ArrowLeft size={14} /> Kembali</button>
        <div className="row">
          <button className="btn" onClick={() => { setErrs({}); setPwOpen(true); }}>Simpan</button>
        </div>
      </div>
      <div>
        <div className="eyebrow">Pertubuhan · {editing ? "Kemas Kini" : "Pendaftaran Baharu"}</div>
        <h1 className="h1">{editing ? "Kemas Kini Pertubuhan" : "Daftar Pertubuhan Baru"}</h1>
      </div>
      <div className="cols-7-5">
        <div className="card">
          <div className="form-grid">
            <Field label="ROS Ref No" className="span2" error={errs.ros_ref}>
              <input className="input" value={rosRef} placeholder="Contoh: PPM/JHR 009/78 - 00045" onChange={(e) => setRosRef(e.target.value.toUpperCase())} />
            </Field>
            <Field label="Jenis pertubuhan" className="span2" error={errs.type}>
              <div className="row wrap">
                {types.map((t) => (
                  <label key={t.id} className="tag-tab" style={{ cursor: "pointer", background: typeId === t.id ? "#0D1526" : "#fff", color: typeId === t.id ? "#fff" : "#344054", borderColor: typeId === t.id ? "#0D1526" : "#E9ECF2" }}>
                    <input type="radio" name="ptype" checked={typeId === t.id} onChange={() => { setTypeId(t.id); setPicks({}); }} style={{ display: "none" }} />
                    {t.name}
                  </label>
                ))}
              </div>
            </Field>
            <Field label="Nama pertubuhan" className="span2" error={errs.name}>
              <input className={"input" + (errs.name ? " err" : "")} value={name} placeholder="Contoh: AMANAH KAWASAN MASJID TANAH" onChange={(e) => setName(e.target.value.toUpperCase())} />
            </Field>
            <Field label="Nama pendek" error={errs.name2} hint="Dipaparkan pada kad dan senarai.">
              <input className="input" value={name2} placeholder="Contoh: AMANAH MASJID TANAH" onChange={(e) => setName2(e.target.value.toUpperCase())} />
            </Field>
            <Field label="No. telefon" error={errs.tel}>
              <input className="input" value={tel} placeholder="+60..." onChange={(e) => setTel(e.target.value)} />
            </Field>
            <Field label="Alamat e-mel" error={errs.email}>
              <input className="input" value={email} placeholder="contoh@amanahnegara.my" onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Alamat berdaftar" className="span2" error={errs.address}>
              <textarea className="textarea" value={address} onChange={(e) => setAddress(e.target.value)} />
            </Field>
            {!editing && typeName !== "NASIONAL" ? (
              <Field label="Setiausaha (pilihan)" className="span2" error={errs.pimpinan} hint="Cari ahli yang belum memegang jawatan.">
                <Picker
                  value={setiausaha}
                  placeholder="Pilih ahli sebagai setiausaha"
                  options={members.map((m) => ({ value: String(m.id), label: m.name, detail: m.mykad || m.email || "" }))}
                  onChange={(v) => setSetiausaha(String(v))}
                />
              </Field>
            ) : null}
          </div>
        </div>

        <div className="col gap16">
          <div className="card">
            <div className="card-title mb12">Hierarki</div>
            <div className="col gap14">
              {typeName === "NEGERI" ? (
                <Field label="Induk (NASIONAL)">
                  <Picker
                    value={picks[1] || (rootN ? String(rootN.id) : "")}
                    placeholder="Pilih induk"
                    disabled={editing}
                    options={all.filter((r) => r.type_name === "NASIONAL").map((n) => ({ value: String(n.id), label: n.name2 || n.name, detail: n.name }))}
                    onChange={(v) => setPicks({ 1: String(v) })}
                  />
                </Field>
              ) : null}
              {typeName === "KAWASAN" || typeName === "CAWANGAN" ? (
                <Field label="Negeri">
                  <Picker
                    value={picks[2] || ""}
                    placeholder="Pilih negeri"
                    disabled={typeName === "KAWASAN" && editing}
                    options={negeris.map((n) => ({ value: String(n.id), label: n.name2 || n.name, detail: n.name }))}
                    onChange={(v) => setPicks((p) => ({ ...p, 2: String(v), 3: "" }))}
                  />
                </Field>
              ) : null}
              {typeName === "CAWANGAN" ? (
                <Field label="Kawasan">
                  <Picker
                    value={picks[3] || ""}
                    placeholder={picks[2] ? "Pilih kawasan" : "Pilih negeri dahulu"}
                    disabled={!picks[2] || editing}
                    options={kawasans.filter((k) => String(k.parent) === picks[2]).map((n) => ({ value: String(n.id), label: n.name2 || n.name, detail: n.name }))}
                    onChange={(v) => setPicks((p) => ({ ...p, 3: String(v) }))}
                  />
                </Field>
              ) : null}
              <div className="note">
                {typeName === "NASIONAL"
                  ? "Pertubuhan NASIONAL merupakan akar hierarki."
                  : `Induk: ${parentId ? all.find((x) => String(x.id) === String(parentId))?.name || "-" : "Belum dipilih"}`}
              </div>
            </div>
          </div>
          <div className="card">
            <div className="card-title mb12">Kewangan</div>
            <div className="note">
              Akaun <b>TUNAI DI TANGAN</b> akan didaftarkan secara automatik semasa pertubuhan baharu dicipta.
            </div>
            <div className="small muted mt12">Akaun bank lain boleh ditambah kemudian melalui halaman Kewangan.</div>
          </div>
        </div>
      </div>

      <PasswordModal
        open={pwOpen}
        title={editing ? "Simpan Perubahan Pertubuhan" : "Daftar Pertubuhan Baharu"}
        sub="Masukkan kata laluan anda untuk mengesahkan tindakan ini."
        confirmLabel="Simpan"
        onClose={() => setPwOpen(false)}
        onSubmit={submit}
      />
    </div>
  );
}
