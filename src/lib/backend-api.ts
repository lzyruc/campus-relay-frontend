export const SESSION_STORAGE_KEY = "campus-relay.backend-session";
const BACKEND_URL = (process.env.NEXT_PUBLIC_RELAY_BACKEND_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}
export function errorText(error: unknown) {
  return error instanceof Error ? error.message : "请求失败，请重试";
}

type Options = { body?: object | FormData; authenticated?: boolean; write?: boolean; token?: string };
const RETRY_DELAYS = [0, 1500, 3500, 7000];

async function fetchWithWakeRetry(url: string, init: RequestInit): Promise<Response> {
  let lastError: unknown;
  for (const delay of RETRY_DELAYS) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);
    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      if (![502, 503, 504].includes(response.status)) return response;
      lastError = new ApiError(response.status, "BACKEND_STARTING", "服务器正在启动，请稍候");
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError ?? new Error("无法连接后端服务");
}

export function storedToken(): string | undefined {
  if (typeof window === "undefined") return;
  try {
    const session = JSON.parse(window.localStorage.getItem(SESSION_STORAGE_KEY) ?? "null");
    if (session && Date.parse(session.expiresAt) > Date.now()) return session.token;
  } catch { /* no session */ }
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = options.token ?? (options.authenticated === false ? undefined : storedToken());
  if (token) headers.Authorization = "Bearer " + token;
  if (options.write) headers["Idempotency-Key"] = globalThis.crypto?.randomUUID?.()
    ?? Date.now().toString(36) + "." + Math.random().toString(36).slice(2);
  const isForm = options.body instanceof FormData;
  if (options.body && !isForm) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetchWithWakeRetry(BACKEND_URL + "/api/v1" + path, { headers, method: options.body || options.write ? "POST" : "GET",
      body: isForm ? options.body as FormData : options.body ? JSON.stringify(options.body) : undefined, cache: "no-store" });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "无法连接后端服务");
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || !("data" in payload)) {
    if (response.status === 401 && token && token === storedToken()) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      window.dispatchEvent(new Event("campus-relay:session"));
    }
    const issue = payload?.error;
    if (issue?.details?.length) {
      const { field, message } = issue.details[0];
      throw new ApiError(response.status, issue.code, (issue.message || "请求参数不合法") + "（" + field.replace(/^body\./, "") + "：" + message + "）");
    }
    throw new ApiError(response.status, issue?.code ?? "REQUEST_FAILED", issue?.message ?? "请求失败（" + response.status + "）");
  }
  return payload.data as T;
}

export async function fileFor(path: string) {
  const token = storedToken();
  const url = /^https?:\/\//.test(path) ? path : BACKEND_URL + path;
  const response = await fetch(url, { headers: token ? { Authorization: "Bearer " + token } : {}, cache: "no-store" });
  if (!response.ok) return "";
  return URL.createObjectURL(await response.blob());
}

export function upload(path: string, blob: Blob) {
  const form = new FormData();
  form.append("file", blob, "image");
  return api(path, { body: form, write: true });
}
