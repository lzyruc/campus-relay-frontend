"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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
import { MSection, MEmpty } from "../shell";
import { IMessage, IHeadset, IPackage, IBack } from "../icons";

/* ============================================================
   手机端消息 —— 订单沟通 + 真实提醒
   ------------------------------------------------------------
   上半部分「订单沟通」：由已有的接单记录派生。
   下半部分「提醒」：读取通知中心里的真实通知
   （联系方式申请、信誉分变动、订单动态）。
   ============================================================ */

/** 通知类别 → 展示用的标签与配色 */
const KIND_META: Record<NotifyKind, { label: string; cls: string }> = {
  SYSTEM: { label: "系统消息", cls: "bg-[#f9eaed] text-[#ae112a]" },
  CONTACT_REQUEST: { label: "联系方式申请", cls: "bg-[#fff7e6] text-[#b7791f]" },
  CONTACT_APPROVED: { label: "联系方式已解锁", cls: "bg-[#eaf7f1] text-[#269b68]" },
  CONTACT_REJECTED: { label: "申请被拒绝", cls: "bg-[#f6f6f6] text-[#999]" },
  CREDIT_CHANGED: { label: "信誉分变动", cls: "bg-[#f9eaed] text-[#ae112a]" },
  /* ---- 订单全生命周期 ---- */
  TASK_ACCEPTED: { label: "有人接了我的单", cls: "bg-[#f0f4ff] text-[#4a6bbf]" },
  TASK_ACCEPTED_SELF: { label: "接单成功", cls: "bg-[#eaf7f1] text-[#269b68]" },
  ORDER_EVENT: { label: "订单动态", cls: "bg-[#f0f4ff] text-[#4a6bbf]" },
  EVIDENCE_UPLOADED: { label: "交接凭证", cls: "bg-[#f0f4ff] text-[#4a6bbf]" },
  DEADLINE_NEAR: { label: "即将超时", cls: "bg-[#fff7e6] text-[#b7791f]" },
  TASK_TIMEOUT: { label: "订单超时", cls: "bg-[#f9eaed] text-[#ae112a]" },
  TASK_COMPLETED: { label: "订单已完成", cls: "bg-[#eaf7f1] text-[#269b68]" },
  ACCEPTANCE_RELEASED: { label: "接单被取消", cls: "bg-[#f9eaed] text-[#ae112a]" },
  TASK_CANCELLED: { label: "委托被取消", cls: "bg-[#f9eaed] text-[#ae112a]" },
  REVIEW_RECEIVED: { label: "收到评价", cls: "bg-[#eaf7f1] text-[#269b68]" },
  APPEAL_DECIDED: { label: "申诉回复", cls: "bg-[#fff7e6] text-[#b7791f]" },
};

