"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { useSession } from "@/lib/auth";
import { NotificationCenter } from "@/components/NotificationCenter";

/* ============================================================
   横向滚动信息带（Mobbin 风格）
   ============================================================ */

interface MarqueeProps {
  items: ReactNode[];
  reverse?: boolean;
  duration?: number;
  className?: string;
  separator?: ReactNode;
}

export function Marquee({
  items,
  reverse = false,
  duration = 34,
  className = "",
  separator = "◆",
}: MarqueeProps) {
  return (
    <div className={`group relative flex overflow-hidden ${className}`}>
      <div
        className={`flex shrink-0 items-center ${reverse ? "animate-marquee-right" : "animate-marquee-left"}`}
        style={{ ["--marquee-duration" as string]: `${duration}s` }}
      >
        {[0, 1].map((dup) => (
          <div key={dup} className="flex shrink-0 items-center" aria-hidden={dup === 1}>
            {items.map((it, i) => (
              <span key={i} className="flex shrink-0 items-center">
                <span className="px-6">{it}</span>
                <span className="text-ink/25">{separator}</span>
              </span>
            ))}
          </div>
        ))}
      </div>
      <style jsx>{`
        .group:hover > div {
          animation-play-state: paused;
        }
      `}</style>
    </div>
  );
}

/* ============================================================
   顶部导航 —— 杂志式
   ============================================================ */

const NAV = [
  { label: "委托大厅", en: "Hall", href: "/hall" },
  { label: "发布委托", en: "Post", href: "/publish" },
  { label: "我的接力", en: "My Relay", href: "/my-relay" },
  { label: "校园地图", en: "Map", href: "/hall#map" },
  { label: "消息提醒", en: "Messages", href: "/messages" },
  { label: "我的账户", en: "Account", href: "/account" },
];

/** 只有管理员才看得到的入口 */
const ADMIN_NAV = [{ label: "管理控制台", en: "Console", href: "/admin" }];

