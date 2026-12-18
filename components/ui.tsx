"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Loader2, Search, X, Eye, EyeOff, AlertTriangle, Check, Lock } from "lucide-react";
import { facePhotoUrl, initials } from "@/lib/client";

export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        background: "#fff",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        flex: "none",
        boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
      }}
    >
      <img src="/images/logo_amanah_mark.png" alt="AMANAH" style={{ width: "82%", height: "82%", objectFit: "contain" }} />
    </span>
  );
}

export function Wordmark({ light, size = 16 }: { light?: boolean; size?: number }) {
  return (
    <span style={{ fontWeight: 800, letterSpacing: -0.3, fontSize: size, color: light ? "#fff" : "#0D1526" }}>
      AMANAH
    </span>
  );
}

export function BrandRow({ light, sub, size = 15 }: { light?: boolean; sub?: string; size?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <LogoMark size={size * 2.4} />
      <div style={{ lineHeight: 1.1 }}>
        <Wordmark light={light} size={size} />
        {sub ? (
          <div style={{ fontSize: 7.5, fontWeight: 800, letterSpacing: 1.2, marginTop: 3, color: light ? "rgba(255,255,255,0.5)" : "#98A2B3" }}>
            {sub}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function Avatar({
  name,
  userId,
  token,
  hasPhoto,
  size = 36,
  square,
  ring,
  useAsset,
}: {
  name?: string;
  userId?: number;
  token?: string;
  hasPhoto?: boolean;
  size?: number;
  square?: boolean;
  ring?: boolean;
  useAsset?: boolean;
}) {
  let photo = "";
  if (hasPhoto && userId && token) photo = facePhotoUrl(userId, token);
  else if (useAsset) {
    let h = 0;
    const s = String(name || "x");
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
    photo = `/images/avatars/a${(h % 12) + 1}.png`;
  }
  return (
    <span
      className={"avatar" + (square ? " square" : "") + (ring ? " ring" : "")}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.34) }}
    >
      {photo ? <img src={photo} alt={name || ""} /> : initials(name)}
    </span>
  );
}

const TONES: Record<string, { cls: string; dot: boolean }> = {
  brand: { cls: "brand", dot: true },
  success: { cls: "success", dot: true },
  warning: { cls: "warning", dot: true },
  danger: { cls: "danger", dot: true },
  info: { cls: "info", dot: true },
  violet: { cls: "violet", dot: true },
  teal: { cls: "teal", dot: true },
  rose: { cls: "rose", dot: true },
  sky: { cls: "sky", dot: true },
  neutral: { cls: "neutral", dot: false },
};

export function Chip({
  tone = "neutral",
  children,
  dot = true,
  sm,
  style,
  className,
}: {
  tone?: string;
  children: React.ReactNode;
  dot?: boolean;
  sm?: boolean;
  style?: React.CSSProperties;
  className?: string;
}) {
  const t = TONES[tone] || TONES.neutral;
  return (
    <span className={`chip ${t.cls}${sm ? " sm" : ""}${className ? " " + className : ""}`} style={style}>
      {dot && t.dot ? <span className="dot" /> : null}
      {children}
    </span>
  );
}

export function Field({
  label,
  error,
  hint,
  children,
  className,
  style,
}: {
  label?: string;
  error?: string | null;
  hint?: string;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={"field" + (className ? " " + className : "")} style={style}>
      {label ? <label>{label}</label> : null}
      {children}
      {error ? <span className="field-err">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  );
}

export function TextInput({
  value,
  onChange,
  placeholder,
  type,
  error,
  icon,
  disabled,
  onBlur,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  error?: boolean;
  icon?: React.ReactNode;
  disabled?: boolean;
  onBlur?: () => void;
  autoFocus?: boolean;
}) {
  const input = (
    <input
      className={"input" + (error ? " err" : "")}
      value={value}
      type={type || "text"}
      placeholder={placeholder}
      disabled={disabled}
      onBlur={onBlur}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
    />
  );
  if (icon) {
    return (
      <div className="input-icon">
        {icon}
        {input}
      </div>
    );
  }
  return input;
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  style,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className="search-box" style={style}>
      <Search size={15} />
      <input value={value} placeholder={placeholder || "Cari..."} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export type PickerOption = { value: string | number; label: string; detail?: string };

export function Picker({
  value,
  options,
  onChange,
  placeholder,
  disabled,
  error,
  style,
}: {
  value: string | number | null | undefined;
  options: PickerOption[];
  onChange: (v: string | number) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: boolean;
  style?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const sel = options.find((o) => String(o.value) === String(value ?? ""));
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    return options.filter(
      (o) => String(o.label).toLowerCase().includes(s) || String(o.detail || "").toLowerCase().includes(s)
    );
  }, [q, options]);
  return (
    <div className="picker" ref={wrap} style={style}>
      <button
        type="button"
        className={"picker-btn" + (sel ? "" : " placeholder") + (error ? " err" : "")}
        disabled={disabled}
        onClick={() => {
          setOpen((o) => !o);
          setQ("");
        }}
      >
        <span className="grow ellipsis">{sel ? sel.label : placeholder || "Pilih..."}</span>
        <ChevronDown size={15} />
      </button>
      {open ? (
        <>
          <div className="picker-pop" style={{ zIndex: 120 }}>
            <div style={{ position: "relative" }}>
              <Search size={13} style={{ position: "absolute", left: 10, top: 11, color: "#98A2B3" }} />
              <input
                className="picker-search"
                autoFocus
                value={q}
                placeholder="Cari..."
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="picker-list">
              {filtered.length === 0 ? (
                <div className="picker-empty">Tiada padanan.</div>
              ) : (
                filtered.slice(0, 150).map((o) => (
                  <button
                    key={String(o.value)}
                    type="button"
                    className={"picker-opt" + (String(o.value) === String(value ?? "") ? " sel" : "")}
                    onClick={() => {
                      onChange(o.value);
                      setOpen(false);
                    }}
                  >
                    <span className="opt-label">{o.label}</span>
                    {o.detail ? <span className="opt-detail">{o.detail}</span> : null}
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

export function Tabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: string; label: string; count?: number }[];
  value: string;
  onChange: (k: string) => void;
}) {
  return (
    <div className="tag-tabs">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          className={"tag-tab" + (t.key === value ? " active" : "")}
          onClick={() => onChange(t.key)}
        >
          {t.label}
          {typeof t.count === "number" ? <span className="cnt">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Loader({ label = "Memuatkan data..." }: { label?: string }) {
  return (
    <div className="loader-inline">
      <Loader2 size={18} className="spin" />
      <span>{label}</span>
    </div>
  );
}

export function Empty({ title, sub }: { title?: string; sub?: string }) {
  return (
    <div className="empty">
      {title ? <div className="empty-title">{title}</div> : null}
      {sub ? <div>{sub}</div> : null}
    </div>
  );
}

export function Modal({
  open,
  title,
  sub,
  onClose,
  children,
  footer,
  size,
  closable = true,
}: {
  open: boolean;
  title?: string;
  sub?: string;
  onClose?: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "wide" | "xwide";
  closable?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape" && closable && onClose) onClose();
    };
    window.addEventListener("keydown", h);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", h);
    };
  }, [open, onClose, closable]);
  if (!open) return null;
  return (
    <div className="modal-backdrop">
      <div className={"modal" + (size === "wide" ? " wide" : size === "xwide" ? " xwide" : "")}>
        {title ? (
          <div className="modal-head">
            <div>
              <div className="modal-title">{title}</div>
              {sub ? <div className="modal-sub">{sub}</div> : null}
            </div>
            {closable ? (
              <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">
                <X size={18} />
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function PasswordModal({
  open,
  title,
  sub,
  notePlaceholder = "Catatan (pilihan)",
  confirmLabel = "Simpan",
  danger,
  requireNote,
  passwordOnly,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  sub?: string;
  notePlaceholder?: string;
  confirmLabel?: string;
  danger?: boolean;
  requireNote?: boolean;
  passwordOnly?: boolean;
  onClose: () => void;
  onSubmit: (password: string, note: string) => Promise<string | null | void>;
}) {
  const [password, setPassword] = useState("");
  const [note, setNote] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setPassword("");
      setNote("");
      setErr(null);
      setShow(false);
      setBusy(false);
    }
  }, [open]);
  if (!open) return null;
  const submit = async () => {
    if (!password && !passwordOnly) {
      setErr("Masukkan kata laluan anda.");
      return;
    }
    if (requireNote && note.trim().length < 3) {
      setErr("Masukkan catatan sekurang-kurangnya 3 aksara.");
      return;
    }
    setBusy(true);
    setErr(null);
    const res = await onSubmit(password, note.trim());
    setBusy(false);
    if (res) setErr(res);
  };
  return (
    <Modal
      open={open}
      title={title}
      sub={sub}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
            Batal
          </button>
          <button type="button" className={"btn" + (danger ? " danger" : "")} onClick={submit} disabled={busy}>
            {busy ? <Loader2 size={15} className="spin" /> : null}
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="col gap14">
        {!passwordOnly ? (
          <Field label="Kata laluan akaun" error={err && err.toLowerCase().includes("kata laluan") ? err : null}>
            <div className="input-icon">
              <Lock size={15} />
              <input
                className={"input" + (err && err.toLowerCase().includes("kata laluan") ? " err" : "")}
                style={{ paddingRight: 40 }}
                type={show ? "text" : "password"}
                value={password}
                autoFocus
                placeholder="Masukkan kata laluan"
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submit();
                }}
              />
              <button
                type="button"
                className="icon-btn"
                style={{ position: "absolute", right: 3, top: 3, width: 36, height: 36 }}
                onClick={() => setShow((s) => !s)}
                aria-label="Lihat kata laluan"
              >
                {show ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </Field>
        ) : null}
        {!passwordOnly ? (
          <Field label={notePlaceholder} error={err && !err.toLowerCase().includes("kata laluan") ? err : null}>
            <textarea
              className="textarea"
              style={{ minHeight: 78 }}
              value={note}
              placeholder={notePlaceholder}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        ) : null}
        {err && passwordOnly ? <div className="note danger">{err}</div> : null}
      </div>
    </Modal>
  );
}

export function ConfirmModal({
  open,
  title,
  sub,
  message,
  confirmLabel = "Teruskan",
  danger,
  busy,
  onClose,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  sub?: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onClose: () => void;
  onConfirm: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Modal
      open={open}
      title={title}
      sub={sub}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
            Batal
          </button>
          <button type="button" className={"btn" + (danger ? " danger" : "")} onClick={onConfirm} disabled={busy}>
            {busy ? <Loader2 size={15} className="spin" /> : null}
            {confirmLabel}
          </button>
        </>
      }
    >
      {message ? (
        <div className={"note" + (danger ? " danger" : "")} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <AlertTriangle size={17} style={{ flex: "none", marginTop: 1 }} />
          <span>{message}</span>
        </div>
      ) : null}
      {children}
    </Modal>
  );
}

export function PageHead({
  eyebrow,
  title,
  sub,
  actions,
  chip,
}: {
  eyebrow?: string;
  title: string;
  sub?: string;
  actions?: React.ReactNode;
  chip?: React.ReactNode;
}) {
  return (
    <div className="section-head">
      <div style={{ minWidth: 0 }}>
        {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
        <div className="row wrap" style={{ gap: 10 }}>
          <h1 className="h1">{title}</h1>
          {chip}
        </div>
        {sub ? <div className="page-sub">{sub}</div> : null}
      </div>
      {actions ? <div className="row wrap">{actions}</div> : null}
    </div>
  );
}

export function StatusChip({ status }: { status?: string | null }) {
  const s = String(status || "").toUpperCase();
  if (!s) return <Chip tone="neutral" dot={false}>-</Chip>;
  if (s === "ACTIVE" || s === "PAID" || s === "COMPLETED" || s === "SELESAI")
    return <Chip tone="success">{s === "PAID" ? "Dibayar" : s === "ACTIVE" ? "Aktif" : "Selesai"}</Chip>;
  if (s === "WAITING" || s === "NEW" || s === "BAHARU")
    return <Chip tone="warning">{s === "WAITING" ? "Menunggu" : "Baharu"}</Chip>;
  if (s === "HOLD" || s === "ON PROGRESS" || s === "DALAM TINDAKAN")
    return <Chip tone="info">{s === "HOLD" ? "Ditahan" : "Dalam Tindakan"}</Chip>;
  if (s === "TRANSFER") return <Chip tone="violet">Tukar Pertubuhan</Chip>;
  if (s === "BERHENTI" || s === "DECLINE" || s === "DITOLAK") return <Chip tone="danger">{s === "BERHENTI" ? "Berhenti" : "Ditolak"}</Chip>;
  return <Chip tone="neutral" dot={false}>{s}</Chip>;
}

export function useShowMore<T>(items: T[], initial = 3, expanded = 5) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
  }, [items.length]);
  const visible = open ? items.slice(0, expanded) : items.slice(0, initial);
  const hasMore = !open && items.length > initial;
  return { visible, hasMore, open: () => setOpen(true), expanded };
}
