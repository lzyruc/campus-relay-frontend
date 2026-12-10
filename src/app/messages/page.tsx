"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ACCEPTANCES, getTask, getStudent, END_TYPE_LABEL } from "@/lib/campus";
import { useSession } from "@/lib/auth";
import { useCurrentAccount } from "@/lib/use-current-account";
import {
  useNotifications,
  useNotifySettings,
  markRead,
  categoryOf,
  type AppNotification,
  type NotifyCategory,
  type NotifyKind,
} from "@/lib/notifications";
import {
  NotificationCenter,
  NotificationDetail,
  NotifyCategoryChips,
  NotifySettingsList,
} from "@/components/NotificationCenter";

/* ============================================================
   网页端消息 —— 订单沟通 + 真实提醒
   与手机端 /mobile/messages 同一份数据源，只是排版不同。
   ============================================================ */

const KIND_META: Record<NotifyKind, { label: string; cls: string }> = {
  SYSTEM: { label: "系统消息", cls: "border-[#4a6bbf]/35 bg-[#4a6bbf]/10 text-[#4a6bbf]" },
  CONTACT_REQUEST: { label: "联系方式申请", cls: "border-mustard/40 bg-mustard/10 text-mustard-deep" },
  CONTACT_APPROVED: { label: "联系方式已解锁", cls: "border-forest/35 bg-forest/10 text-forest" },
  CONTACT_REJECTED: { label: "申请被拒绝", cls: "border-line bg-paper-2/50 text-ink-3" },
  CREDIT_CHANGED: { label: "信誉分变动", cls: "border-brick/35 bg-brick/8 text-brick" },
  /* ---- 订单全生命周期 ---- */
  TASK_ACCEPTED: { label: "有人接了我的单", cls: "border-[#4a6bbf]/35 bg-[#4a6bbf]/10 text-[#4a6bbf]" },
  TASK_ACCEPTED_SELF: { label: "接单成功", cls: "border-forest/35 bg-forest/10 text-forest" },
  ORDER_EVENT: { label: "订单动态", cls: "border-line bg-paper-2/50 text-ink-2" },
  EVIDENCE_UPLOADED: { label: "交接凭证", cls: "border-[#4a6bbf]/35 bg-[#4a6bbf]/10 text-[#4a6bbf]" },
  DEADLINE_NEAR: { label: "即将超时", cls: "border-mustard/40 bg-mustard/10 text-mustard-deep" },
  TASK_TIMEOUT: { label: "订单超时", cls: "border-brick/35 bg-brick/8 text-brick" },
  TASK_COMPLETED: { label: "订单已完成", cls: "border-forest/35 bg-forest/10 text-forest" },
  ACCEPTANCE_RELEASED: { label: "接单被取消", cls: "border-brick/35 bg-brick/8 text-brick" },
  TASK_CANCELLED: { label: "委托被取消", cls: "border-brick/35 bg-brick/8 text-brick" },
  REVIEW_RECEIVED: { label: "收到评价", cls: "border-forest/35 bg-forest/10 text-forest" },
  APPEAL_DECIDED: { label: "申诉回复", cls: "border-mustard/40 bg-mustard/10 text-mustard-deep" },
};

