"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  AtSign,
  BadgeCheck,
  Check,
  ChevronDown,
  Compass,
  ExternalLink,
  Flag,
  Gavel,
  Globe2,
  Handshake,
  Heart,
  HeartHandshake,
  Landmark,
  Loader2,
  LogIn,
  MailCheck,
  MapPin,
  Menu,
  Phone,
  Send,
  ShieldCheck,
  Users,
  CalendarX2,
} from "lucide-react";
import { API, api, fmtDate } from "@/lib/client";

const INK = "#0D1526";
const INK_SOFT = "#344054";
const MUTED = "#667085";
const FAINT = "#98A2B3";
const LINE = "#E9ECF2";
const BRAND = "#F7921F";
const BRAND_DEEP = "#E1710E";
const BRAND_SOFT = "#FFF3E2";
const BRAND_TINT = "#FFF9F2";

const MENU = ["Utama", "Tentang Kami", "Keahlian", "Aktiviti", "Hubungi Kami"];

const DEMO_ORG = {
  owner_name: "Parti Amanah Negara",
  owner_ref_no: "PPM-025-14-12052018",
  owner_tel: "06-234 7788",
  owner_email: "admin@myamanah.my",
  owner_web: "myamanah.my",
  owner_address: "Wisma Amanah, Jalan Merdeka, 75450 Melaka",
};

const RAHMAH_VALUES: [string, string, string][] = [
  ["R", "Rahmah", "Kasih sayang dan empati yang mendorong tindakan demi kebaikan orang lain."],
  ["A", "Amanah", "Jujur, bertanggungjawab dan berintegriti dalam memegang kuasa."],
  ["H", "Hikmah", "Bijaksana, rasional dan seimbang dalam membuat keputusan."],
  ["M", "Muafakat", "Sepakat dan bekerjasama, mengutamakan kepentingan bersama."],
  ["A", "Adil", "Saksama, tidak berat sebelah dan meletakkan sesuatu pada tempatnya."],
  ["H", "Hormat", "Menghargai maruah, pandangan dan hak orang lain."],
];

const PRINCIPLES: { icon: React.ReactNode; title: string; points: string[] }[] = [
  {
    icon: <Heart size={18} />,
    title: "Rahmah Wasatiyyah",
    points: [
      "Islam sebagai rahmat untuk seluruh alam.",
      "Tegas pada prinsip, sederhana dalam pendekatan.",
      "Menolak fahaman melampau dan ekstremisme.",
    ],
  },
  {
    icon: <Flag size={18} />,
    title: "Melayu Bermaruah",
    points: [
      "Bangsa berilmu, berintegriti dan berdaya saing.",
      "Pembelaan hak secara bermaruah dan berperlembagaan.",
      "Keadilan dan kesejahteraan untuk semua.",
    ],
  },
  {
    icon: <Landmark size={18} />,
    title: "Negara Madani & Demokrasi",
    points: [
      "Kestabilan politik dan reformasi institusi.",
      "Ekonomi inklusif serta pembasmian kemiskinan.",
      "Perpaduan nasional dalam masyarakat majmuk.",
    ],
  },
  {
    icon: <Users size={18} />,
    title: "Rakyat & Keadilan Sosial",
    points: [
      "Setiap dasar berpaksikan kesejahteraan rakyat.",
      "Peluang adil dan agihan sumber yang saksama.",
      "Pendidikan, kesihatan dan pekerjaan bermaruah.",
    ],
  },
];

const GOALS = [
  "Memartabatkan Islam sebagai dasar perjuangan.",
  "Membina negara dan masyarakat madani — Islam sebagai rahmat untuk semua.",
  "Tadbir urus baik: amanah, keadilan, kesaksamaan, kecekapan dan ketelusan.",
  "Pendekatan berhikmah dan wasatiyyah dalam kerangka Perlembagaan Persekutuan.",
  "Wadah perjuangan inklusif merentasi kaum, budaya dan agama.",
  "Menghormati Perlembagaan, kebebasan asasi dan kedaulatan undang-undang.",
];

const AGENDA = [
  "Memperkukuh kestabilan politik negara.",
  "Reformasi institusi dan tadbir urus.",
  "Pemulihan dan pengukuhan ekonomi negara.",
  "Pembasmian kemiskinan dan pembangunan inklusif.",
  "Mengurangkan beban kos sara hidup.",
  "Memperkukuh perpaduan nasional.",
  "Memperkasa peranan Malaysia di persada antarabangsa.",
  "Memperkukuh pendidikan dan generasi masa depan.",
  "Pembangunan berteraskan nilai dan integriti.",
];

const STANCES: [React.ReactNode, string][] = [
  [<Globe2 size={14} key="g" />, "Solidariti terhadap Palestin"],
  [<Gavel size={14} key="v" />, "Menentang penindasan global"],
  [<HeartHandshake size={14} key="h" />, "Diplomasi kemanusiaan"],
  [<Compass size={14} key="c" />, "Malaysia di pentas antarabangsa"],
  [<Handshake size={14} key="k" />, "Kerjasama global untuk keamanan"],
];

const PRESIDENT_MESSAGE =
  "Assalamualaikum dan salam sejahtera. Terima kasih kerana bersama MYAMANAH. " +
  "Perjuangan kami berpaksi pada Politik Rahmah — membawa kasih sayang, keadilan dan maruah " +
  "kepada setiap rakyat demi membina Negara Madani yang aman, adil dan sejahtera. " +
  "Setiap ahli adalah amanah; marilah kita berganding bahu berkhidmat kepada komuniti " +
  "dengan penuh integriti. Bersama, kita lebih kuat.";

export function LpLogoMark({ size = 36, radius }: { size?: number; radius?: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        padding: size * 0.12,
        borderRadius: radius ?? size * 0.3,
        background: "#fff",
        border: `${Math.max(1, size * 0.03)}px solid #F1E4D4`,
        boxShadow: `0 ${size * 0.12}px ${size * 0.3}px rgba(247,146,31,0.28)`,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "none",
        boxSizing: "border-box",
      }}
    >
      <img src="/images/logo_amanah_mark.png" alt="AMANAH" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
    </span>
  );
}

