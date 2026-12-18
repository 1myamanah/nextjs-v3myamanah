import { NextResponse } from "next/server";

export class ApiError extends Error {
  status: number;
  payload: Record<string, any>;
  headers?: Record<string, string>;
  constructor(status: number, payload: Record<string, any>, headers?: Record<string, string>) {
    super(typeof payload?.error === "string" ? payload.error : "API error");
    this.status = status;
    this.payload = payload;
    this.headers = headers;
  }
}

export function fail(message: string, status = 400, extra: Record<string, any> = {}, headers?: Record<string, string>): never {
  throw new ApiError(status, { error: message, ...extra }, headers);
}

export function failPayload(status: number, payload: Record<string, any>, headers?: Record<string, string>): never {
  throw new ApiError(status, payload, headers);
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(self), microphone=(), geolocation=(self)",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Token",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Cache-Control": "no-store",
};

export function json(data: any, status = 200, extraHeaders: Record<string, string> = {}) {
  return NextResponse.json(data, { status, headers: { ...SECURITY_HEADERS, ...extraHeaders } });
}

export function apiErrorResponse(err: unknown) {
  if (err instanceof ApiError) {
    return json(err.payload, err.status, err.headers || {});
  }
  console.error("[api] unexpected", err);
  return json({ error: "Ralat pelayan. Sila cuba lagi." }, 500);
}

export function ok(data: any, status = 200, headers: Record<string, string> = {}) {
  return json(data, status, headers);
}
