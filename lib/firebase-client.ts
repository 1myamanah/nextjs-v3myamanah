"use client";

import { api } from "./client";

type FirebasePublicConfig = {
  enabled?: boolean;
  projectId?: string;
  apiKey?: string;
  authDomain?: string;
  appId?: string;
  messagingSenderId?: string;
  measurementId?: string;
};

export type FirebaseUserToken = {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
};

const EMAIL_KEY = "myamanah_email_signin";

export class FirebaseClientError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

let configPromise: Promise<FirebasePublicConfig> | null = null;
let authPromise: Promise<{ auth: any; mods: typeof import("firebase/auth") }> | null = null;

function loadConfig(): Promise<FirebasePublicConfig> {
  if (!configPromise) {
    configPromise = api<FirebasePublicConfig>("/firebase/config", { scope: null, token: "" })
      .then((r) => (r.ok && r.data ? r.data : {}))
      .catch(() => ({}));
  }
  return configPromise;
}

async function ensureAuth(): Promise<{ auth: any; mods: typeof import("firebase/auth") }> {
  if (!authPromise) {
    authPromise = (async () => {
      const cfg = await loadConfig();
      if (!cfg.enabled || !cfg.apiKey || !cfg.projectId) {
        throw new FirebaseClientError("unconfigured", "Firebase belum dikonfigurasi.");
      }
      const appMod = await import("firebase/app");
      const authMod = await import("firebase/auth");
      const app = appMod.getApps().length
        ? appMod.getApp()
        : appMod.initializeApp({
            apiKey: cfg.apiKey,
            authDomain: cfg.authDomain || `${cfg.projectId}.firebaseapp.com`,
            projectId: cfg.projectId,
            appId: cfg.appId || undefined,
            messagingSenderId: cfg.messagingSenderId || undefined,
            measurementId: cfg.measurementId || undefined,
          });
      const auth = authMod.getAuth(app);
      auth.languageCode = "ms";
      return { auth, mods: authMod };
    })().catch((e) => {
      authPromise = null;
      if (e instanceof FirebaseClientError) throw e;
      throw new FirebaseClientError("sdk-unavailable", "SDK Firebase tidak dapat dimuatkan.");
    });
  }
  return authPromise;
}

async function tokenInfo(user: any): Promise<FirebaseUserToken> {
  const idToken = await user.getIdToken(true);
  return {
    uid: String(user.uid || ""),
    email: String(user.email || ""),
    emailVerified: !!user.emailVerified,
    idToken: String(idToken || ""),
  };
}

export async function isSignInWithEmailLinkUrl(href: string): Promise<boolean> {
  const { auth, mods } = await ensureAuth();
  return mods.isSignInWithEmailLink(auth, href);
}

export async function sendEmailSignInLink(email: string): Promise<void> {
  const { auth, mods } = await ensureAuth();
  const normalized = email.trim().toLowerCase();
  const url = `${window.location.origin}${window.location.pathname || "/"}`;
  await mods.sendSignInLinkToEmail(auth, normalized, {
    url,
    handleCodeInApp: true,
  });
  window.localStorage.setItem(EMAIL_KEY, normalized);
}

export async function completeEmailSignInLink(href: string): Promise<FirebaseUserToken> {
  const { auth, mods } = await ensureAuth();
  const email = (window.localStorage.getItem(EMAIL_KEY) || "").trim();
  if (!email) {
    throw new FirebaseClientError(
      "email-missing",
      "E-mel tidak ditemui untuk melengkapkan pautan OTP. Sila buka pautan pada pelayar yang sama atau hantar pautan baharu."
    );
  }
  const cred = await mods.signInWithEmailLink(auth, email, href);
  window.localStorage.removeItem(EMAIL_KEY);
  return tokenInfo(cred.user);
}

export async function signInWithGooglePopup(): Promise<FirebaseUserToken> {
  const { auth, mods } = await ensureAuth();
  const provider = new mods.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await mods.signInWithPopup(auth, provider);
  return tokenInfo(cred.user);
}

export function firebaseErrorText(error: unknown): string {
  const e = error as any;
  const code = String(e?.code || "").replace(/^auth\//, "");
  if (!code) return String(e?.message || "Pengesahan Firebase gagal. Sila cuba lagi.");
  switch (code) {
    case "email-missing":
      return String(e?.message || "E-mel tidak ditemui untuk melengkapkan pautan OTP.");
    case "unconfigured":
      return "Firebase belum dikonfigurasi. Sila log masuk dengan e-mel dan kata laluan.";
    case "sdk-unavailable":
    case "network-request-failed":
    case "unavailable":
      return "Perkhidmatan Firebase tidak dapat dicapai. Semak sambungan internet anda.";
    case "popup-closed-by-user":
    case "cancelled-popup-request":
      return "Tiada akaun Google dipilih.";
    case "popup-blocked":
      return "Tetingkap Google disekat pelayar. Sila benarkan pop-up dan cuba lagi.";
    case "operation-not-allowed":
    case "unauthorized-domain":
      return "Kaedah ini belum diaktifkan dalam Firebase Authentication.";
    case "missing-email":
    case "missing-email-for-sign-in":
      return "Masukkan alamat e-mel yang sah.";
    case "invalid-email":
      return "Masukkan alamat e-mel yang sah.";
    case "invalid-action-code":
    case "expired-action-code":
      return "Pautan OTP tidak sah atau telah tamat tempoh. Sila hantar pautan baharu.";
    case "too-many-requests":
      return "Terlalu banyak cubaan. Sila cuba sebentar lagi.";
    case "user-disabled":
      return "Akaun ini telah dinyahaktifkan.";
    default:
      return `Pengesahan Firebase gagal (${code}). Sila cuba lagi.`;
  }
}