export function LpWordmark({ size = 18, light = false, showMark = true }: { size?: number; light?: boolean; showMark?: boolean }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", flex: "none" }}>
      {showMark ? (
        <>
          <LpLogoMark size={size * 1.5} />
          <span style={{ width: size * 0.38, flex: "none" }} />
        </>
      ) : null}
      <span
        style={{
          fontSize: size,
          lineHeight: 1,
          fontWeight: 800,
          letterSpacing: -0.4,
          color: light ? "#fff" : INK,
          whiteSpace: "nowrap",
        }}
      >
        AMANAH
      </span>
    </span>
  );
}

function activityImageFor(ref: string) {
  if (ref.includes("KMSY/09")) return "/images/akt_gotong.png";
  if (ref.includes("KMSY")) return "/images/akt_bakti.png";
  if (ref.includes("PEND/08")) return "/images/akt_kursus.png";
  if (ref.includes("PEND")) return "/images/akt_bengkel.png";
  if (ref.includes("KEAG")) return "/images/akt_majlis.png";
  if (ref.includes("SUKN")) return "/images/akt_sukan.png";
  return "/images/akt_bakti.png";
}

function shortDate(v: any) {
  return fmtDate(v).replace(/\s\d{4}$/, "");
}

function LoginCta({ onTap, compact }: { onTap: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={onTap}
      style={{
        height: compact ? 36 : 38,
        padding: `0 ${compact ? 10 : 13}px`,
        border: 0,
        borderRadius: 99,
        background: BRAND,
        boxShadow: "0 6px 14px rgba(247,146,31,0.2)",
        color: "#fff",
        display: "inline-flex",
        alignItems: "center",
        gap: compact ? 5 : 6,
        flex: "none",
        whiteSpace: "nowrap",
      }}
    >
      <LogIn size={compact ? 12 : 13} />
      <span style={{ fontSize: compact ? 7.5 : 8, lineHeight: 1.35, fontWeight: 800, letterSpacing: compact ? 0.8 : 1.1 }}>
        LOGIN AHLI
      </span>
    </button>
  );
}