export function Nav({
  variant = "light",
  onLogin,
  onRegister,
}: {
  variant?: "light" | "dark";
  onLogin?: () => void;
  onRegister?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const dark = variant === "dark";
  const { user, logout } = useSession();

  /* 管理台入口只有管理员可见 */
  const navItems = user?.role === "admin" ? [...NAV, ...ADMIN_NAV] : NAV;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-500 ${
        dark ? "bg-ink text-paper" : "bg-paper/85 text-ink backdrop-blur-md"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-3 px-4 sm:gap-8 sm:px-8">
        <Link href="/" className="group -ml-2 flex min-h-[40px] items-center gap-2.5 px-2">
          <svg width="30" height="30" viewBox="0 0 30 30" className="shrink-0">
            <circle cx="15" cy="15" r="13" fill="none" stroke="currentColor" strokeWidth="1.1" opacity="0.45" />
            <circle cx="15" cy="15" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.1" opacity="0.7" />
            <path d="M15 2 v26 M2 15 h26" stroke="currentColor" strokeWidth="0.7" opacity="0.35" />
            <circle cx="15" cy="15" r="2.4" fill="var(--color-brick)" />
          </svg>
          <span className="flex flex-col leading-none">
            <span className="font-display text-[16px] tracking-tight sm:text-[17px]">校园接力</span>
            <span className="font-mono-ui text-[9px] uppercase tracking-[0.14em] opacity-55 sm:text-[8.5px] sm:tracking-[0.28em]">
              Campus Relay
            </span>
          </span>
        </Link>

        <nav className="ml-auto hidden items-center gap-8 lg:flex">
          {navItems.map((n) => (
            <Link key={n.href} href={n.href} className="group relative flex flex-col leading-none">
              <span className="font-sans text-[13.5px] transition-colors group-hover:text-brick">{n.label}</span>
              <span className="mt-[3px] font-mono-ui text-[8px] uppercase tracking-[0.2em] opacity-45">{n.en}</span>
              <span className="absolute -bottom-1 left-0 h-px w-0 bg-brick transition-all duration-500 group-hover:w-full" />
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3 lg:ml-0">
          {user ? (
            /* 已登录：铃铛（带未读角标）+ 账号 + 登出 */
            <div className="flex items-center gap-3">
              <NotificationCenter
                bellClassName={`h-10 w-10 rounded-xs border transition-colors ${
                  dark
                    ? "border-paper/30 text-paper/90 hover:border-paper hover:bg-paper hover:text-ink"
                    : "border-ink/30 text-ink hover:border-ink hover:bg-ink hover:text-paper"
                }`}
              />
              <Link
                href="/account"
                className={`hidden items-center gap-2 rounded-xs border px-3 py-2 transition-colors sm:flex ${
                  dark
                    ? "border-paper/30 hover:border-paper hover:bg-paper hover:text-ink"
                    : "border-ink/30 hover:border-ink hover:bg-ink hover:text-paper"
                }`}
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-brick font-mono-ui text-[8px] text-paper">
                  {user.name.slice(0, 1)}
                </span>
                <span className="font-sans text-[13px]">{user.name}</span>
                <span className="font-mono-ui text-[9px] opacity-60">{user.studentId ?? user.id}</span>
              </Link>
              <button
                onClick={logout}
                className={`min-h-[40px] rounded-xs border px-3.5 py-2.5 font-sans text-[13px] transition-colors duration-300 sm:px-4 sm:py-2 ${
                  dark
                    ? "border-paper/30 hover:border-paper hover:bg-paper hover:text-ink"
                    : "border-ink/30 hover:border-ink hover:bg-ink hover:text-paper"
                }`}
              >
                登出
              </button>
            </div>
          ) : (
            <>
              {onLogin ? (
                <button
                  onClick={onLogin}
                  className={`hidden rounded-xs border px-4 py-2 font-sans text-[13px] transition-colors duration-300 sm:inline-flex ${
                    dark
                      ? "border-paper/30 hover:border-paper hover:bg-paper hover:text-ink"
                      : "border-ink/30 hover:border-ink hover:bg-ink hover:text-paper"
                  }`}
                >
                  登录
                </button>
              ) : (
                <Link
                  href="/login"
                  className={`hidden rounded-xs border px-4 py-2 font-sans text-[13px] transition-colors duration-300 sm:inline-flex ${
                    dark
                      ? "border-paper/30 hover:border-paper hover:bg-paper hover:text-ink"
                      : "border-ink/30 hover:border-ink hover:bg-ink hover:text-paper"
                  }`}
                >
                  登录
                </Link>
              )}
              {onRegister ? (
                <button
                  onClick={onRegister}
                  className={`inline-flex items-center gap-2 rounded-xs px-4 py-2 font-sans text-[13px] transition-colors duration-300 ${
                    dark ? "bg-paper text-ink hover:bg-mustard" : "bg-ink text-paper hover:bg-forest-deep"
                  }`}
                >
                  注册
                  <span className="font-mono-ui text-[10px] opacity-60">→</span>
                </button>
              ) : (
                <Link
                  href="/register"
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-xs px-3.5 py-2.5 font-sans text-[13px] transition-colors duration-300 sm:px-4 sm:py-2 ${
                    dark ? "bg-paper text-ink hover:bg-mustard" : "bg-ink text-paper hover:bg-forest-deep"
                  }`}
                >
                  注册
                  <span className="font-mono-ui text-[10px] opacity-60">→</span>
                </Link>
              )}
            </>
          )}

          <button
            onClick={() => setOpen(!open)}
            className="ml-1 flex h-11 w-11 shrink-0 flex-col items-center justify-center gap-[5px] lg:hidden"
            aria-label="菜单"
          >
            <span className={`block h-[1.5px] w-5 bg-current transition-transform duration-300 ${open ? "translate-y-[6.5px] rotate-45" : ""}`} />
            <span className={`block h-[1.5px] w-5 bg-current transition-opacity duration-200 ${open ? "opacity-0" : ""}`} />
            <span className={`block h-[1.5px] w-5 bg-current transition-transform duration-300 ${open ? "-translate-y-[6.5px] -rotate-45" : ""}`} />
          </button>
        </div>
      </div>

      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          className={`overflow-hidden border-t lg:hidden ${dark ? "border-paper/15 bg-ink" : "border-line bg-paper"}`}
        >
          <nav className="flex flex-col px-6 py-3">
            {navItems.map((n) => (
              <Link key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className="flex min-h-[52px] items-baseline justify-between border-b border-current/10 py-3.5 last:border-0 sm:py-4"
              >
                <span className="font-display text-lg">{n.label}</span>
                <span className="font-mono-ui text-[9px] uppercase tracking-[0.2em] opacity-45">{n.en}</span>
              </Link>
            ))}

            {/* 移动端登录 / 注册入口 */}
            <div className="mt-3 flex items-center gap-3 border-t border-current/10 pt-4">
              {user ? (
                <>
                  <Link
                    href="/account"
                    onClick={() => setOpen(false)}
                    className="flex flex-1 items-center gap-2.5 py-2"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brick font-mono-ui text-[11px] text-paper">
                      {user.name.slice(0, 1)}
                    </span>
                    <span className="flex flex-col leading-tight">
                      <span className="font-sans text-[14px]">{user.name}</span>
                      <span className="font-mono-ui text-[9px] opacity-50">{user.studentId ?? user.id}</span>
                    </span>
                  </Link>
                  <button
                    onClick={() => {
                      logout();
                      setOpen(false);
                    }}
                    className="min-h-[44px] rounded-xs border border-current/25 px-4 py-2.5 font-sans text-[13px]"
                  >
                    登出
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setOpen(false)}
                    className="flex min-h-[44px] flex-1 items-center justify-center border border-current/25 py-2.5 text-center font-sans text-[13.5px]"
                  >
                    登录
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setOpen(false)}
                    className={`flex min-h-[44px] flex-1 items-center justify-center py-2.5 text-center font-sans text-[13.5px] ${
                      dark ? "bg-paper text-ink" : "bg-ink text-paper"
                    }`}
                  >
                    注册 →
                  </Link>
                </>
              )}
            </div>
          </nav>
        </motion.div>
      )}
    </header>
  );
}
