import { api, ApiError, errorText } from "./backend-api";
import type { AuthResult, AuthUser } from "./auth";

type LoginResponse = { access_token: string; expires_at: string; user: {
  student_id: string; username?: string; name: string; registered_at: string; account_status: string;
} };
async function signIn(username: string, password: string, role: AuthUser["role"]): Promise<AuthResult> {
  const result = await api<LoginResponse>("/auth/login", { body: { username, password, role }, authenticated: false });
  return { ok: true, user: { id: result.user.username ?? result.user.student_id, name: result.user.name,
    role, studentId: result.user.student_id, accessToken: result.access_token, expiresAt: result.expires_at,
    registeredAt: result.user.registered_at, status: result.user.account_status } };
}
export async function login(loginId: string, password: string): Promise<AuthResult> {
  const username = loginId.trim();
  if (!username || !password) return { ok: false, error: "请输入账号和密码" };
  try {
    try { return await signIn(username, password, "admin"); }
    catch (error) {
      if (!(error instanceof ApiError) || error.code !== "INVALID_CREDENTIALS") throw error;
      return await signIn(username, password, "student");
    }
  } catch (error) { return { ok: false, error: errorText(error) }; }
}
export interface RegisterInput { name: string; studentNo: string; contact: string; password: string; confirmPassword: string }
export async function register(input: RegisterInput): Promise<AuthResult> {
  const student_id = input.studentNo.trim();
  if (!/^\d{10}$/.test(student_id)) return { ok: false, error: "学号应为 10 位数字，请检查后重试" };
  if (input.password !== input.confirmPassword) return { ok: false, error: "两次输入的密码不一致" };
  try {
    await api("/auth/register", { authenticated: false, body: { student_id, name: input.name.trim(),
      password: input.password, contact: input.contact.trim() } });
    return await signIn(student_id, input.password, "student");
  } catch (error) { return { ok: false, error: errorText(error) }; }
}
export function authStats() {
  return { students: 0, admins: 0, localRegistered: 0 };
}