function MenuSelect({
  selected,
  onSelected,
}: {
  selected: number;
  onSelected: (i: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);
  return (
    <div ref={wrapRef} style={{ position: "relative", flex: 1, minWidth: 0 }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Menu"
        aria-expanded={open}
        style={{
          width: "100%",
          height: 36,
          padding: "0 11px",
          borderRadius: 99,
          background: "rgba(255,255,255,0.82)",
          border: `1px solid ${LINE}`,
          display: "flex",
          alignItems: "center",
          gap: 7,
          minWidth: 0,
        }}
      >
        <Menu size={14} color={BRAND_DEEP} style={{ flex: "none" }} />
        <span
          style={{
            flex: 1,
            minWidth: 0,
            textAlign: "left",
            fontSize: 8.5,
            lineHeight: 1.35,
            fontWeight: 800,
            letterSpacing: 0.9,
            color: INK,
            textTransform: "uppercase",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {MENU[selected]}
        </span>
        <ChevronDown size={16} color={MUTED} style={{ flex: "none" }} />
      </button>
      {open ? (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 40,
            minWidth: 190,
            background: "#fff",
            borderRadius: 14,
            border: "1px solid rgba(16,24,40,0.06)",
            boxShadow: "0 10px 28px rgba(16,24,40,0.16)",
            padding: 6,
            zIndex: 60,
          }}
        >
          {MENU.map((label, i) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setOpen(false);
                onSelected(i);
              }}
              style={{
                width: "100%",
                height: 38,
                padding: "0 10px",
                border: 0,
                background: "transparent",
                borderRadius: 9,
                display: "flex",
                alignItems: "center",
                gap: 8,
                textAlign: "left",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#F6F7FA")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <span style={{ width: 18, display: "inline-flex", alignItems: "center", flex: "none" }}>
                {i === selected ? <Check size={15} color={BRAND} /> : null}
              </span>
              <span
                style={{
                  fontSize: 12.5,
                  lineHeight: 1.4,
                  fontWeight: i === selected ? 600 : 500,
                  color: i === selected ? BRAND_DEEP : INK_SOFT,
                }}
              >
                {label}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function TopNav({
  selected,
  onSelected,
  onLogin,
}: {
  selected: number;
  onSelected: (i: number) => void;
  onLogin?: () => void;
}) {
  return (
    <div
      className="lp-topnav"
      style={{
        flex: 1,
        minWidth: 0,
        display: "flex",
        alignItems: "center",
        overflowX: "auto",
        overflowY: "hidden",
        scrollbarWidth: "none",
      }}
    >
      {MENU.map((label, i) => (
        <button
          key={label}
          type="button"
          onClick={() => onSelected(i)}
          style={{
            border: 0,
            background: "transparent",
            padding: "6px 11px",
            display: "inline-flex",
            flexDirection: "column",
            alignItems: "center",
            flex: "none",
          }}
        >
          <span
            style={{
              fontSize: 9,
              lineHeight: 1.35,
              fontWeight: 800,
              letterSpacing: 1.1,
              color: selected === i ? BRAND_DEEP : MUTED,
              textTransform: "uppercase",
              whiteSpace: "nowrap",
            }}
          >
            {label}
          </span>
          <span
            style={{
              height: 2.5,
              width: selected === i ? 18 : 0,
              borderRadius: 99,
              background: BRAND,
              marginTop: 5,
              transition: "width 0.16s",
            }}
          />
        </button>
      ))}
      {onLogin ? (
        <span style={{ marginLeft: 16, flex: "none" }}>
          <LoginCta onTap={onLogin} />
        </span>
      ) : null}
    </div>
  );
}

function Backdrop() {
  return (
    <>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "linear-gradient(135deg, #FFFCF8 0%, #FFF3E1 52%, #FFF8EE 100%)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          right: -160,
          top: -100,
          width: 480,
          height: 480,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(247,146,31,0.16) 0%, rgba(247,146,31,0) 70%)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: -140,
          bottom: -160,
          width: 520,
          height: 520,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(255,196,107,0.2) 0%, rgba(255,196,107,0) 70%)",
          pointerEvents: "none",
        }}
      />
      <img
        src="/images/logo_amanah_src.png"
        alt=""
        aria-hidden="true"
        style={{
          position: "absolute",
          right: -120,
          bottom: 120,
          width: 420,
          height: 420,
          objectFit: "contain",
          opacity: 0.05,
          pointerEvents: "none",
        }}
      />
    </>
  );
}

function HeroMedia({ height, width }: { height: number; width?: number | string }) {
  return (
    <div
      style={{
        height,
        width,
        position: "relative",
        borderRadius: 26,
        overflow: "hidden",
        boxShadow: "0 18px 34px rgba(16,24,40,0.15)",
        flex: "none",
      }}
    >
      <img src="/images/login_hero.png" alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "linear-gradient(180deg, rgba(13,21,38,0) 42%, rgba(13,21,38,0.82) 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 14,
          left: 14,
          padding: "6px 10px",
          background: "rgba(255,255,255,0.16)",
          border: "1px solid rgba(255,255,255,0.3)",
          borderRadius: 99,
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#4ADE80", flex: "none" }} />
        <span style={{ fontSize: 7.5, lineHeight: 1.35, fontWeight: 800, letterSpacing: 1.3, color: "#fff" }}>
          KOMUNITI · MELAKA
        </span>
      </div>
      <div
        style={{
          position: "absolute",
          left: 15,
          right: 15,
          bottom: 15,
          display: "flex",
          alignItems: "center",
        }}
      >
        <span
          style={{
            width: 42,
            height: 42,
            borderRadius: "50%",
            overflow: "hidden",
            border: "2px solid rgba(255,255,255,0.92)",
            boxShadow: "0 4px 10px rgba(16,24,40,0.2)",
            flex: "none",
          }}
        >
          <img src="/images/avatars/mohamad_sabu.jpg" alt="Mohamad Sabu" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </span>
        <span style={{ width: 10, flex: "none" }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 12.5,
              lineHeight: 1.4,
              fontWeight: 600,
              color: "#fff",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            Mohamad Sabu
          </div>
          <div
            style={{
              fontSize: 10,
              lineHeight: 1.5,
              marginTop: 2,
              color: "rgba(255,255,255,0.65)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            Presiden Parti Amanah Negara
          </div>
        </div>
        <BadgeCheck size={18} color={BRAND} style={{ flex: "none", marginLeft: 6 }} />
      </div>
    </div>
  );
}

function Eyebrow({ children, color = BRAND_DEEP }: { children: React.ReactNode; color?: string }) {
  return (
    <div style={{ fontSize: 10.5, lineHeight: 1.35, fontWeight: 800, letterSpacing: 1.3, color, textTransform: "uppercase" }}>
      {children}
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  copy,
  trailing,
}: {
  eyebrow: string;
  title: string;
  copy?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 12 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <Eyebrow>{eyebrow}</Eyebrow>
        <div style={{ marginTop: 8, fontSize: 24, lineHeight: 1.25, fontWeight: 800, letterSpacing: -0.6, color: INK }}>
          {title}
        </div>
        {copy ? (
          <div style={{ marginTop: 6, fontSize: 12, lineHeight: 1.5, color: MUTED }}>{copy}</div>
        ) : null}
      </div>
      {trailing ? <div style={{ paddingBottom: 3, flex: "none" }}>{trailing}</div> : null}
    </div>
  );
}

function SubHeading({ eyebrow, title, copy }: { eyebrow: string; title: string; copy: string }) {
  return (
    <div>
      <Eyebrow>{eyebrow}</Eyebrow>
      <div style={{ marginTop: 8, fontSize: 19, lineHeight: 1.3, fontWeight: 700, letterSpacing: -0.3, color: INK }}>
        {title}
      </div>
      <div style={{ marginTop: 6, maxWidth: 560, fontSize: 12, lineHeight: 1.55, color: MUTED }}>{copy}</div>
    </div>
  );
}

function CheckLine({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 9 }}>
      <span
        style={{
          width: 18,
          height: 18,
          borderRadius: "50%",
          background: "#E6F7F0",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flex: "none",
        }}
      >
        <Check size={12} color="#0E9F6E" strokeWidth={3} />
      </span>
      <span style={{ fontSize: 11.5, lineHeight: 1.4, fontWeight: 600, color: INK_SOFT }}>{children}</span>
    </div>
  );
}

function AboutBanner({ cw }: { cw: number }) {
  const compact = cw < 560;
  return (
    <div
      style={{
        height: compact ? 185 : 230,
        position: "relative",
        borderRadius: 22,
        overflow: "hidden",
        border: `1px solid ${LINE}`,
        boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 8px 18px rgba(16,24,40,0.03)",
      }}
    >
      <img src="/images/tentang_banner.png" alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "linear-gradient(0deg, rgba(58,30,0,0.9) 0%, rgba(58,30,0,0) 68%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: compact ? 14 : 20,
          right: compact ? 14 : 20,
          bottom: compact ? 13 : 17,
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <span
          style={{
            width: compact ? 38 : 44,
            height: compact ? 38 : 44,
            padding: 5,
            background: "#fff",
            borderRadius: 12,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            flex: "none",
            boxSizing: "border-box",
          }}
        >
          <img src="/images/logo_amanah_src.png" alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 8.5, lineHeight: 1.35, fontWeight: 800, letterSpacing: 1.3, color: "rgba(255,255,255,0.8)" }}>
            PARTI AMANAH NEGARA
          </div>
          <div
            style={{
              marginTop: 3,
              fontSize: compact ? 14.5 : 18,
              lineHeight: 1.25,
              fontWeight: 700,
              letterSpacing: -0.2,
              color: "#fff",
            }}
          >
            Bersama rakyat, membina negara madani.
          </div>
        </div>
      </div>
    </div>
  );
}

function PresidentWelcome({ cw }: { cw: number }) {
  const inner = cw - 44;
  const wide = inner >= 560;
  const avatar = (size: number) => (
    <span
      style={{
        display: "inline-flex",
        padding: 4,
        borderRadius: "50%",
        background: BRAND_SOFT,
        flex: "none",
        boxSizing: "content-box",
      }}
    >
      <span style={{ width: size, height: size, borderRadius: "50%", overflow: "hidden", display: "inline-flex" }}>
        <img src="/images/avatars/mohamad_sabu.jpg" alt="Mohamad Sabu" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </span>
    </span>
  );
  const quote = (
    <div style={{ flex: 1, minWidth: 0 }}>
      <Eyebrow>Ucapan aluan</Eyebrow>
      <div
        style={{
          marginTop: 10,
          fontSize: 13.5,
          lineHeight: 1.7,
          fontStyle: "italic",
          color: INK_SOFT,
        }}
      >
        &ldquo;{PRESIDENT_MESSAGE}&rdquo;
      </div>
    </div>
  );
  const compactMotto = cw - 80 < 380;
  const logoSz = compactMotto ? 44 : 54;
  return (
    <div
      style={{
        background: "#fff",
        borderRadius: 22,
        border: `1px solid ${LINE}`,
        boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 8px 18px rgba(16,24,40,0.03)",
        overflow: "hidden",
        position: "relative",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          right: 6,
          top: 2,
          fontSize: 78,
          lineHeight: 1,
          fontWeight: 800,
          color: "rgba(247,146,31,0.1)",
          fontFamily: "Georgia, serif",
          pointerEvents: "none",
        }}
      >
        &rdquo;
      </span>
      <div style={{ padding: 22, position: "relative" }}>
        {wide ? (
          <div style={{ display: "flex", alignItems: "stretch" }}>
            <div style={{ width: 150, flex: "none", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              {avatar(80)}
              <div style={{ marginTop: 12, fontSize: 15, lineHeight: 1.35, fontWeight: 700, letterSpacing: -0.2, color: INK, textAlign: "center" }}>
                Mohamad Sabu
              </div>
              <div style={{ marginTop: 3, fontSize: 10.5, lineHeight: 1.5, color: BRAND_DEEP, textAlign: "center" }}>
                Presiden Parti Amanah Negara
              </div>
            </div>
            <span style={{ width: 22, flex: "none" }} />
            <span style={{ width: 1, background: LINE, flex: "none" }} />
            <span style={{ width: 22, flex: "none" }} />
            {quote}
          </div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {avatar(48)}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14.5, lineHeight: 1.35, fontWeight: 700, letterSpacing: -0.2, color: INK }}>
                  Mohamad Sabu
                </div>
                <div style={{ marginTop: 2, fontSize: 10.5, lineHeight: 1.5, color: BRAND_DEEP }}>
                  Presiden Parti Amanah Negara
                </div>
              </div>
            </div>
            <div style={{ marginTop: 16 }}>{quote}</div>
          </>
        )}
        <div
          style={{
            marginTop: 18,
            padding: "16px 18px",
            background: BRAND_TINT,
            border: "1px solid rgba(247,146,31,0.25)",
            borderRadius: 16,
            display: "flex",
            alignItems: "center",
            gap: compactMotto ? 10 : 14,
          }}
        >
          <img src="/images/logo_amanah_src.png" alt="" style={{ width: logoSz, height: logoSz, objectFit: "contain", flex: "none" }} />
          <div
            style={{
              flex: 1,
              minWidth: 0,
              fontSize: compactMotto ? 17 : 20,
              lineHeight: 1.18,
              fontWeight: 800,
              letterSpacing: -0.5,
              color: BRAND_DEEP,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            Politik Rahmah, Negara Madani
          </div>
        </div>
      </div>
    </div>
  );
}

function ActivityCard({ activity }: { activity: any }) {
  const refNo = String(activity.ref_no || "");
  const fallback = activityImageFor(refNo);
  const [src, setSrc] = useState(activity.photo ? `${API}/upload/activity/${activity.photo}` : fallback);
  const venue = String(activity.venue || "").trim() || String(activity.lokaliti_name2 || activity.lokaliti_name || "").trim() || "—";
  const tag = String(activity.type_iso || "").trim() || String(activity.type_name || activity.type || "AKTIVITI").trim();
  const href = `/activity?ref=${encodeURIComponent(activity.ref_no || activity.id)}`;
  return (
    <a
      href={href}
      style={{
        display: "flex",
        flexDirection: "column",
        background: "#fff",
        borderRadius: 18,
        border: `1px solid ${LINE}`,
        boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 8px 18px rgba(16,24,40,0.03)",
        overflow: "hidden",
        minWidth: 0,
      }}
    >
      <div style={{ height: 96, position: "relative", overflow: "hidden" }}>
        <img
          src={src}
          alt={activity.name || ""}
          onError={() => setSrc(fallback)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(180deg, rgba(13,21,38,0.15) 0%, rgba(13,21,38,0.65) 100%)",
          }}
        />
        <div style={{ position: "absolute", inset: 0, padding: 11, display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
          <span
            style={{
              padding: "4px 7px",
              background: "rgba(255,255,255,0.94)",
              borderRadius: 6,
              fontSize: 9,
              lineHeight: 1.4,
              fontWeight: 600,
              color: BRAND_DEEP,
            }}
          >
            {tag}
          </span>
          <span
            style={{
              padding: "5px 8px",
              background: "#fff",
              borderRadius: 8,
              fontSize: 9.5,
              lineHeight: 1.4,
              fontWeight: 600,
              color: INK,
            }}
          >
            {shortDate(activity.date_start)}
          </span>
        </div>
      </div>
      <div style={{ padding: 14 }}>
        <div style={{ fontSize: 13.5, lineHeight: 1.35, fontWeight: 700, letterSpacing: -0.2, color: INK, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {activity.name}
        </div>
        <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 4 }}>
          <MapPin size={13} color={FAINT} style={{ flex: "none" }} />
          <span style={{ flex: 1, minWidth: 0, fontSize: 10.5, lineHeight: 1.5, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {venue}
          </span>
          <span style={{ marginLeft: 2, fontSize: 10, lineHeight: 1.5, color: FAINT, flex: "none" }}>
            {Number(activity.hadir || 0)} peserta
          </span>
        </div>
      </div>
    </a>
  );
}

function SupportForm({ onLogin }: { onLogin?: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validEmail = (v: string) => /^[\w.+-]+@[\w-]+\.[\w.]+$/.test(v.trim());

  const submit = async () => {
    setError(null);
    if (!name.trim()) return setError("Masukkan nama anda.");
    if (!validEmail(email)) return setError("Masukkan alamat e-mel yang sah.");
    if (!message.trim()) return setError("Masukkan mesej anda.");
    setBusy(true);
    const r = await api("/support", {
      method: "POST",
      body: { name: name.trim(), email: email.trim(), message: message.trim() },
      scope: null,
      token: "",
    });
    setBusy(false);
    if (!r.ok) {
      const errs = (r.data as any)?.errors;
      const first = errs && typeof errs === "object" ? Object.values(errs)[0] : null;
      setError(String(first || r.error || "E-mel tidak dapat dihantar. Sila cuba lagi."));
      return;
    }
    setSent(true);
  };

  const reset = () => {
    setName("");
    setEmail("");
    setMessage("");
    setError(null);
    setSent(false);
  };

  return (
    <div style={{ padding: 18, background: "#fff", borderRadius: 16 }}>
      {sent ? (
        <div>
          <span
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: "#E6F7F0",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MailCheck size={22} color="#0E9F6E" />
          </span>
          <div style={{ marginTop: 14, fontSize: 16, lineHeight: 1.3, fontWeight: 700, letterSpacing: -0.3, color: INK }}>
            E-mel anda telah dihantar
          </div>
          <div style={{ marginTop: 6, fontSize: 12, lineHeight: 1.5, color: MUTED }}>
            Urus setia negeri akan membalas dalam masa 24 jam pada hari bekerja.
          </div>
          <div style={{ marginTop: 14 }}>
            <button type="button" className="link" style={{ color: BRAND, fontSize: 12 }} onClick={reset}>
              Hantar mesej baharu
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 16, lineHeight: 1.3, fontWeight: 700, letterSpacing: -0.3, color: INK }}>Hubungi kami</div>
          <div style={{ marginTop: 4, fontSize: 11.5, lineHeight: 1.5, color: MUTED }}>
            Urus setia membalas dalam masa 24 jam pada hari bekerja.
          </div>
          <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 13 }}>
            <div className="field">
              <label>Nama</label>
              <input className="input" value={name} placeholder="Nama penuh anda" onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label>E-mel</label>
              <div className="input-icon">
                <AtSign size={15} />
                <input className="input" value={email} placeholder="nama@e-mel.com" onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label>Mesej</label>
              <textarea
                className="textarea"
                rows={4}
                value={message}
                placeholder="Tulis mesej anda di sini..."
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>
          </div>
          {error ? (
            <div
              style={{
                marginTop: 13,
                padding: "9px 11px",
                background: "#FEEBEB",
                border: "1px solid rgba(239,68,68,0.35)",
                borderRadius: 10,
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                color: "#EF4444",
                fontSize: 11.5,
                lineHeight: 1.4,
              }}
            >
              <span style={{ fontSize: 11.5, lineHeight: 1.4, flex: 1 }}>{error}</span>
            </div>
          ) : null}
          <button
            type="button"
            className="lp-btn-primary"
            onClick={submit}
            disabled={busy}
            style={{ width: "100%", marginTop: 16 }}
          >
            {busy ? <Loader2 size={16} className="spin" /> : <Send size={17} />}
            Hantar e-mel
          </button>
          <div
            style={{
              marginTop: 14,
              padding: "9px 11px",
              background: BRAND_TINT,
              borderRadius: 10,
              display: "flex",
              alignItems: "flex-start",
              gap: 8,
            }}
          >
            <ShieldCheck size={15} color={BRAND_DEEP} style={{ flex: "none", marginTop: 1 }} />
            <span style={{ fontSize: 11, lineHeight: 1.45, color: INK_SOFT }}>
              Ahli MYAMANAH?{" "}
              {onLogin ? (
                <button type="button" className="link" style={{ color: BRAND, fontSize: 11 }} onClick={onLogin}>
                  Log masuk
                </button>
              ) : (
                "Log masuk"
              )}{" "}
              untuk mencipta aduan rasmi.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function ContactRow({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 10 }}>
      <span
        style={{
          width: 26,
          height: 26,
          borderRadius: 8,
          background: "rgba(255,255,255,0.08)",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          color: BRAND,
          flex: "none",
        }}
      >
        {icon}
      </span>
      <span style={{ flex: 1, minWidth: 0, fontSize: 11.5, lineHeight: 1.4, fontWeight: 600, color: "rgba(255,255,255,0.85)" }}>
        {text}
      </span>
    </div>
  );
}

function LandingContent({
  panelW,
  scrollRef,
  setSelected,
  onLogin,
}: {
  panelW: number;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  setSelected: (i: number) => void;
  onLogin?: () => void;
}) {
  const [project, setProject] = useState<any>(null);
  const [acts, setActs] = useState<any[]>([]);
  const [actsLoading, setActsLoading] = useState(true);

  useEffect(() => {
    api("/project", { scope: null, token: "" }).then((r) => {
      if (r.ok && r.data?.project) setProject(r.data.project);
    });
    api("/activities/public", { scope: null, token: "" })
      .then((r) => {
        if (r.ok) setActs((r.data?.activities || []).slice(0, 2));
      })
      .finally(() => setActsLoading(false));
  }, []);

  const org = { ...DEMO_ORG, ...(project || {}) };
  const ownerName = String(org.owner_name || DEMO_ORG.owner_name);
  const ownerTel = String(org.owner_tel || "");
  const ownerEmail = String(org.owner_email || "");
  const ownerWeb = String(org.owner_web || "");
  const ownerAddr = String(org.owner_address || "");

  const cw = panelW - 56;

  const goTo = (index: number) => {
    setSelected(index);
    const el = document.getElementById(`lp-sec-${index}`);
    const sc = scrollRef.current;
    if (!el || !sc) return;
    const top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
    sc.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  };

  const wideHero = cw >= 780;

  const heroBadge = (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        padding: "7px 11px",
        background: "rgba(255,255,255,0.75)",
        border: "1px solid rgba(247,146,31,0.25)",
        borderRadius: 99,
      }}
    >
      <LpLogoMark size={15} />
      <span style={{ fontSize: 9, lineHeight: 1.35, fontWeight: 800, letterSpacing: 1.3, color: BRAND_DEEP }}>
        PARTI AMANAH NEGARA
      </span>
    </span>
  );

  const heroCopy = (
    <>
      {heroBadge}
      <h1
        style={{
          margin: "22px 0 0",
          fontSize: wideHero ? 46 : 36,
          lineHeight: 1.1,
          fontWeight: 800,
          letterSpacing: -1.6,
          color: INK,
        }}
      >
        Politik Rahmah,
        <br />
        Negara Madani
      </h1>
      <p style={{ margin: "14px 0 0", maxWidth: 430, fontSize: 13.5, lineHeight: 1.65, color: INK_SOFT }}>
        Platform pengurusan ahli yang menghubungkan pimpinan, pertubuhan dan ahli MYAMANAH — telus, teratur dan
        berintegriti.
      </p>
      <div style={{ marginTop: 26, display: "flex", flexWrap: "wrap", gap: 10 }}>
        <a className="lp-btn-primary" href="https://amanahnegara.my/daftar" target="_blank" rel="noreferrer">
          <ArrowRight size={17} />
          Daftar sebagai ahli
        </a>
        <button type="button" className="lp-btn-ghost" onClick={() => goTo(1)}>
          Kenali kami
        </button>
      </div>
    </>
  );

  const aboutCols = cw >= 640 ? 3 : 2;
  const principleCols = cw >= 640 ? 2 : 1;
  const goalAgendaWide = cw >= 720;
  const membershipWide = cw - 52 >= 660;
  const contactWide = cw - 52 >= 760;
  const actsWide = cw >= 640;

  return (
    <>
      <section id="lp-sec-0" style={{ paddingTop: 30 }}>
        {wideHero ? (
          <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
            <div style={{ flex: 1, minWidth: 0 }}>{heroCopy}</div>
            <HeroMedia width={320} height={430} />
          </div>
        ) : (
          <>
            {heroCopy}
            <div style={{ marginTop: 26 }}>
              <HeroMedia height={250} />
            </div>
          </>
        )}
      </section>

      <div style={{ height: 48 }} />

      <section id="lp-sec-1">
        <SectionHeading
          eyebrow="Tentang kami"
          title="Amanah untuk semua."
          copy="Parti Amanah Negara memperjuangkan politik rahmah — tegas pada prinsip, sederhana dalam pendekatan dan adil dalam pertimbangan."
        />
        <div style={{ marginTop: 22 }}>
          <AboutBanner cw={cw} />
        </div>
        <div style={{ marginTop: 14 }}>
          <PresidentWelcome cw={cw} />
        </div>
        <div style={{ marginTop: 26 }}>
          <SubHeading
            eyebrow="Nilai teras"
            title="R–A–H–M–A–H"
            copy="Enam nilai yang membentuk cara kami berkhidmat kepada parti, negara dan rakyat."
          />
        </div>
        <div
          style={{
            marginTop: 14,
            display: "grid",
            gridTemplateColumns: `repeat(${aboutCols}, minmax(0, 1fr))`,
            gap: 12,
          }}
        >
          {RAHMAH_VALUES.map(([letter, name, copy], i) => (
            <div
              key={i}
              style={{
                padding: 14,
                background: "#fff",
                borderRadius: 16,
                border: `1px solid ${LINE}`,
                boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 8px 18px rgba(16,24,40,0.03)",
                minWidth: 0,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <span
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: "50%",
                    background: BRAND_SOFT,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 14,
                    fontWeight: 700,
                    color: BRAND_DEEP,
                    flex: "none",
                  }}
                >
                  {letter}
                </span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: 1.35, fontWeight: 700, letterSpacing: -0.2, color: INK }}>
                  {name}
                </span>
              </div>
              <div style={{ marginTop: 9, fontSize: 10.5, lineHeight: 1.55, color: MUTED }}>{copy}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 26 }}>
          <SubHeading
            eyebrow="Prinsip perjuangan"
            title="Empat pendirian asas."
            copy="Pendekatan kami berpaksi pada rahmah, maruah dan keadilan untuk seluruh rakyat."
          />
        </div>
        <div
          style={{
            marginTop: 14,
            display: "grid",
            gridTemplateColumns: `repeat(${principleCols}, minmax(0, 1fr))`,
            gap: 14,
          }}
        >
          {PRINCIPLES.map((p) => (
            <div
              key={p.title}
              style={{
                padding: 18,
                background: "#fff",
                borderRadius: 18,
                border: `1px solid ${LINE}`,
                boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 8px 18px rgba(16,24,40,0.03)",
                minWidth: 0,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                <span
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 11,
                    background: BRAND_SOFT,
                    color: BRAND_DEEP,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flex: "none",
                  }}
                >
                  {p.icon}
                </span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.35, fontWeight: 700, letterSpacing: -0.2, color: INK }}>
                  {p.title}
                </span>
              </div>
              <div style={{ marginTop: 12 }}>
                {p.points.map((pt) => (
                  <CheckLine key={pt}>{pt}</CheckLine>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 26 }}>
          <div
            style={
              goalAgendaWide
                ? { display: "flex", alignItems: "flex-start", gap: 14 }
                : { display: "flex", flexDirection: "column", gap: 14 }
            }
          >
            <div
              style={{
                flex: goalAgendaWide ? 1 : undefined,
                minWidth: 0,
                padding: 18,
                background: "#fff",
                borderRadius: 18,
                border: `1px solid ${LINE}`,
                boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 8px 18px rgba(16,24,40,0.03)",
              }}
            >
              <Eyebrow>Matlamat penubuhan</Eyebrow>
              <div style={{ marginTop: 8, fontSize: 15, lineHeight: 1.35, fontWeight: 700, letterSpacing: -0.2, color: INK }}>
                Enam matlamat perjuangan.
              </div>
              <div style={{ marginTop: 14 }}>
                {GOALS.map((g, i) => (
                  <div key={g} style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
                    <span
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: "50%",
                        background: BRAND_SOFT,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 8.5,
                        lineHeight: 1.35,
                        fontWeight: 800,
                        letterSpacing: 1.3,
                        color: BRAND_DEEP,
                        flex: "none",
                      }}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 10.8, lineHeight: 1.5, color: MUTED }}>{g}</span>
                  </div>
                ))}
              </div>
            </div>
            <div
              style={{
                flex: goalAgendaWide ? 1 : undefined,
                minWidth: 0,
                padding: 18,
                background: BRAND_TINT,
                borderRadius: 18,
                border: "1px solid rgba(247,146,31,0.2)",
              }}
            >
              <Eyebrow>Agenda negara</Eyebrow>
              <div style={{ marginTop: 8, fontSize: 15, lineHeight: 1.35, fontWeight: 700, letterSpacing: -0.2, color: INK }}>
                Sembilan agenda utama.
              </div>
              <div style={{ marginTop: 14 }}>
                {AGENDA.map((item, i) => (
                  <div key={item} style={{ display: "flex", alignItems: "flex-start", gap: 9, marginBottom: 9 }}>
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: "50%",
                        background: "#fff",
                        border: "1px solid rgba(247,146,31,0.25)",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 8.5,
                        lineHeight: 1.35,
                        fontWeight: 800,
                        letterSpacing: 1.3,
                        color: BRAND_DEEP,
                        flex: "none",
                      }}
                    >
                      {i + 1}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 10.8, lineHeight: 1.5, color: MUTED }}>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            marginTop: 14,
            padding: 18,
            background: BRAND_TINT,
            borderRadius: 18,
            border: "1px solid rgba(247,146,31,0.2)",
          }}
        >
          <Eyebrow>Pendirian antarabangsa</Eyebrow>
          <div style={{ marginTop: 8, fontSize: 15, lineHeight: 1.35, fontWeight: 700, letterSpacing: -0.2, color: INK }}>
            Malaysia di persada dunia.
          </div>
          <div style={{ marginTop: 6, fontSize: 12, lineHeight: 1.55, color: MUTED }}>
            Suara yang berprinsip, berlandaskan kemanusiaan dan keadilan sejagat.
          </div>
          <div style={{ marginTop: 14, display: "flex", flexWrap: "wrap", gap: 8 }}>
            {STANCES.map(([icon, label]) => (
              <span
                key={label}
                style={{
                  padding: "8px 12px",
                  background: "#fff",
                  border: `1px solid ${LINE}`,
                  borderRadius: 99,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 7,
                  color: BRAND_DEEP,
                }}
              >
                {icon}
                <span style={{ fontSize: 10.5, lineHeight: 1.4, fontWeight: 600, color: INK_SOFT }}>{label}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      <div style={{ height: 44 }} />

      <section id="lp-sec-2">
        <div
          style={{
            padding: 26,
            background: "#fff",
            borderRadius: 22,
            border: `1px solid ${LINE}`,
            boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 8px 18px rgba(16,24,40,0.03)",
          }}
        >
          <div
            style={
              membershipWide
                ? { display: "flex", alignItems: "center", gap: 28 }
                : { display: "flex", flexDirection: "column" }
            }
          >
            <div style={{ flex: membershipWide ? 1 : undefined, minWidth: 0 }}>
              <Eyebrow>Keahlian</Eyebrow>
              <div style={{ marginTop: 10, fontSize: 21, lineHeight: 1.3, fontWeight: 700, letterSpacing: -0.3, color: INK }}>
                Keahlian yang bermakna.
              </div>
              <div style={{ marginTop: 8, fontSize: 12.5, lineHeight: 1.5, color: MUTED }}>
                Kad keahlian digital, akses program pertubuhan dan kelayakan bantuan kebajikan.
              </div>
              <div style={{ marginTop: 16 }}>
                <CheckLine>Kad keahlian digital &amp; portal ahli</CheckLine>
                <CheckLine>Akses penuh program pertubuhan</CheckLine>
                <CheckLine>Kelayakan bantuan kebajikan ahli</CheckLine>
              </div>
            </div>
            <div
              style={{
                width: membershipWide ? 220 : "100%",
                flex: "none",
                marginTop: membershipWide ? 0 : 18,
                padding: 18,
                background: BRAND_SOFT,
                borderRadius: 16,
                border: "1px solid rgba(247,146,31,0.2)",
                boxSizing: "border-box",
              }}
            >
              <Eyebrow>Yuran tahunan</Eyebrow>
              <div style={{ marginTop: 8, display: "flex", alignItems: "flex-end" }}>
                <span style={{ fontSize: 30, lineHeight: 1.1, fontWeight: 800, letterSpacing: -0.8, color: BRAND_DEEP }}>
                  RM 5
                </span>
                <span style={{ marginLeft: 4, paddingBottom: 5, fontSize: 10.5, lineHeight: 1.5, color: BRAND_DEEP }}>
                  / tahun
                </span>
              </div>
              <div style={{ marginTop: 4, fontSize: 10.5, lineHeight: 1.5, color: MUTED }}>Pendaftaran sekali: RM 5</div>
              <a
                className="lp-btn-primary lp-btn-sm"
                href="https://amanahnegara.my/daftar"
                target="_blank"
                rel="noreferrer"
                style={{ width: "100%", marginTop: 14, boxSizing: "border-box" }}
              >
                Daftar sekarang
              </a>
            </div>
          </div>
        </div>
      </section>

      <div style={{ height: 44 }} />

      <section id="lp-sec-3">
        <SectionHeading
          eyebrow="Aktiviti"
          title="Program terdekat."
          copy="Sertai aktiviti komuniti yang dianjurkan bersama pertubuhan MYAMANAH."
          trailing={
            <button type="button" className="link" style={{ color: BRAND, fontSize: 12 }} onClick={() => goTo(3)}>
              Semua aktiviti
            </button>
          }
        />
        <div style={{ marginTop: 18 }}>
          {actsLoading ? (
            <div
              style={{
                padding: 18,
                background: "rgba(255,255,255,0.75)",
                borderRadius: 18,
                border: `1px solid ${LINE}`,
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              <Loader2 size={18} className="spin" color={BRAND} />
              <span style={{ fontSize: 12, lineHeight: 1.5, color: MUTED }}>Memuatkan program terdekat...</span>
            </div>
          ) : acts.length === 0 ? (
            <div
              style={{
                padding: 18,
                background: "rgba(255,255,255,0.75)",
                borderRadius: 18,
                border: `1px solid ${LINE}`,
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              <CalendarX2 size={18} color={FAINT} />
              <span style={{ fontSize: 12, lineHeight: 1.5, color: MUTED }}>Tiada program terdekat buat masa ini.</span>
            </div>
          ) : (
            <div
              style={
                actsWide && acts.length > 1
                  ? { display: "flex", alignItems: "flex-start", gap: 14 }
                  : { display: "flex", flexDirection: "column", gap: 14 }
              }
            >
              {acts.map((a) => (
                <div key={a.id} style={{ flex: actsWide && acts.length > 1 ? 1 : undefined, minWidth: 0 }}>
                  <ActivityCard activity={a} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div style={{ height: 44 }} />

      <section id="lp-sec-4">
        <div
          style={{
            padding: 26,
            background: INK,
            borderRadius: 22,
            boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 8px 18px rgba(16,24,40,0.03)",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <img
            src="/images/logo_amanah_src.png"
            alt=""
            aria-hidden="true"
            style={{
              position: "absolute",
              right: -60,
              bottom: -80,
              width: 260,
              height: 260,
              objectFit: "contain",
              filter: "brightness(0) invert(1)",
              opacity: 0.06,
              pointerEvents: "none",
            }}
          />
          <div
            style={
              contactWide
                ? { display: "flex", alignItems: "flex-start", gap: 28, position: "relative" }
                : { display: "flex", flexDirection: "column", position: "relative" }
            }
          >
            <div style={{ flex: contactWide ? 1 : undefined, minWidth: 0 }}>
              <Eyebrow color={BRAND}>Hubungi kami</Eyebrow>
              <div style={{ marginTop: 10, fontSize: 22, lineHeight: 1.25, fontWeight: 800, letterSpacing: -0.6, color: "#fff" }}>
                Perlu bantuan?
              </div>
              <div style={{ marginTop: 8, fontSize: 12, lineHeight: 1.5, color: "rgba(255,255,255,0.7)" }}>
                Hantar pertanyaan atau maklum balas anda. Urus setia negeri akan membalas dalam masa 24 jam pada hari
                bekerja.
              </div>
              <div style={{ marginTop: 18 }}>
                <ContactRow icon={<AtSign size={14} />} text={ownerEmail || "—"} />
                <ContactRow icon={<Phone size={14} />} text={ownerTel || "—"} />
                <ContactRow icon={<MapPin size={14} />} text={ownerAddr || "—"} />
                {ownerWeb ? <ContactRow icon={<Globe2 size={14} />} text={ownerWeb} /> : null}
              </div>
              <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 10 }}>
                <a className="lp-btn-ghost lp-btn-sm" href="https://amanahnegara.my/daftar" target="_blank" rel="noreferrer">
                  Daftar sebagai ahli
                </a>
              </div>
              {ownerAddr ? (
                <>
                  <div style={{ marginTop: 16, borderRadius: 14, overflow: "hidden", border: `1px solid ${LINE}` }}>
                    <iframe
                      title="Peta lokasi"
                      src={`https://maps.google.com/maps?q=${encodeURIComponent(ownerAddr)}&z=16&output=embed`}
                      width="100%"
                      height="160"
                      loading="lazy"
                      style={{ border: 0, display: "block" }}
                    />
                  </div>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ownerAddr)}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      marginTop: 8,
                      color: BRAND,
                      fontSize: 11,
                      lineHeight: 1.4,
                      fontWeight: 600,
                    }}
                  >
                    <ExternalLink size={13} />
                    Buka di Google Maps
                  </a>
                </>
              ) : null}
            </div>
            <div style={{ width: contactWide ? 380 : "100%", flex: "none", marginTop: contactWide ? 0 : 22, boxSizing: "border-box" }}>
              <SupportForm onLogin={onLogin} />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function LandingPanel({
  onLogin,
  showLoginItem = false,
  standalone = false,
}: {
  onLogin?: () => void;
  showLoginItem?: boolean;
  standalone?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [panelW, setPanelW] = useState(0);
  const [selected, setSelected] = useState(0);
  const [copied, setCopied] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState(DEMO_ORG.owner_email);

  useEffect(() => {
    api("/project", { scope: null, token: "" }).then((r) => {
      const em = r.ok ? String(r.data?.project?.owner_email || "").trim() : "";
      if (em) setOwnerEmail(em);
    });
  }, []);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const update = () => setPanelW(el.getBoundingClientRect().width);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  const toTop = () => {
    setSelected(0);
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const showNav = panelW >= 680;
  const padX = showNav ? 28 : 16;
  const innerW = Math.max(0, panelW - padX * 2);
  const compact = innerW < 560;
  const showEmail = innerW >= 1080;

  const copyEmail = () => {
    try {
      navigator.clipboard?.writeText(ownerEmail);
    } catch {}
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div ref={rootRef} className={"lp-root" + (standalone ? " lp-standalone" : "")}>
      <Backdrop />
      {panelW > 0 ? (
        <>
          <div
            style={{
              position: "relative",
              zIndex: 3,
              flex: "none",
              display: "flex",
              alignItems: "center",
              padding: showNav ? "22px 28px 8px" : "12px 16px 4px",
            }}
          >
            <LpWordmark size={compact ? 15 : 18} />
            {showNav ? (
              <>
                <span style={{ width: 26, flex: "none" }} />
                <TopNav
                  selected={selected}
                  onSelected={(i) => {
                    setSelected(i);
                    const el = document.getElementById(`lp-sec-${i}`);
                    const sc = scrollRef.current;
                    if (el && sc) {
                      const top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
                      sc.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
                    }
                  }}
                  onLogin={showLoginItem ? onLogin : undefined}
                />
              </>
            ) : (
              <>
                <span style={{ width: 6, flex: "none" }} />
                <MenuSelect
                  selected={selected}
                  onSelected={(i) => {
                    setSelected(i);
                    const el = document.getElementById(`lp-sec-${i}`);
                    const sc = scrollRef.current;
                    if (el && sc) {
                      const top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
                      sc.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
                    }
                  }}
                />
                {showLoginItem && onLogin ? (
                  <>
                    <span style={{ width: 6, flex: "none" }} />
                    <LoginCta onTap={onLogin} compact />
                  </>
                ) : null}
              </>
            )}
            {showNav && !compact && showEmail ? (
              <button
                type="button"
                onClick={copyEmail}
                style={{
                  marginLeft: 10,
                  padding: "8px 12px",
                  background: "rgba(255,255,255,0.7)",
                  border: `1px solid ${LINE}`,
                  borderRadius: 99,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 7,
                  flex: "none",
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#0E9F6E", flex: "none" }} />
                <span style={{ fontSize: 10.5, lineHeight: 1.4, fontWeight: 600, color: INK_SOFT }}>
                  {copied ? "E-mel disalin" : ownerEmail}
                </span>
              </button>
            ) : null}
          </div>
          <div ref={scrollRef} className="lp-scroll">
            <div className="lp-content">
              <LandingContent
                panelW={panelW}
                scrollRef={scrollRef}
                setSelected={setSelected}
                onLogin={onLogin}
              />
            </div>
          </div>
          <button type="button" className="lp-top-btn" onClick={toTop} aria-label="Kembali ke atas" title="Kembali ke atas">
            <ArrowUp size={26} strokeWidth={2.4} />
          </button>
        </>
      ) : null}
    </div>
  );
}

export function MobileLanding({ onLogin }: { onLogin: () => void }) {
  return <LandingPanel standalone showLoginItem onLogin={onLogin} />;
}
