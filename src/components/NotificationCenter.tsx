"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  useNotifications,
  useNotifySettings,
  markRead,
  markAllRead,
  categoryOf,
  NOTIFY_CATEGORIES,
  type AppNotification,
  type NotifyCategory,
  type NotifyKind,
} from "@/lib/notifications";
import { getTask } from "@/lib/campus";
import { useCurrentAccount } from "@/lib/use-current-account";

/* ============================================================
   通知中心 —— 铃铛 / 角标 / 可滚动弹窗
   ------------------------------------------------------------
   · 右上角铃铛：没有新提醒时是普通图标，有新提醒时带红色角标
   · 点击铃铛 → 弹出通知面板（可上下滚动）
   · 点击某条提醒 → 弹出该提醒的详情（关联订单的提醒流）
   · 点击「查看订单」→ 跳到对应的委托详情页
   手机端与网页端共用同一套组件，只换配色。
   ============================================================ */

/** 通知类别 → 图标色 / 文案前缀 */
const KIND_META: Record<NotifyKind, { label: string; tone: "red" | "green" | "amber" | "gray" | "blue" }> = {
  SYSTEM: { label: "系统消息", tone: "red" },
  CONTACT_REQUEST: { label: "联系方式申请", tone: "amber" },
  CONTACT_APPROVED: { label: "联系方式已解锁", tone: "green" },
  CONTACT_REJECTED: { label: "申请被拒绝", tone: "gray" },
  CREDIT_CHANGED: { label: "信誉分变动", tone: "red" },
  /* ---- 订单全生命周期 ---- */
  TASK_ACCEPTED: { label: "有人接了我的单", tone: "blue" },
  TASK_ACCEPTED_SELF: { label: "接单成功", tone: "green" },
  ORDER_EVENT: { label: "订单动态", tone: "gray" },
  EVIDENCE_UPLOADED: { label: "交接凭证", tone: "blue" },
  DEADLINE_NEAR: { label: "即将超时", tone: "amber" },
  TASK_TIMEOUT: { label: "订单超时", tone: "red" },
  TASK_COMPLETED: { label: "订单已完成", tone: "green" },
  ACCEPTANCE_RELEASED: { label: "接单被取消", tone: "red" },
  TASK_CANCELLED: { label: "委托被取消", tone: "red" },
  REVIEW_RECEIVED: { label: "收到评价", tone: "green" },
  APPEAL_DECIDED: { label: "申诉回复", tone: "amber" },
};

const TONE_CLASS: Record<string, string> = {
  red: "bg-[#ae112a] text-white",
  green: "bg-[#269b68] text-white",
  amber: "bg-[#e8a33d] text-white",
  gray: "bg-[#f0f0f0] text-[#666]",
  blue: "bg-[#4a6bbf] text-white",
};

/* ============================================================
   铃铛 —— 带未读角标
   ============================================================ */