export default function DesktopMessages() {
  const { user } = useSession();
  const account = useCurrentAccount();
  const myId = account?.studentId ?? null;
  const { notifications, unreadCount } = useNotifications(myId);
  const [cat, setCat] = useState<"ALL" | NotifyCategory>("ALL");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { settings, toggle } = useNotifySettings();
  const noticeList =
    cat === "ALL" ? notifications : notifications.filter((n) => categoryOf(n.kind) === cat);

  /* 点某条提醒 → 弹出「该单的相关提醒」滚动弹窗 */
  const [detail, setDetail] = useState<AppNotification | null>(null);
  const openDetail = (n: AppNotification) => {
    setDetail(n);
    markRead(n.id);
  };

  const chats = useMemo(() => {
    if (!user || !myId) return [];
    const mine = ACCEPTANCES.filter(
      (a) => a.acceptorId === myId || getTask(a.taskId)?.publisherId === myId,
    );
    return mine
      .map((a) => {
        const t = getTask(a.taskId);
        if (!t) return null;
        const other = a.acceptorId === myId ? t.publisherId : a.acceptorId;
        return {
          id: a.id,
          taskId: t.id,
          title: t.title,
          peer: getStudent(other)?.name ?? other,
          last: a.endedAt || a.pickedUpAt || a.acceptedAt,
          endType: a.endType,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));
  }, [user, myId]);

  return (
    <div className="mx-auto max-w-[1100px] px-5 pb-20 pt-28 sm:px-8">
      {/* 标题 */}
      <div className="flex items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <div className="font-mono-ui text-[10px] uppercase tracking-[0.24em] text-ink-3">
            Messages / Notifications
          </div>
          <h1 className="mt-2 font-display text-[30px] leading-tight sm:text-[38px]">
            消息提醒
          </h1>
          <p className="mt-2 max-w-[560px] font-sans text-[13px] leading-relaxed text-ink-3">
            联系方式申请、信誉分变动与委托进度都会汇总在这里。点击任意一条可以查看与该委托相关的全部提醒。
          </p>
        </div>
        <NotificationCenter bellClassName="h-11 w-11 border border-ink/30 text-ink hover:bg-ink hover:text-paper" />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_1.2fr]">
        {/* ---------- 提醒 ---------- */}
        <section>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-[18px]">提醒</h2>
            {unreadCount > 0 && (
              <span className="rounded-full bg-brick px-2 py-0.5 font-mono-ui text-[10px] text-paper">
                {unreadCount} 未读
              </span>
            )}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="ml-auto font-mono-ui text-[10.5px] uppercase tracking-[0.14em] text-ink-3 underline-sweep hover:text-brick"
            >
              提醒设置
            </button>
          </div>

          {myId && (
            <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
              <NotifyCategoryChips value={cat} onChange={setCat} />
            </div>
          )}

          {!myId ? (
            <div className="mt-4 border border-line bg-paper p-6 text-center">
              <p className="font-sans text-[13px] text-ink-3">登录后查看提醒</p>
              <Link
                href="/login"
                className="mt-4 inline-flex min-h-[42px] items-center justify-center bg-ink px-5 font-sans text-[13px] text-paper transition-colors hover:bg-forest-deep"
              >
                去登录
              </Link>
            </div>
          ) : noticeList.length === 0 ? (
            <div className="mt-4 border border-line bg-paper p-8 text-center">
              <p className="font-display text-[16px]">
                {cat === "ALL" ? "暂时没有提醒" : "该分类暂无提醒"}
              </p>
              <p className="mt-2 font-sans text-[12.5px] leading-relaxed text-ink-3">
                接单、凭证上传、信誉分变动与联系方式申请都会在这里提醒你。
              </p>
            </div>
          ) : (
            <ul className="mt-4 border border-line bg-paper">
              {noticeList.map((n) => {
                const meta = KIND_META[n.kind];
                const task = n.taskId ? getTask(n.taskId) : undefined;
                return (
                  <li key={n.id} className="border-b border-line-soft last:border-b-0">
                    <button
                      type="button"
                      onClick={() => openDetail(n)}
                      className="flex w-full items-start gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-paper-2/40"
                    >
                      <span
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-mono-ui text-[13px] font-semibold ${
                          n.kind === "CREDIT_CHANGED"
                            ? "bg-brick text-paper"
                            : n.kind === "CONTACT_APPROVED" || n.kind === "TASK_COMPLETED" || n.kind === "TASK_ACCEPTED_SELF"
                              ? "bg-forest text-paper"
                              : n.kind === "TASK_TIMEOUT" || n.kind === "ACCEPTANCE_RELEASED" || n.kind === "TASK_CANCELLED"
                                ? "bg-brick text-paper"
                                : n.kind === "DEADLINE_NEAR" || n.kind === "CONTACT_REQUEST"
                                  ? "bg-mustard text-paper"
                                  : n.kind === "CONTACT_REJECTED"
                                    ? "bg-paper-3 text-ink-3"
                                    : "bg-[#4a6bbf] text-paper"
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
                                  : "!"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="font-sans text-[14px] font-medium text-ink">{n.title}</span>
                          {!n.read && (
                            <span className="inline-block h-[6px] w-[6px] rounded-full bg-brick" />
                          )}
                        </span>
                        <span className="mt-1 block font-sans text-[12.5px] leading-relaxed text-ink-3">
                          {n.body}
                        </span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center border px-1.5 py-0.5 font-mono-ui text-[9.5px] ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                          <span className="font-mono-ui text-[10px] text-ink-3/70">{n.createdAt}</span>
                          {task && (
                            <span className="font-sans text-[11px] text-ink-3/70">· {task.title}</span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* ---------- 订单沟通 ---------- */}
        <section>
          <h2 className="font-display text-[18px]">订单沟通</h2>
          {chats.length === 0 ? (
            <div className="mt-4 border border-line bg-paper p-8 text-center">
              <p className="font-sans text-[13px] text-ink-3">暂无订单沟通</p>
              <Link
                href="/hall"
                className="mt-4 inline-flex min-h-[42px] items-center justify-center bg-ink px-5 font-sans text-[13px] text-paper transition-colors hover:bg-forest-deep"
              >
                去接任务
              </Link>
            </div>
          ) : (
            <ul className="mt-4 border border-line bg-paper">
              {chats.map((c) => (
                <li key={c.id} className="border-b border-line-soft last:border-b-0">
                  <Link
                    href={`/order/${c.taskId}`}
                    className="flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-paper-2/40"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-sans text-[14px] font-medium text-ink">
                        {c.peer}
                      </span>
                      <span className="mt-0.5 block truncate font-sans text-[12px] text-ink-3">
                        {c.title}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {c.endType && (
                        <span className="border border-line px-1.5 py-0.5 font-mono-ui text-[9.5px] text-ink-3">
                          {END_TYPE_LABEL[c.endType]}
                        </span>
                      )}
                      <span className="font-mono-ui text-[10px] text-ink-3/70">{c.last}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* 点提醒 → 弹出该单的相关提醒（可上下翻动） */}
      <NotificationDetail notification={detail} onClose={() => setDetail(null)} />

      {/* 提醒设置 */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/45 p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="max-h-[80svh] w-full max-w-[460px] overflow-y-auto border border-ink/20 bg-paper"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="font-display text-[16px]">提醒设置</span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="flex h-8 w-8 items-center justify-center text-ink-3"
                aria-label="关闭"
              >
                ✕
              </button>
            </div>
            <NotifySettingsList settings={settings} onToggle={toggle} />
          </div>
        </div>
      )}
    </div>
  );
}
