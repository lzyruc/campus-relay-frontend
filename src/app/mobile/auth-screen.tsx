"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/lib/auth";
import { login as doLogin, register as doRegister } from "@/lib/auth-service";
import { TERMS, TERMS_SUMMARY, PRIVACY } from "@/lib/policy-content";
import { SUPPORT_EMAIL, SUPPORT_NAME } from "@/lib/constants";
import { copyText } from "@/lib/clipboard";
import { MPolicySheet } from "./policy-sheet";
import { IBack, ICheck } from "./icons";

/* ============================================================
   手机端登录 / 注册
   ============================================================ */

type Status =
  | { kind: "idle" }
  | { kind: "working"; text: string }
  | { kind: "error"; text: string }
  | { kind: "ok"; text: string };

export default function MobileAuth({ mode = "login" }: { mode?: "login" | "register" }) {
  const router = useRouter();
  const { user, login: startSession } = useSession();

  const [tab, setTab] = useState<"login" | "register">(mode);
  const [name, setName] = useState("");
  const [studentNo, setStudentNo] = useState("");
  const [contact, setContact] = useState("");
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [agreed, setAgreed] = useState(false);
  const [sheet, setSheet] = useState<null | "terms" | "privacy">(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotCopied, setForgotCopied] = useState(false);

  const isLogin = tab === "login";

  if (user) {
    return (
      <div className="m-shell">
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-[#eaf7f1] text-[#269b68]">
            <ICheck size={34} />
          </span>
          <div className="mt-5 text-[17px] font-semibold">你已经登录了</div>
          <div className="mt-2 text-[13px] text-[#999]">
            学号 {user.studentId ?? user.id} · {user.name}
          </div>
          <button
            type="button"
            onClick={() => router.push("/mobile/mine")}
            className="m-btn m-btn-red m-btn-block mt-8"
          >
            继续浏览
          </button>
        </div>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status.kind === "working") return;
    if (!isLogin && !agreed) {
      setStatus({ kind: "error", text: "请先阅读并勾选同意《使用条款》" });
      return;
    }
    setStatus({ kind: "working", text: isLogin ? "正在核验…" : "正在创建账户…" });

    if (isLogin) {
      const res = await doLogin(studentNo, pwd);
      if (!res.ok) {
        setStatus({ kind: "error", text: res.error });
        return;
      }
      startSession(res.user);
      setStatus({ kind: "ok", text: `欢迎回来，${res.user.name}` });
      setTimeout(() => router.push("/mobile/mine"), 700);
    } else {
      const res = await doRegister({
        name,
        studentNo,
        contact,
        password: pwd,
        confirmPassword: pwd2,
      });
      if (!res.ok) {
        setStatus({ kind: "error", text: res.error });
        return;
      }
      startSession(res.user);
      setStatus({
        kind: "ok",
        text: `注册成功，欢迎 ${res.user.name} · 学号 ${res.user.studentId ?? res.user.id}`,
      });
      setTimeout(() => router.push("/mobile/mine"), 700);
    }
  };

  return (
    <div className="m-shell">
      {/* 顶部栏 */}
      <header className="m-topbar">
        <div className="m-topbar-in">
          <button
            type="button"
            onClick={() => router.push("/mobile/mine")}
            className="m-icon-btn"
            aria-label="返回"
          >
            <IBack />
          </button>
          <div className="m-topbar-title">{isLogin ? "登录" : "注册"}</div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[520px] px-4 pt-6">
        {/* 品牌 */}
        <div className="text-center">
          <div className="text-[20px] font-semibold tracking-tight">校园接力</div>
          <div className="mt-1 text-[12.5px] text-[#999]">Campus Relay · 人大中关村校区</div>
          {isLogin && (
            <div className="mt-1 text-[11px] text-[#aaa]">
              登录后一年内保持登录，主动退出时清除
            </div>
          )}
        </div>

        {/* 登录 / 注册 切换 */}
        <div className="mt-7 flex border-b border-[#eee]">
          {(["login", "register"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setTab(k);
                setStatus({ kind: "idle" });
              }}
              className={`relative min-h-[40px] flex-1 pb-2.5 pt-1.5 text-[15px] transition-colors ${
                tab === k ? "font-semibold text-[#ae112a]" : "text-[#999]"
              }`}
            >
              {k === "login" ? "登录" : "注册"}
              {tab === k && (
                <span className="absolute inset-x-6 bottom-0 h-[2.5px] rounded-full bg-[#ae112a]" />
              )}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-1">
          {isLogin ? (
            <>
              <InputBox
                label="学号"
                value={studentNo}
                onChange={(v) => {
                  setStudentNo(v.slice(0, 64));
                  setStatus({ kind: "idle" });
                }}
                placeholder="10 位学号"
                autoComplete="username"
                inputMode="text"
                maxLength={64}
              />
              <InputBox
                label="密码"
                value={pwd}
                onChange={(v) => {
                  setPwd(v);
                  setStatus({ kind: "idle" });
                }}
                placeholder="请输入密码"
                type={showPwd ? "text" : "password"}
                autoComplete="current-password"
                suffix={
                  <button
                    type="button"
                    onClick={() => setShowPwd((s) => !s)}
                    className="flex h-10 w-10 flex-shrink-0 items-center justify-center text-[12px] text-[#aaa]"
                  >
                    {showPwd ? "隐藏" : "显示"}
                  </button>
                }
              />
              <div className="px-1 pt-1 text-[11px] leading-relaxed text-[#aaa]">
                学号仅用于登录与身份核验，不会向其他用户公开展示，也不会提供给第三方。
              </div>
              <div className="flex justify-end px-1">
                <button
                  type="button"
                  onClick={() => {
                    setForgotCopied(false);
                    setForgotOpen(true);
                  }}
                  className="min-h-[36px] text-[12px] text-[#ae112a]"
                >
                  忘记密码？
                </button>
              </div>
            </>
          ) : (
            <>
              <InputBox
                label="用户名"
                value={name}
                onChange={(v) => {
                  setName(v);
                  setStatus({ kind: "idle" });
                }}
                placeholder="给自己起个名字"
                autoComplete="nickname"
                hint="允许重名"
              />
              <InputBox
                label="学号"
                value={studentNo}
                onChange={(v) => {
                  setStudentNo(v.replace(/\D/g, "").slice(0, 10));
                  setStatus({ kind: "idle" });
                }}
                placeholder="10 位数字，如 2024201578"
                autoComplete="username"
                inputMode="numeric"
                maxLength={10}
              />
              <div className="px-1 pb-2 text-[11px] leading-relaxed text-[#aaa]">
                学号是唯一登录账号。收集学号仅用于注册登录、身份核验与账户管理，不会公开展示或向第三方泄露。
              </div>
              <InputBox
                label="联系方式"
                value={contact}
                onChange={(v) => {
                  setContact(v);
                  setStatus({ kind: "idle" });
                }}
                placeholder="微信号或手机号"
                autoComplete="tel"
              />
              <div className="px-1 pb-2 text-[11px] leading-relaxed text-[#aaa]">
                联系方式默认隐藏，仅在对方同意「联系方式交换申请」后于该笔委托内展示。
              </div>
              <InputBox
                label="密码"
                value={pwd}
                onChange={(v) => {
                  setPwd(v);
                  setStatus({ kind: "idle" });
                }}
                placeholder="至少 8 位，含字母与数字"
                type={showPwd ? "text" : "password"}
                autoComplete="new-password"
                suffix={
                  <button
                    type="button"
                    onClick={() => setShowPwd((s) => !s)}
                    className="flex h-10 w-10 flex-shrink-0 items-center justify-center text-[12px] text-[#aaa]"
                  >
                    {showPwd ? "隐藏" : "显示"}
                  </button>
                }
              />
              <InputBox
                label="确认密码"
                value={pwd2}
                onChange={(v) => {
                  setPwd2(v);
                  setStatus({ kind: "idle" });
                }}
                placeholder="再输入一次密码"
                type={showPwd ? "text" : "password"}
                autoComplete="new-password"
              />
            </>
          )}

          {/* 条款同意 —— APP 常见做法：默认折叠，只勾选，点链接才看全文 */}
          {!isLogin && (
            <div className="mt-4 flex items-start gap-1">
              <button
                type="button"
                role="checkbox"
                aria-checked={agreed}
                aria-label="同意使用条款与隐私政策"
                onClick={() => {
                  setAgreed((v) => !v);
                  if (status.kind !== "idle") setStatus({ kind: "idle" });
                }}
                className={`flex h-[40px] w-[40px] flex-shrink-0 items-center justify-center rounded-[5px] transition-colors ${
                  agreed ? "text-white" : "text-transparent"
                }`}
              >
                <span
                  className={`flex h-[20px] w-[20px] items-center justify-center rounded-[5px] border ${
                    agreed
                      ? "border-[#ae112a] bg-[#ae112a]"
                      : "border-[#d5d5d5] bg-white"
                  }`}
                >
                  <ICheck size={13} />
                </span>
              </button>
              <div className="min-w-0 flex-1 text-[12px] leading-[1.75] text-[#999]">
                我已阅读并同意
                <button
                  type="button"
                  onClick={() => setSheet("terms")}
                  className="mx-0.5 inline-flex min-h-[40px] items-center align-middle text-[#ae112a]"
                >
                  《使用条款》
                </button>
                与
                <button
                  type="button"
                  onClick={() => setSheet("privacy")}
                  className="mx-0.5 inline-flex min-h-[40px] items-center align-middle text-[#ae112a]"
                >
                  《隐私政策》
                </button>
                ，并知悉本平台为校园互助服务，报酬以人民币计价，由双方线下诚信结算。
              </div>
            </div>
          )}

          {status.kind !== "idle" && (
            <div
              className={`mt-3 flex items-start gap-2 rounded-[10px] px-3 py-2.5 text-[12.5px] leading-relaxed ${
                status.kind === "error"
                  ? "bg-[#f9eaed] text-[#8f0e23]"
                  : status.kind === "ok"
                    ? "bg-[#eaf7f1] text-[#269b68]"
                    : "bg-[#f6f6f6] text-[#777]"
              }`}
            >
              <span className="mt-px flex-shrink-0 font-semibold">
                {status.kind === "error" ? "✕" : status.kind === "ok" ? "✓" : "⋯"}
              </span>
              <span>{status.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={status.kind === "working"}
            className="m-btn m-btn-red m-btn-block mt-5"
          >
            {status.kind === "working" ? "处理中…" : isLogin ? "登录" : "注册并进入"}
          </button>
        </form>

        <div className="mt-6 rounded-[10px] bg-[#f6f6f6] px-3 py-2.5 text-[11.5px] leading-relaxed text-[#999]">
          密码经 PBKDF2-SHA256（310000 次迭代）加盐存储，格式与后端数据库一致，平台不保存明文。
        </div>

        <div className="mt-6 pb-8 text-center">
          <Link
            href="/mobile"
            className="inline-flex min-h-[40px] items-center text-[12px] text-[#bbb] underline underline-offset-2"
          >
            先随便逛逛
          </Link>
        </div>
      </div>

      {/* 条款弹层 */}
      <MPolicySheet
        open={sheet === "terms"}
        onClose={() => setSheet(null)}
        doc={TERMS}
        summary={TERMS_SUMMARY}
      />
      <MPolicySheet
        open={sheet === "privacy"}
        onClose={() => setSheet(null)}
        doc={PRIVACY}
      />

      {/* 忘记密码 —— 管理员联系方式 */}
      {forgotOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4"
          onClick={() => setForgotOpen(false)}
        >
          <div
            className="w-full max-w-[340px] rounded-[14px] bg-white p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="text-[16px] font-semibold text-[#242424]">忘记密码？</div>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                aria-label="关闭"
                className="-mr-1 -mt-1 flex h-8 w-8 items-center justify-center text-[16px] text-[#999]"
              >
                ✕
              </button>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#777]">
              密码无法在页面自助找回，请联系平台管理员核对身份后重置。
            </p>

            <div className="mt-4 rounded-[10px] bg-[#f8f8f8] px-3 py-3">
              <div className="text-[11px] text-[#aaa]">平台管理员 · {SUPPORT_NAME}</div>
              <div className="mt-1 block break-all text-[13px] text-[#ae112a]">
                {SUPPORT_EMAIL}
              </div>
            </div>

            <p className="mt-3 text-[11.5px] leading-relaxed text-[#999]">
              来信请注明你的学号与注册时填写的联系方式，方便核实身份。
            </p>

            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={async () => {
                  if (await copyText(SUPPORT_EMAIL)) setForgotCopied(true);
                }}
                className="m-btn m-btn-red min-w-[170px] !text-[13px]"
              >
                {forgotCopied ? "已复制" : "复制邮箱"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InputBox({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  autoComplete,
  inputMode,
  maxLength,
  hint,
  suffix,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
  inputMode?: "text" | "numeric" | "tel" | "email";
  maxLength?: number;
  hint?: string;
  suffix?: React.ReactNode;
}) {
  return (
    <div className="m-input-box">
      <span className="w-[104px] flex-shrink-0 text-[14px] text-[#555]">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        type={type}
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        className="m-input min-h-[26px] flex-1"
      />
      {suffix}
      {hint && !suffix && <span className="text-[11px] text-[#bbb]">{hint}</span>}
    </div>
  );
}