export function NotificationBell({
  mini = false,
  className = "",
  onOpen,
}: {
  /** 小程序配色（白底红角标） */
  mini?: boolean;
  className?: string;
  onOpen?: () => void;
}) {
  const account = useCurrentAccount();
  const { unreadCount } = useNotifications(account?.studentId);

  const BellIcon = (
    <svg viewBox="0 0 24 24" width={mini ? 20 : 19} height={mini ? 20 : 19} fill="none" aria-hidden="true">
      <path
        d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={unreadCount > 0 ? `消息，有 ${unreadCount} 条新提醒` : "消息"}
      className={`relative flex items-center justify-center ${className}`}
    >
      {BellIcon}
      {/* 未读角标 */}
      {unreadCount > 0 && (
        <span
          className={`pointer-events-none absolute -right-0.5 -top-0.5 flex items-center justify-center rounded-full px-[3.5px] text-[10px] font-semibold leading-none ${
            mini
              ? "bg-[#ae112a] text-white ring-[1.5px] ring-[#3f3f3f]"
              : "bg-brick text-paper ring-[1.5px] ring-paper"
          }`}
          style={{ minWidth: 17, height: 17 }}
        >
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </button>
  );
}

/* ============================================================
   通知面板 —— 可滚动
   ============================================================ */

export function NotificationPanel({
  mini = false,
  onClose,
  onPick,
}: {
  mini?: boolean;
  onClose: () => void;
  /** 点了某条提醒 —— 交给外层打开详情弹窗 */
  onPick?: (n: AppNotification) => void;
}) {
  const account = useCurrentAccount();
  const { notifications, unreadCount } = useNotifications(account?.studentId);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [cat, setCat] = useState<"ALL" | NotifyCategory>("ALL");
  const [view, setView] = useState<"list" | "settings">("list");
  const { settings, toggle } = useNotifySettings();

  const list = useMemo(() => {
    let out = notifications;
    if (cat !== "ALL") out = out.filter((n) => categoryOf(n.kind) === cat);
    if (filter === "unread") out = out.filter((n) => !n.read);
    return out;
  }, [notifications, filter, cat]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const panel = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="消息提醒"
      className={`relative flex max-h-[82svh] w-full flex-col overflow-hidden border shadow-[0_30px_80px_-28px_rgba(32,44,42,0.6)] ${
        mini
          ? "max-w-[420px] rounded-[14px] border-[#e8e8e8] bg-white"
          : "sm:max-w-[460px] border-ink/20 bg-paper"
      }`}
    >
      {/* 头部 */}
      <div
        className={`flex items-center justify-between gap-3 border-b px-4 py-3 ${
          mini ? "border-[#f0f0f0]" : "border-line"
        }`}
      >
        <div className="flex items-center gap-2">
          <span className={`text-[15px] font-semibold ${mini ? "text-[#242424]" : "text-ink"}`}>
            消息提醒
          </span>
          {unreadCount > 0 && (
            <span className="rounded-full bg-[#ae112a] px-1.5 py-0.5 text-[10px] font-semibold text-white">
              {unreadCount} 条未读
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setView(view === "list" ? "settings" : "list")}
            className={`min-h-[32px] rounded-[6px] px-2 text-[12px] ${
              mini
                ? "text-[#666] active:bg-[#f5f5f5]"
                : "text-ink-3 transition-colors hover:bg-ink/5"
            }`}
          >
            {view === "list" ? "提醒设置" : "返回消息"}
          </button>
          {view === "list" && unreadCount > 0 && (
            <button
              type="button"
              onClick={() => account && markAllRead(account.studentId)}
              className={`min-h-[32px] rounded-[6px] px-2.5 text-[12px] ${
                mini
                  ? "text-[#666] active:bg-[#f5f5f5]"
                  : "text-ink-3 transition-colors hover:bg-ink/5"
              }`}
            >
              全部已读
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className={`flex h-9 w-9 items-center justify-center rounded-[6px] ${
              mini ? "text-[#999] active:bg-[#f5f5f5]" : "text-ink-3 hover:bg-ink/5"
            }`}
          >
            <span className="relative block h-[13px] w-[13px]">
              <span className="absolute left-0 top-1/2 h-px w-full rotate-45 bg-current" />
              <span className="absolute left-0 top-1/2 h-px w-full -rotate-45 bg-current" />
            </span>
          </button>
        </div>
      </div>

      {view === "list" ? (
        <>
          {/* 过滤：全部 / 未读 */}
          <div className={`flex gap-1.5 px-4 pt-2.5 ${mini ? "" : "bg-paper-2/40"}`}>
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`min-h-[30px] rounded-full px-3 text-[12px] ${
                filter === "all"
                  ? mini
                    ? "bg-[#ae112a] text-white"
                    : "bg-ink text-paper"
                  : mini
                    ? "bg-[#f5f5f5] text-[#666]"
                    : "border border-line text-ink-3"
              }`}
            >
              全部
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={`min-h-[30px] rounded-full px-3 text-[12px] ${
                filter === "unread"
                  ? mini
                    ? "bg-[#ae112a] text-white"
                    : "bg-ink text-paper"
                  : mini
                    ? "bg-[#f5f5f5] text-[#666]"
                    : "border border-line text-ink-3"
              }`}
            >
              未读 {unreadCount > 0 ? `(${unreadCount})` : ""}
            </button>
          </div>

          {/* 消息分类 */}
          <div
            className={`no-scrollbar flex gap-1.5 overflow-x-auto px-4 py-2 ${
              mini ? "" : "bg-paper-2/40"
            }`}
          >
            <NotifyCategoryChips mini={mini} value={cat} onChange={setCat} />
          </div>
        </>
      ) : null}

      {/* 列表 / 提醒设置 —— 可上下滚动 */}
      <div className="flex-1 overflow-y-auto overscroll-contain">
        {view === "settings" ? (
          <NotifySettingsList mini={mini} settings={settings} onToggle={toggle} />
        ) : list.length === 0 ? (
          <div className={`px-4 py-10 text-center text-[12.5px] ${mini ? "text-[#aaa]" : "text-ink-3"}`}>
            {filter === "unread" ? "没有未读提醒" : cat === "ALL" ? "暂时没有提醒" : "该分类暂无提醒"}
            <div className="mt-1 text-[11.5px] opacity-70">
              接单、凭证上传、信誉分变动与联系方式申请都会在这里提醒你。
            </div>
          </div>
        ) : (
          <ul>
            {list.map((n) => {
              const meta = KIND_META[n.kind];
              const task = n.taskId ? getTask(n.taskId) : undefined;
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      markRead(n.id);
                      onPick?.(n);
                    }}
                    className={`flex w-full items-start gap-2.5 border-b px-4 py-3 text-left transition-colors ${
                      mini
                        ? "border-[#f5f5f5] active:bg-[#fafafa]"
                        : "border-line-soft hover:bg-paper-2/40"
                    } ${n.read ? "opacity-70" : ""}`}
                  >
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                        TONE_CLASS[meta.tone]
                      }`}
                    >
                      {n.kind === "CREDIT_CHANGED"
                        ? n.delta && n.delta > 0
                          ? "+"
                          : "−"
                        : n.kind === "SYSTEM"
                          ? "i"
                        : n.kind === "TASK_COMPLETED"
                          ? "✓"
                          : n.kind === "TASK_ACCEPTED_SELF"
                            ? "★"
                            : n.kind === "DEADLINE_NEAR"
                              ? "⏱"
                        : n.kind === "EVIDENCE_UPLOADED"
                          ? "📷"
                          : n.kind === "TASK_TIMEOUT"
                            ? "!"
                            : n.kind === "REVIEW_RECEIVED"
                              ? "★"
                              : "!"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className={`text-[13px] font-medium ${mini ? "text-[#242424]" : "text-ink"}`}>
                          {n.title}
                        </span>
                        {!n.read && (
                          <span className="h-[6px] w-[6px] shrink-0 rounded-full bg-[#ae112a]" />
                        )}
                      </span>
                      <span
                        className={`mt-0.5 block text-[11.5px] leading-relaxed ${
                          mini ? "text-[#999]" : "text-ink-3"
                        }`}
                      >
                        {n.body}
                      </span>
                      <span
                        className={`mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] ${
                          mini ? "text-[#bbb]" : "text-ink-3/70"
                        }`}
                      >
                        <span>{meta.label}</span>
                        <span>·</span>
                        <span>{n.createdAt}</span>
                        {task && (
                          <>
                            <span>·</span>
                            <span className="truncate">{task.title}</span>
                          </>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  return (
    <AnimatePresence>
      {panel ? (
        /* 小程序界面：始终居中显示（不靠屏幕右上角）；
           网页界面：宽屏靠右上角，窄屏从底部升起。 */
        <div
          className={`fixed inset-0 z-[70] flex justify-center ${
            mini ? "items-center p-4" : "items-end sm:items-start sm:justify-end sm:p-6"
          }`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className={`relative flex max-h-[82svh] w-full flex-col ${
              mini ? "max-w-[420px]" : "sm:max-w-[460px]"
            }`}
          >
            {panel}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

/* ============================================================
   提醒详情弹窗 —— 某一单的全部提醒（可滚动）
   ============================================================ */

export function NotificationDetail({
  notification,
  mini = false,
  onClose,
}: {
  notification: AppNotification | null;
  mini?: boolean;
  onClose: () => void;
}) {
  const account = useCurrentAccount();
  const { ofTask } = useNotifications(account?.studentId);
  const [open, setOpen] = useState(false);

  /* 通知对象变化时重新打开 */
  useEffect(() => {
    if (notification) setOpen(true);
    else setOpen(false);
  }, [notification]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!notification) return null;

  const task = notification.taskId ? getTask(notification.taskId) : undefined;
  const meta = KIND_META[notification.kind];
  /* 与这一单有关的所有提醒 */
  const related = notification.taskId ? ofTask(notification.taskId) : [notification];
  const orderHref = notification.taskId
    ? mini
      ? `/mobile/order/${notification.taskId}`
      : `/order/${notification.taskId}`
    : null;

  return (
    <AnimatePresence>
      {open && (
        /* 小程序界面：居中弹窗；网页界面：宽屏居中、窄屏从底部升起 */
        <div
          className={`fixed inset-0 z-[80] flex justify-center ${
            mini ? "items-center p-4" : "items-end sm:items-center sm:p-6"
          }`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="提醒详情"
            initial={{ opacity: 0, y: 26 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            className={`relative flex max-h-[82svh] w-full flex-col overflow-hidden border ${
              mini
                ? "max-w-[420px] rounded-[14px] border-[#e8e8e8] bg-white"
                : "sm:max-w-[460px] border-ink/20 bg-paper"
            }`}
          >
            {/* 头部 */}
            <div
              className={`flex items-start justify-between gap-3 border-b px-4 py-3.5 ${
                mini ? "border-[#f0f0f0]" : "border-line"
              }`}
            >
              <div className="min-w-0">
                <div
                  className={`text-[11px] ${mini ? "text-[#ae112a]" : "text-brick"}`}
                >
                  {meta.label}
                </div>
                <div
                  className={`mt-1 text-[16px] font-semibold leading-snug ${
                    mini ? "text-[#242424]" : "text-ink"
                  }`}
                >
                  {notification.title}
                </div>
                {task && (
                  <div className={`mt-1 truncate text-[11.5px] ${mini ? "text-[#999]" : "text-ink-3"}`}>
                    {task.title}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] ${
                  mini ? "text-[#999] active:bg-[#f5f5f5]" : "text-ink-3 hover:bg-ink/5"
                }`}
              >
                <span className="relative block h-[13px] w-[13px]">
                  <span className="absolute left-0 top-1/2 h-px w-full rotate-45 bg-current" />
                  <span className="absolute left-0 top-1/2 h-px w-full -rotate-45 bg-current" />
                </span>
              </button>
            </div>

            {/* 详情正文 */}
            <div className={`px-4 py-3.5 text-[12.5px] leading-relaxed ${mini ? "text-[#555]" : "text-ink-2"}`}>
              {notification.body}
              <div className={`mt-1.5 text-[11px] ${mini ? "text-[#bbb]" : "text-ink-3/70"}`}>
                {notification.createdAt}
              </div>
            </div>

            {/* 这一单的相关提醒 —— 可上下滚动 */}
            <div
              className={`min-h-0 flex-1 overflow-y-auto overscroll-contain border-t ${
                mini ? "border-[#f0f0f0] bg-[#fafafa]" : "border-line bg-paper-2/30"
              }`}
            >
              <div
                className={`px-4 py-2.5 text-[11.5px] ${
                  mini ? "text-[#999]" : "text-ink-3"
                }`}
              >
                这一单的相关提醒（{related.length}）
              </div>
              <ul className="pb-2">
                {related.map((r) => {
                  const m = KIND_META[r.kind];
                  return (
                    <li
                      key={r.id}
                      className={`border-t px-4 py-2.5 ${mini ? "border-[#f2f2f2]" : "border-line-soft"}`}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className={`mt-[3px] h-[7px] w-[7px] shrink-0 rounded-full ${
                            r.kind === "CREDIT_CHANGED"
                              ? (r.delta && r.delta > 0 ? "bg-[#269b68]" : "bg-[#ae112a]")
                              : r.kind === "CONTACT_APPROVED"
                                ? "bg-[#269b68]"
                                : r.kind === "CONTACT_REJECTED"
                                  ? "bg-[#bbb]"
                                  : "bg-[#e8a33d]"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-[12.5px] font-medium ${
                              mini ? "text-[#333]" : "text-ink"
                            }`}
                          >
                            {r.title}
                          </div>
                          <div
                            className={`mt-0.5 text-[11.5px] leading-relaxed ${
                              mini ? "text-[#999]" : "text-ink-3"
                            }`}
                          >
                            {r.body}
                          </div>
                          <div
                            className={`mt-1 flex items-center gap-1.5 text-[10.5px] ${
                              mini ? "text-[#bbb]" : "text-ink-3/70"
                            }`}
                          >
                            <span>{m.label}</span>
                            <span>·</span>
                            <span>{r.createdAt}</span>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* 底部动作 */}
            {orderHref && (
              <div className={`border-t px-4 py-3 ${mini ? "border-[#f0f0f0]" : "border-line"}`}>
                <Link
                  href={orderHref}
                  onClick={onClose}
                  className={
                    mini
                      ? "flex min-h-[42px] w-full items-center justify-center rounded-[10px] bg-[#ae112a] text-[13.5px] font-medium text-white"
                      : "flex min-h-[44px] w-full items-center justify-center bg-ink font-sans text-[13px] text-paper transition-colors hover:bg-forest-deep"
                  }
                >
                  查看订单详情
                </Link>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ============================================================
   消息分类 chips —— 全部 / 订单 / 截止 / 信誉 / 评价 / 联系方式 / 申诉
   ============================================================ */

export function NotifyCategoryChips({
  mini = false,
  value,
  onChange,
}: {
  mini?: boolean;
  value: "ALL" | NotifyCategory;
  onChange: (v: "ALL" | NotifyCategory) => void;
}) {
  const chips: { key: "ALL" | NotifyCategory; label: string }[] = [
    { key: "ALL", label: "全部" },
    ...NOTIFY_CATEGORIES.map((c) => ({ key: c.key, label: c.label })),
  ];
  return (
    <>
      {chips.map((c) => {
        const active = value === c.key;
        return (
          <button
            key={c.key}
            type="button"
            onClick={() => onChange(c.key)}
            className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] transition-colors ${
              active
                ? mini
                  ? "bg-[#f9eaed] font-medium text-[#ae112a]"
                  : "border border-ink bg-ink text-paper"
                : mini
                  ? "bg-[#f5f5f5] text-[#666]"
                  : "border border-line text-ink-3 hover:border-ink/40"
            }`}
          >
            {c.label}
          </button>
        );
      })}
    </>
  );
}

/* ============================================================
   提醒设置 —— 6 个分类的开关
   ============================================================ */

export function NotifySettingsList({
  mini = false,
  settings,
  onToggle,
}: {
  mini?: boolean;
  settings: Record<NotifyCategory, boolean>;
  onToggle: (c: NotifyCategory) => void;
}) {
  return (
    <div>
      <p
        className={`px-4 py-3 text-[11.5px] leading-relaxed ${
          mini ? "text-[#999]" : "text-ink-3"
        }`}
      >
        关闭某个分类后，该分类的新提醒不再写入消息中心。已产生的历史提醒不受影响。
      </p>
      <ul>
        {NOTIFY_CATEGORIES.map((c) => {
          const on = settings[c.key];
          return (
            <li
              key={c.key}
              className={`flex items-center gap-3 border-t px-4 py-3 ${
                mini ? "border-[#f5f5f5]" : "border-line-soft"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div
                  className={`text-[13px] font-medium ${
                    mini ? "text-[#333]" : "text-ink"
                  }`}
                >
                  {c.label}
                </div>
                <div
                  className={`mt-0.5 text-[11px] leading-relaxed ${
                    mini ? "text-[#aaa]" : "text-ink-3/80"
                  }`}
                >
                  {c.desc}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`${c.label}提醒`}
                onClick={() => onToggle(c.key)}
                className={`relative h-[24px] w-[42px] shrink-0 rounded-full transition-colors ${
                  on
                    ? mini
                      ? "bg-[#ae112a]"
                      : "bg-forest"
                    : mini
                      ? "bg-[#d8d8d8]"
                      : "bg-ink/20"
                }`}
              >
                <span
                  className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-all ${
                    on ? "left-[21px]" : "left-[3px]"
                  }`}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ============================================================
   组合入口 —— 铃铛 + 面板 + 详情，一套状态
   ============================================================ */

export function NotificationCenter({
  mini = false,
  className = "",
  bellClassName = "",
}: {
  mini?: boolean;
  className?: string;
  bellClassName?: string;
}) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [detail, setDetail] = useState<AppNotification | null>(null);

  return (
    <>
      <NotificationBell
        mini={mini}
        className={`${bellClassName} ${className}`}
        onOpen={() => setPanelOpen(true)}
      />
      {panelOpen && (
        <NotificationPanel
          mini={mini}
          onClose={() => setPanelOpen(false)}
          onPick={(n) => {
            setPanelOpen(false);
            setDetail(n);
          }}
        />
      )}
      <NotificationDetail notification={detail} mini={mini} onClose={() => setDetail(null)} />
    </>
  );
}