export default function MobileMessages() {
  const { user } = useSession();
  const account = useCurrentAccount();
  const [tab, setTab] = useState<"chat" | "notice">("chat");
  const [touched, setTouched] = useState(false);
  const [cat, setCat] = useState<"ALL" | NotifyCategory>("ALL");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { settings, toggle } = useNotifySettings();

  /* 从「设置 → 消息提醒设置」跳过来时，自动打开设置弹层 */
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem("campus-relay.openNotifySettings") === "1") {
        window.sessionStorage.removeItem("campus-relay.openNotifySettings");
        setSettingsOpen(true);
      }
    } catch {
      /* ignore */
    }
  }, []);

  /* 参与业务的用户主码（管理员用自己关联的用户账户） */
  const myId = account?.studentId ?? null;

  const { notifications, unreadCount } = useNotifications(myId);
  const noticeList =
    cat === "ALL" ? notifications : notifications.filter((n) => categoryOf(n.kind) === cat);

  /* 点某条提醒 → 弹出「该单的相关提醒」滚动弹窗 */
  const [detail, setDetail] = useState<AppNotification | null>(null);
  const openDetail = (n: AppNotification) => {
    setDetail(n);
    markRead(n.id);
  };

  /* 有未读提醒时默认打开「提醒」标签 —— 用户多半是从铃铛过来的 */
  const activeTab = touched || unreadCount === 0 ? tab : "notice";
  const switchTab = (t: "chat" | "notice") => {
    setTouched(true);
    setTab(t);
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
        const otherName = getStudent(other)?.name ?? other;
        return {
          id: a.id,
          taskId: t.id,
          title: t.title,
          peer: otherName,
          last: a.endedAt || a.pickedUpAt || a.acceptedAt,
          endType: a.endType,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));
  }, [user, myId]);

  return (
    <>
      {/* 顶部栏 */}
      <header className="m-topbar">
        <div className="m-topbar-in">
          <div className="m-topbar-title">消息</div>
          <div className="ml-auto">
            <NotificationCenter mini bellClassName="h-9 w-9 text-[#242424]" />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[520px]">
        {/* 分段切换 */}
        <div className="px-3 pt-3">
          <div className="m-switch">
            <button
              type="button"
              data-on={activeTab === "chat" ? "1" : "0"}
              onClick={() => switchTab("chat")}
            >
              订单沟通
            </button>
            <button
              type="button"
              data-on={activeTab === "notice" ? "1" : "0"}
              onClick={() => switchTab("notice")}
            >
              提醒{unreadCount > 0 ? ` ${unreadCount}` : ""}
            </button>
          </div>
        </div>

        <div className="pt-1">
          {activeTab === "chat" ? (
            !user ? (
              <MSection>
                <MEmpty
                  title="登录后查看订单消息"
                  sub="登录后可以看到与你相关的接单沟通与确认通知。"
                  action={
                    <Link href="/mobile/login" className="m-btn m-btn-red">
                      去登录
                    </Link>
                  }
                />
              </MSection>
            ) : chats.length === 0 ? (
              <MSection>
                <MEmpty
                  title="暂无消息"
                  sub="接单之后，双方的确认与凭证进度会显示在这里。"
                  action={
                    <Link href="/mobile/hall" className="m-btn m-btn-red-soft">
                      去接任务
                    </Link>
                  }
                />
              </MSection>
            ) : (
              <MSection>
                {chats.map((c) => (
                  <Link key={c.id} href={`/mobile/order/${c.taskId}`} className="m-row">
                    <span className="m-row-icon">
                      <IMessage size={17} />
                    </span>
                    <span className="m-row-main">
                      <span className="m-row-title block truncate">{c.peer}</span>
                      <span className="m-row-sub block truncate">{c.title}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-[11px] text-[#bbb]">{c.last}</span>
                      {c.endType && (
                        <span className="m-tag m-tag-gray !px-1.5 !py-0">
                          {END_TYPE_LABEL[c.endType]}
                        </span>
                      )}
                    </span>
                  </Link>
                ))}
              </MSection>
            )
          ) : !myId ? (
            <MSection>
              <MEmpty
                title="登录后查看提醒"
                sub="联系方式申请、信誉分变动与订单进度都会在这里提醒你。"
                action={
                  <Link href="/mobile/login" className="m-btn m-btn-red">
                    去登录
                  </Link>
                }
              />
            </MSection>
          ) : (
            <>
              {/* 消息分类 + 提醒设置入口 */}
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-3 py-2">
                <NotifyCategoryChips mini value={cat} onChange={setCat} />
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="ml-auto shrink-0 rounded-full bg-[#f5f5f5] px-2.5 py-1 text-[11.5px] text-[#666]"
                >
                  提醒设置
                </button>
              </div>
              {noticeList.length === 0 ? (
                <MSection>
                  <MEmpty
                    title={cat === "ALL" ? "暂无提醒" : "该分类暂无提醒"}
                    sub="接单、凭证上传、信誉分变动与联系方式申请都会在这里提醒你。"
                    action={
                      <Link href="/mobile/hall" className="m-btn m-btn-red-soft">
                        去接任务
                      </Link>
                    }
                  />
                </MSection>
              ) : (
            <MSection>
              {noticeList.map((n) => {
                const meta = KIND_META[n.kind];
                const task = n.taskId ? getTask(n.taskId) : undefined;
                const Row = (
                  <>
                    <span
                      className={`m-row-icon !w-[34px] !h-[34px] ${
                        n.kind === "CREDIT_CHANGED"
                          ? "bg-[#f9eaed] text-[#ae112a]"
                          : n.kind === "CONTACT_APPROVED" || n.kind === "TASK_COMPLETED" || n.kind === "TASK_ACCEPTED_SELF"
                            ? "bg-[#eaf7f1] text-[#269b68]"
                            : n.kind === "TASK_TIMEOUT" || n.kind === "ACCEPTANCE_RELEASED" || n.kind === "TASK_CANCELLED"
                              ? "bg-[#f9eaed] text-[#ae112a]"
                              : n.kind === "CONTACT_REJECTED"
                                ? "bg-[#f6f6f6] text-[#999]"
                                : n.kind === "DEADLINE_NEAR" || n.kind === "CONTACT_REQUEST"
                                  ? "bg-[#fff7e6] text-[#b7791f]"
                                  : "bg-[#f0f4ff] text-[#4a6bbf]"
                      }`}
                    >
                      {n.kind === "CREDIT_CHANGED" ? (
                        n.delta && n.delta > 0 ? (
                          <span className="text-[14px] font-semibold">+</span>
                        ) : (
                          <span className="text-[14px] font-semibold">−</span>
                        )
                      ) : n.kind === "SYSTEM" ? (
                        <span className="text-[13px] font-semibold">i</span>
                      ) : n.kind === "TASK_COMPLETED" ? (
                        <span className="text-[14px] font-semibold">✓</span>
                      ) : n.kind === "TASK_ACCEPTED_SELF" ? (
                        <span className="text-[13px] font-semibold">★</span>
                      ) : n.kind === "DEADLINE_NEAR" ? (
                        <span className="text-[12px] font-semibold">⏱</span>
                      ) : n.kind === "EVIDENCE_UPLOADED" ? (
                        <span className="text-[13px]">📷</span>
                      ) : (
                        <IMessage size={16} />
                      )}
                    </span>
                    <span className="m-row-main">
                      <span className="m-row-title block truncate">
                        {n.title}
                        {!n.read && (
                          <span className="ml-1.5 inline-block h-[6px] w-[6px] rounded-full bg-[#ae112a] align-middle" />
                        )}
                      </span>
                      <span className="m-row-sub block !whitespace-normal !leading-relaxed">
                        {n.body}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className={`m-tag !px-1.5 !py-0 ${meta.cls}`}>{meta.label}</span>
                        <span className="text-[10.5px] text-[#bbb]">{n.createdAt}</span>
                      </span>
                    </span>
                  </>
                );

                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => openDetail(n)}
                    className="m-row !items-start w-full text-left"
                  >
                    {Row}
                  </button>
                );
              })}
            </MSection>
              )}
            </>
          )}
        </div>

        <div className="h-4" />
      </div>

      {/* 点提醒 → 弹出该单的相关提醒（可上下翻动） */}
      <NotificationDetail mini notification={detail} onClose={() => setDetail(null)} />

      {/* 提醒设置弹层 */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="max-h-[80svh] w-full max-w-[420px] overflow-y-auto rounded-[14px] bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#f0f0f0] px-4 py-3">
              <span className="text-[15px] font-semibold text-[#242424]">提醒设置</span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="flex h-8 w-8 items-center justify-center text-[#999]"
                aria-label="关闭"
              >
                ✕
              </button>
            </div>
            <NotifySettingsList mini settings={settings} onToggle={toggle} />
          </div>
        </div>
      )}
    </>
  );
}
