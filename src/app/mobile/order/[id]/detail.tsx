"use client";

import { useTaskData } from "@/lib/backend-data";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CampusMap } from "@/components/CampusMap";
import { CampusTag } from "@/components/CampusTag";
import {
  ACCEPTANCES,
  getLocation,
  getStudent,
  getPublicProfile,
  getReview,
  END_TYPE_LABEL,
  orderStateOf,
  orderStateMobileTone,
  ORDER_STATE_LABEL,
  isPastDeadline,
  parseStamp,
  type RelayTask,
} from "@/lib/campus";
import { useSession } from "@/lib/auth";
import { useCurrentAccount } from "@/lib/use-current-account";
import {
  acceptTask,
  releaseAcceptor,
  withdrawAcceptance,
  cancelTask,
  uploadEvidence,
  confirmDelivery,
  useLiveOps,
} from "@/lib/live-ops";
import { useSafeBack } from "@/lib/nav-helpers";
import { useNow, useNowTick } from "@/lib/use-now";
import { AppealComposer } from "@/components/AppealComposer";
import { ReviewComposer } from "@/components/ReviewComposer";
import { RewardTopUp } from "@/components/RewardTopUp";
import { ContactExchange, ContactRequestInbox } from "@/components/ContactExchange";
import { NotificationCenter } from "@/components/NotificationCenter";
import { EvidenceUploader, isRealPhoto } from "@/components/EvidenceUploader";
import { MSection } from "../../shell";
import { IBack, ICheck, ICamera, IClock, IHome } from "../../icons";

/* ============================================================
   手机端订单详情
   ============================================================ */

const FLOW = ["已接单", "前往取物", "已取物", "前往送达", "已上传凭证", "确认完成"];

function stepOf(a: (typeof ACCEPTANCES)[number]): number {
  if (a.publisherConfirmedAt || a.acceptorConfirmedAt) return 5;
  if (a.endedAt) return 4;
  if (a.pickedUpAt) return 3;
  if (a.acceptedAt) return 1;
  return 0;
}

export default function MobileOrderDetail({ task: initialTask }: { task: RelayTask }) {
  const task = useTaskData(initialTask);
  const router = useRouter();
  const goBack = useSafeBack("/mobile/hall");
  const { user } = useSession();
  const account = useCurrentAccount();
  const { currentAcceptanceOf, topUpOf, effectiveEndTypeOf, reviewOf } = useLiveOps();
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  /* 正在上传的凭证阶段 —— 展开对应的上传面板 */
  const [uploadStage, setUploadStage] = useState<"PICKUP" | "DELIVERY" | null>(null);
  const now = useNow();
  /* 秒级时钟：到「可取时间」时按钮自动解锁，无需手动刷新 */
  const nowTick = useNowTick(1000);

  const pickup = getLocation(task.pickupId);
  const delivery = getLocation(task.deliveryId);
  /* 当前接单记录 —— 已被发布人释放的单不再算有接单人 */
  const acc = currentAcceptanceOf(task.id);
  /* 数据库快照里的接单（用于查评价） */
  const dbAcc = ACCEPTANCES.find((a) => a.taskId === task.id);
  /* 有效结束类型 —— 合并数据库快照与系统判定出的超时结论 */
  const endType = acc ? effectiveEndTypeOf(task.id, acc.endType ?? "") : "";
  /* 已经结束的接单（完成 / 撤回 / 超时）不再锁定这一单 */
  const activeAcc = acc && !endType && acc.id === task.activeAcceptanceId ? acc : null;
  const realStep = acc ? stepOf(acc as (typeof ACCEPTANCES)[number]) : 0;
  const publisher = getStudent(task.publisherId);
  /* 评价 —— 只有发布人评价接单人 */
  const review = reviewOf(task.id);
  const dbReview = dbAcc ? getReview(dbAcc.id) : undefined;

  /* 参与业务的用户主码（管理员用自己关联的用户账户） */
  const myId = account?.studentId ?? null;

  /* 发布人追加的报酬 */
  const topUp = topUpOf(task.id);
  const totalReward = task.reward + (topUp?.total ?? 0);
  const isPublisher = !!myId && myId === task.publisherId;
  const isAcceptor = !!myId && !!activeAcc && activeAcc.acceptorId === myId;
  const participated = isPublisher || ACCEPTANCES.some((a) => a.taskId === task.id && a.acceptorId === myId);

  /* 是否已过截止时间 */
  const expired = isPastDeadline(task, now);
  /* 当前用户是否可以接单：服务端状态已接单 / 有接单编号时都不再显示接单入口 */
  const canAccept =
    !activeAcc &&
    !expired &&
    !isPublisher &&
    task.status === "OPEN" &&
    !task.activeAcceptanceId;

  /* 订单展示状态（叠加超时判定） */
  const state = orderStateOf(task, {
    accepted: !!task.activeAcceptanceId || (!!acc && !endType),
    endedType: endType,
    pickedUp: !!acc?.pickedUpAt || task.status === "PICKED_UP" || task.status === "CONFIRMING",
    now,
  });

  /* ---------- 确认取物的时间窗 ----------
     接单人可以提前接单，但「确认取物」必须等到可取时间；
     到截止时间仍未取物 → 不能再点；已经取物的单不受截止时间影响。 */
  const pickedUp = !!acc?.pickedUpAt;
  const pickupOpenAt = parseStamp(task.availableFrom);
  const pickupCloseAt = parseStamp(task.deadline);
  const pickupOpenText = task.availableFrom ? task.availableFrom.slice(11, 16) : "";
  const tooEarly =
    !!nowTick && !!pickupOpenAt && nowTick.getTime() < pickupOpenAt.getTime();
  const tooLate =
    !!nowTick &&
    !!pickupCloseAt &&
    nowTick.getTime() >= pickupCloseAt.getTime();
  const canPickup = isAcceptor && task.status === "ACCEPTED" && !!nowTick && !pickedUp && !tooEarly && !tooLate;
  const pickupHint = pickedUp
    ? ""
    : tooEarly
      ? `${pickupOpenText || "可取时间"} 后可确认取物`
      : tooLate
        ? "已超过截止时间，无法再确认取物"
        : "";
  const acceptorConfirmed = !!acc?.acceptorConfirmedAt;
  const publisherConfirmed = !!acc?.publisherConfirmedAt;
  const beforePickup = !!activeAcc && task.status === "ACCEPTED" && !expired && !pickedUp;
  const canPublisherCancelUnaccepted =
    isPublisher && !activeAcc && task.status === "OPEN" && !expired;
  const canDeliver = isAcceptor && task.status === "PICKED_UP" && pickedUp && !acceptorConfirmed;
  const canAcceptorConfirm = canDeliver && !!activeAcc?.hasDeliveryEvidence;
  const canAcceptorWithdraw = isAcceptor && beforePickup;
  const canPublisherRelease = isPublisher && beforePickup;
  const canPublisherCancel = canPublisherRelease;
  const canPublisherConfirm =
    isPublisher && !!activeAcc && task.status === "CONFIRMING" && acceptorConfirmed && !publisherConfirmed;
  const acceptorState = acc
    ? endType
      ? END_TYPE_LABEL[endType] || "已结束"
      : acceptorConfirmed
        ? "已确认送达，等待发布人确认"
        : pickedUp
          ? "已取物，等待送达"
          : "已接单，等待取物"
    : "";

  /* ---------- 操作 ---------- */

  const onAccept = async () => {
    if (!user || !myId) {
      setNotice({ kind: "err", text: "请先登录后再接单" });
      return;
    }
    if (myId === task.publisherId) {
      setNotice({ kind: "err", text: "不能接自己发布的委托" });
      return;
    }
    if (!canAccept) {
      setNotice({ kind: "err", text: "这一单当前不可接单" });
      return;
    }
    const res = await acceptTask(task.id, myId);
    setNotice(
      res.ok
        ? { kind: "ok", text: "接单成功，这一单已经锁定给你" }
        : { kind: "err", text: res.error },
    );
  };

  /* 发布人取消接单人的接单 */
  const onRelease = async () => {
    if (!myId) {
      setNotice({ kind: "err", text: "请先登录" });
      return;
    }
    const res = await releaseAcceptor(task.id, myId);
    setNotice(
      res.ok
        ? { kind: "ok", text: "已取消该接单人的接单，这一单重新变成未接单" }
        : { kind: "err", text: res.error },
    );
  };

  /* 接单人主动退出接单 */
  const onWithdraw = async () => {
    if (!myId) {
      setNotice({ kind: "err", text: "请先登录" });
      return;
    }
    const res = await withdrawAcceptance(task.id, myId);
    setNotice(
      res.ok
        ? { kind: "ok", text: "已退出接单，这一单重新变成未接单，信誉分 −5" }
        : { kind: "err", text: res.error },
    );
  };

  /* 发布人取消委托（含尚未接单与接单后尚未取物） */
  const onCancelTask = async () => {
    if (!myId) {
      setNotice({ kind: "err", text: "请先登录" });
      return;
    }
    const res = await cancelTask(task.id, myId);
    setNotice(
      res.ok
        ? {
            kind: "ok",
            text: activeAcc
              ? "已取消该委托，本次接单结束，信誉分 −5"
              : "已取消该委托，未接单取消不扣信誉分",
          }
        : { kind: "err", text: res.error },
    );
  };

  /* 上传凭证（真实图片） */
  const onEvidence = async (stage: "PICKUP" | "DELIVERY", photo?: { dataUrl: string; name: string }) => {
    /* 时间窗校验：未到可取时间 / 已过截止时间不能确认取物；未取物不能确认送达 */
    if (stage === "PICKUP" && !canPickup) {
      setNotice({ kind: "err", text: pickupHint || "现在还不能确认取物" });
      return;
    }
    if (stage === "DELIVERY" && !canDeliver) {
      setNotice({ kind: "err", text: "请先确认取物，再上传送达凭证" });
      return;
    }
    const res = await uploadEvidence(task.id, stage, photo);
    setNotice(
      res.ok
        ? { kind: "ok", text: stage === "PICKUP" ? "取物凭证已上传" : "送达凭证已上传" }
        : { kind: "err", text: res.error },
    );
    if (res.ok) setUploadStage(null);
  };

  /* 接单人确认送达 */
  const onConfirm = async () => {
    if (!canAcceptorConfirm) {
      setNotice({ kind: "err", text: "请先确认取物，再确认送达" });
      return;
    }
    const res = await confirmDelivery(task.id, "acceptor");
    setNotice(
      res.ok
        ? { kind: "ok", text: "已确认送达，等待发布人确认收款" }
        : { kind: "err", text: res.error },
    );
  };

  /* 发布人确认收到（收款确认） */
  const onConfirmReceived = async () => {
    const res = await confirmDelivery(task.id, "publisher");
    setNotice(
      res.ok
        ? { kind: "ok", text: "已确认收到，接单人的收益与信誉分已更新" }
        : { kind: "err", text: res.error },
    );
  };

  const timeline = acc
    ? [
        { label: FLOW[0], detail: `${acc.acceptedAt} · ${acc.acceptorId} 接单` },
        { label: FLOW[1], detail: "等待取物凭证" },
        {
          label: FLOW[2],
          detail: acc.pickedUpAt ? `${acc.pickedUpAt} · 取物凭证已上传` : "尚未取物",
        },
        { label: FLOW[3], detail: "等待送达凭证" },
        {
          label: FLOW[4],
          detail: acc.evidence.length
            ? `${acc.evidence.length} 份凭证 · ${acc.evidence.map((e) => e.stage).join(" / ")}`
            : "暂无凭证",
        },
        {
          label: FLOW[5],
          detail: acc.publisherConfirmedAt
            ? `${acc.publisherConfirmedAt} · 发布人已确认收款`
            : acc.acceptorConfirmedAt
              ? `${acc.acceptorConfirmedAt} · 接单人已确认送达`
              : "等待发布人确认收款",
        },
      ]
    : FLOW.map((f) => ({ label: f, detail: "等待接单" }));

  return (
    <div className="m-shell">
      {/* 顶部栏 —— 白底，返回键始终可用 */}
      <header className="m-topbar">
        <div className="m-topbar-in">
          <button
            type="button"
            onClick={goBack}
            className="m-icon-btn"
            aria-label="返回"
          >
            <IBack />
          </button>
          <div className="m-topbar-title">订单详情</div>
          {/* 消息铃铛 —— 带未读角标 */}
          <div className="ml-auto">
            <NotificationCenter mini bellClassName="h-9 w-9 text-[#242424]" />
          </div>
          {/* 始终可用的「回首页」入口：
              直接访问链接时 history 里没有上一页，返回键会失效，
              所以额外提供首页图标按钮。 */}
          <button
            type="button"
            onClick={() => router.push("/mobile")}
            className="m-icon-btn"
            aria-label="返回首页"
          >
            <IHome size={21} />
          </button>
        </div>
      </header>

      {/* ============ 顶部：报酬 + 状态（外卖式层级） ============ */}
      <div className="m-hero">
        <div className="mx-auto max-w-[520px] px-4 pb-6 pt-3">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-white/70">{task.code}</span>
            <span className="m-tag !bg-white/20 !text-white">{ORDER_STATE_LABEL[state]}</span>
            <CampusTag mini campus={task.campus} />
            {expired && state !== "COMPLETED" && (
              <span className="m-tag !bg-white/20 !text-white">已过截止时间</span>
            )}
          </div>

          <h1 className="mt-2 text-[18px] font-semibold leading-snug text-white">{task.title}</h1>

          <div className="mt-3 flex items-end justify-between gap-3">
            <div>
              <div className="text-[11.5px] text-white/70">委托报酬</div>
              <div className="mt-0.5 flex items-baseline leading-none text-white">
                <span className="text-[17px] font-semibold">¥</span>
                <span className="text-[32px] font-bold">{totalReward}</span>
              </div>
              <div className="mt-1 text-[11px] text-white/65">
                {topUp && topUp.total > 0 ? `¥${topUp.total} 含追加` : "平台不代收"}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11.5px] text-white/70">截止送达</div>
              <div className="mt-1 text-[13px] text-white">{task.deadline}</div>
            </div>
          </div>
        </div>
      </div>

      {/* 底部固定操作栏会盖住内容，所以内容区留出足够的底部空间 */}
      <div className="mx-auto max-w-[520px] pb-[136px]">
        {/* 状态提示条 */}
        {state === "TIMEOUT_UNACCEPTED" && (
          <div className="m-section !mt-3 px-4 py-3">
            <div className="text-[12.5px] font-medium text-[#ae112a]">超时未接单</div>
            <div className="mt-1 text-[11.5px] leading-relaxed text-[#999]">
              这一单已经超过截止时间且始终没有人接单，已自动结束。发布人可以重新发布。
            </div>
          </div>
        )}
        {state === "TIMEOUT_INCOMPLETE" && (
          <div className="m-section !mt-3 px-4 py-3">
            <div className="text-[12.5px] font-medium text-[#ae112a]">超时未完成</div>
            <div className="mt-1 text-[11.5px] leading-relaxed text-[#999]">
              接单人超过截止时间仍未完成交付，已按超时自动结束。
            </div>
          </div>
        )}
        {state === "EXPIRED_UNACCEPTED" && (
          <div className="m-section !mt-3 px-4 py-3">
            <div className="text-[12.5px] font-medium text-[#ae112a]">到期无人接单</div>
            <div className="mt-1 text-[11.5px] leading-relaxed text-[#999]">
              这一单到期时无人接单，已自动结束。若之前有人接单后又撤回或被撤销、之后无人再接，也同样归入此类。发布人可以重新发布。
            </div>
          </div>
        )}
        {state === "EXPIRED_NOT_PICKED_UP" && (
          <div className="m-section !mt-3 px-4 py-3">
            <div className="text-[12.5px] font-medium text-[#ae112a]">已接单，超时未取物</div>
            <div className="mt-1 text-[11.5px] leading-relaxed text-[#999]">
              接单人已在截止时间前接单，但超过截止时间仍未确认取物，委托已自动结束。
            </div>
          </div>
        )}
        {state === "EXPIRED_UNKNOWN" && (
          <div className="m-section !mt-3 px-4 py-3">
            <div className="text-[12.5px] font-medium text-[#ae112a]">超时结束</div>
            <div className="mt-1 text-[11.5px] leading-relaxed text-[#999]">
              这一单已超过截止时间并自动结束。
            </div>
          </div>
        )}

        {/* ============ 路线：取件 → 送达 ============ */}
        <div className="m-section !mt-3">
          <div className="px-4 py-3.5">
            {/* 取件 */}
            <div className="flex gap-3">
              <span className="flex h-[22px] w-[22px] flex-shrink-0 items-center justify-center rounded-full bg-[#242424] text-[11px] font-medium text-white">
                取
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium">{pickup?.name ?? "—"}</div>
                {pickup && (
                  <div className="mt-0.5 text-[11.5px] text-[#aaa]">{pickup.type}</div>
                )}
                {task.pickupDetail && (
                  <div className="mt-1 text-[12px] text-[#777]">{task.pickupDetail}</div>
                )}
              </div>
            </div>

            {/* 连接线 */}
            <div className="ml-[10px] flex items-center gap-1.5 py-1.5 pl-0.5">
              <span className="h-[22px] w-[2px] rounded-full bg-[#e5e5e5]" />
              <span className="text-[11px] text-[#bbb]">一段校园路</span>
            </div>

            {/* 送达 */}
            <div className="flex gap-3">
              <span className="flex h-[22px] w-[22px] flex-shrink-0 items-center justify-center rounded-full bg-[#ae112a] text-[11px] font-medium text-white">
                送
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium">{delivery?.name ?? "—"}</div>
                {delivery && (
                  <div className="mt-0.5 text-[11.5px] text-[#aaa]">{delivery.type}</div>
                )}
                {task.deliveryDetail && (
                  <div className="mt-1 text-[12px] text-[#777]">{task.deliveryDetail}</div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 联系方式交换 —— 放在路线与地图之间，减少手机端滚动距离 */}
        {myId && acc && (
          <div className="px-4 pt-3">
            <ContactExchange
              taskId={task.id}
              requesterId={myId}
              targetId={acc.acceptorId === myId ? task.publisherId : acc.acceptorId}
              targetName={
                acc.acceptorId === myId
                  ? getStudent(task.publisherId)?.name
                  : getStudent(acc.acceptorId)?.name
              }
              compact
              onNotice={(kind, text) => setNotice({ kind, text })}
            />
          </div>
        )}

        {/* 我需要处理的联系方式申请 */}
        {myId && (
          <div className="px-4 pt-3">
            <ContactRequestInbox
              requesterId={myId}
              compact
              mini
              onNotice={(kind, text) => setNotice({ kind, text })}
            />
          </div>
        )}

        {/* 地图 —— 可双指缩放、单指拖动；手势不会带动页面上下滚动 */}
        <div className="m-section !mt-3 !p-0">
          <div className="aspect-[1000/700] w-full">
            <CampusMap
              campus={task.campus ?? "zhongguancun"}
              pickupId={task.pickupId}
              deliveryId={task.deliveryId}
              showRoute
              plain
              touch
              mini
            />
          </div>
          <div className="px-4 py-2.5 text-[11px] leading-relaxed text-[#999]">
            双指捏合可放大缩小，单指拖动可移动地图；地图上的操作不会影响页面上下翻动。
          </div>
        </div>

        {/* 物品清单 */}
        <MSection title="物品清单" extra={`${task.items.length} 件`}>
          {task.items.map((it, i) => (
            <div key={it.id} className="m-row !min-h-0">
              <span className="flex h-[48px] w-[48px] flex-shrink-0 items-center justify-center rounded-[8px] bg-[#f6f6f6] text-[11px] text-[#bbb]">
                无图
              </span>
              <span className="m-row-main">
                <span className="m-row-title block">
                  <span className="mr-1.5 text-[11px] text-[#aaa]">#{i + 1}</span>
                  {it.name}
                  {it.count > 1 && <span className="ml-1 text-[#aaa]">×{it.count}</span>}
                </span>
                <span className="mt-1 flex flex-wrap gap-1">
                  <span className="m-tag m-tag-gray">{it.category}</span>
                  {it.tags.map((tg, ti) => (
                    <span key={`${tg}-${ti}`} className="m-tag m-tag-red">
                      {tg}
                    </span>
                  ))}
                </span>
              </span>
            </div>
          ))}
        </MSection>

        {/* 订单事件 */}
        <MSection title="订单事件">
          <div className="px-4 py-2">
            {timeline.map((t, i) => {
              const done = i < realStep;
              const current = i === realStep;
              return (
                <div key={t.label} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span
                      className={`mt-1 h-[10px] w-[10px] flex-shrink-0 rounded-full border-2 ${
                        done
                          ? "border-[#269b68] bg-[#269b68]"
                          : current
                            ? "border-[#ae112a] bg-[#ae112a]"
                            : "border-[#ddd] bg-white"
                      }`}
                    />
                    {i < timeline.length - 1 && (
                      <span className={`w-[2px] flex-1 ${done ? "bg-[#269b68]" : "bg-[#eee]"}`} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 pb-4">
                    <div
                      className={`text-[13.5px] font-medium ${
                        done ? "text-[#242424]" : current ? "text-[#ae112a]" : "text-[#bbb]"
                      }`}
                    >
                      {t.label}
                    </div>
                    {(done || current) && (
                      <div className="mt-0.5 text-[11.5px] text-[#999]">{t.detail}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </MSection>

        {/* 交付凭证 */}
        <MSection title="交付凭证" extra={acc ? `${acc.evidence.length} 份` : undefined}>
          <div id="evidence" className="scroll-mt-20" />
          {acc && acc.evidence.length > 0 ? (
            <>
              {acc.evidence.map((e, i) => (
                <div key={i} className="m-row !min-h-0">
                  {isRealPhoto(e.path) ? (
                    // 用户上传的真实照片
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={e.path}
                      alt={e.caption}
                      className="h-[52px] w-[52px] flex-shrink-0 rounded-[8px] object-cover"
                    />
                  ) : (
                    <span className="flex h-[28px] w-[28px] flex-shrink-0 items-center justify-center rounded-full bg-[#eaf7f1] text-[#269b68]">
                      <ICheck size={15} />
                    </span>
                  )}
                  <span className="m-row-main">
                    <span className="m-row-title block">
                      {e.stage === "PICKUP" ? "取物凭证" : "送达凭证"}
                    </span>
                    <span className="m-row-sub block">{e.caption}</span>
                  </span>
                  <ICamera size={18} className="flex-shrink-0 text-[#ccc]" />
                </div>
              ))}
              {acc.endedAt && (
                <div className="m-row !min-h-0">
                  <span className="m-row-icon">
                    <IClock size={15} />
                  </span>
                  <span className="m-row-main">
                    <span className="m-row-title block">结束时间</span>
                    <span className="m-row-sub block">{acc.endedAt}（服务器记录）</span>
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="m-empty !py-8">
              <div className="m-empty-sub">
                {acc ? "该接单尚无凭证记录" : "该委托尚未被接单"}
              </div>
            </div>
          )}

          {/* 接单人的凭证上传入口 —— 拍照或从相册 / 电脑选择 */}
          {isAcceptor && !acc?.endType && (
            <div className="border-t border-[#eee] px-4 py-3.5">
              <div className="text-[13px] font-medium text-[#242424]">上传凭证</div>
              <div className="mt-1 text-[11.5px] leading-relaxed text-[#999]">
                取物后拍一张，送达后再拍一张，双方都能看到。
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={!canPickup}
                  onClick={() => {
                    if (canPickup) setUploadStage(uploadStage === "PICKUP" ? null : "PICKUP");
                  }}
                  data-on={uploadStage === "PICKUP" ? "1" : "0"}
                  className={`m-chip ${canPickup ? "" : "opacity-40"}`}
                >
                  取物凭证
                </button>
                <button
                  type="button"
                  disabled={!canDeliver}
                  onClick={() => {
                    if (canDeliver) setUploadStage(uploadStage === "DELIVERY" ? null : "DELIVERY");
                  }}
                  data-on={uploadStage === "DELIVERY" ? "1" : "0"}
                  className={`m-chip ${canDeliver ? "" : "opacity-40"}`}
                >
                  送达凭证
                </button>
              </div>
              {pickupHint && !pickedUp && (
                <div className="mt-2 text-[11.5px] text-[#ae112a]">{pickupHint}</div>
              )}
              {!pickedUp && !pickupHint && (
                <div className="mt-2 text-[11.5px] text-[#999]">请先确认取物，再上传送达凭证。</div>
              )}

              {uploadStage && (
                <div className="mt-3">
                  <EvidenceUploader
                    variant="mobile"
                    label={uploadStage === "PICKUP" ? "取物凭证" : "送达凭证"}
                    onPick={(photo) => onEvidence(uploadStage, photo)}
                    hint="手机上可以直接拍照，也可以从相册里选；电脑上选一张图片即可。"
                  />
                </div>
              )}
            </div>
          )}
        </MSection>

        {/* 报酬记录 */}
        <MSection title="报酬记录">
          <div className="px-4 py-1">
            <KV k="委托报酬" v={`¥${task.reward}`} strong />
            {topUp && topUp.total > 0 && (
              <KV k="追加报酬 TOPUP" v={`+¥${topUp.total}`} />
            )}
            <KV k="报酬总额" v={`¥${totalReward}`} strong />
            <KV k="发布人" v={`${publisher?.name ?? "—"}（${task.publisherId}）`} />
            {acc ? (
              <>
                <KV
                  k="接单人"
                  v={`${acc.acceptorId} · ${endType ? END_TYPE_LABEL[endType] : "进行中"}`}
                />
                <KV
                  k="收益状态"
                  v={
                    endType === "COMPLETED"
                      ? `¥${totalReward} 已计入接单人累计接单报酬`
                      : endType === "TIMEOUT"
                        ? "超时未完成 —— 不计入接单人累计接单报酬"
                        : acc.acceptorConfirmedAt
                          ? "等待发布人确认收款"
                          : `¥${totalReward} 进行中`
                  }
                />
                {/* 接单人的公开信息 —— 信誉分可见，联系方式隐藏 */}
                {(() => {
                  const p = getPublicProfile(acc.acceptorId);
                  if (!p) return null;
                  return (
                    <div className="border-b border-[#f2f2f2] py-2.5">
                      <div className="text-[12.5px] text-[#999]">接单人公开档案</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#555]">
                        <span>{p.name}</span>
                        <span className="text-[#aaa]">{p.id}</span>
                        <span className="text-[#269b68]">信誉分 {p.score}</span>
                        <span className="text-[#aaa]">完成 {p.completedCount} 单</span>
                        <span className="text-[#aaa]">接单 {p.acceptedCount} 单</span>
                      </div>
                    </div>
                  );
                })()}
              </>
            ) : (
              <KV k="接单后锁定的报酬" v={`¥${totalReward}`} />
            )}
          </div>

          <div className="border-t border-[#eee] px-4 py-2.5 text-[11.5px] leading-relaxed text-[#999]">
            平台不代收报酬 —— 双方自行线下转账，平台只统计并展示接单人的累计接单报酬。
          </div>

          {/* 评价 —— 只有发布人可以评价接单人，评价联动信誉分 */}
          {(review || isPublisher) && acc && (
            <div className="border-t border-[#eee] px-4 py-3">
              <ReviewComposer
                variant="mobile"
                task={task}
                publisherId={task.publisherId}
                myId={myId}
                acceptorId={acc.acceptorId}
                reviewed={!!review}
                existing={
                  review
                    ? {
                        rating: review.rating,
                        content: review.content,
                        createdAt: review.createdAt,
                      }
                    : dbReview
                      ? {
                          rating: dbReview.rating,
                          content: dbReview.content,
                          createdAt: dbReview.createdAt,
                        }
                      : null
                }
              />
            </div>
          )}
        </MSection>

        {/* 发布人追加报酬 */}
        {isPublisher && (
          <div className="px-4 pt-3">
            <RewardTopUp
              taskId={task.id}
              publisherId={task.publisherId}
              currentReward={task.reward}
              accepted={!!acc}
              compact
            />
          </div>
        )}

        {/* 发起申诉 —— 登录后即可提交 */}
        {user && myId && participated && (
          <div className="px-4 pt-3">
            <AppealComposer
              userId={myId}
              taskId={task.id}
              compact
              onSubmitted={() =>
                setNotice({ kind: "ok", text: "申诉已提交，等待管理员核实处理" })
              }
            />
          </div>
        )}

        {/* 履约操作 —— 放在固定操作栏上方，避免被遮挡 */}
        {acc && (
          <div className="mx-auto max-w-[520px] px-4 pb-4">
            {notice && (
              <div
                className={`mb-3 rounded-[8px] px-3 py-2.5 text-[12.5px] leading-relaxed ${
                  notice.kind === "ok" ? "bg-[#eaf7f1] text-[#269b68]" : "bg-[#f9eaed] text-[#ae112a]"
                }`}
              >
                {notice.text}
              </div>
            )}
            <div className="m-card m-card-pad">
              <div className="text-[13.5px] font-medium">
                {isPublisher
                  ? "接单情况"
                  : acc.acceptorId === myId
                    ? "履约操作"
                    : "这一单已被接走"}
              </div>
              <div className="mt-1 text-[11.5px] text-[#999]">
                接单人 {acc.acceptorId} · {endType ? END_TYPE_LABEL[endType] : "进行中"}
              </div>

              {isAcceptor ? (
                !endType && (
                  <div className="mt-3 space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!canPickup}
                        onClick={() => {
                          if (canPickup) setUploadStage(uploadStage === "PICKUP" ? null : "PICKUP");
                        }}
                        data-on={uploadStage === "PICKUP" ? "1" : "0"}
                        className={`m-chip ${canPickup ? "" : "opacity-40"}`}
                      >
                        取物凭证
                      </button>
                      <button
                        type="button"
                        disabled={!canDeliver}
                        onClick={() => {
                          if (canDeliver) setUploadStage(uploadStage === "DELIVERY" ? null : "DELIVERY");
                        }}
                        data-on={uploadStage === "DELIVERY" ? "1" : "0"}
                        className={`m-chip ${canDeliver ? "" : "opacity-40"}`}
                      >
                        送达凭证
                      </button>
                    </div>
                    {pickupHint && !pickedUp && (
                      <div className="text-[11.5px] text-[#ae112a]">{pickupHint}</div>
                    )}

                    {uploadStage && (
                      <EvidenceUploader
                        variant="mobile"
                        label={uploadStage === "PICKUP" ? "取物凭证" : "送达凭证"}
                        onPick={(photo) => onEvidence(uploadStage, photo)}
                        hint="手机上可以直接拍照，也可以从相册里选；电脑上选一张图片即可。"
                      />
                    )}

                    {!acceptorConfirmed && (
                      <button
                        type="button"
                        onClick={onConfirm}
                        disabled={!canAcceptorConfirm}
                        className={`m-btn m-btn-block ${
                          canAcceptorConfirm ? "m-btn-red" : "m-btn-ghost opacity-50"
                        }`}
                      >
                        确认送达，等待发布人确认
                      </button>
                    )}
                    {!pickedUp && (
                      <div className="text-[11.5px] text-[#999]">请先确认取物，再确认送达。</div>
                    )}
                    {acceptorConfirmed && !endType && (
                      <div className="text-[11.5px] text-[#999]">已确认送达，等待发布人确认收货。</div>
                    )}
                  </div>
                )
              ) : isPublisher ? (
                <>
                  {!endType && (canPublisherRelease || canPublisherConfirm) && (
                    <div className="mt-3 space-y-2">
                      {canPublisherRelease && (
                        <button
                          type="button"
                          onClick={onRelease}
                          className="m-btn m-btn-red-soft m-btn-block"
                        >
                          取消该接单人的接单 · 释放为未接单
                        </button>
                      )}
                      {canPublisherConfirm && (
                        <button
                          type="button"
                          onClick={onConfirmReceived}
                          className="m-btn m-btn-red m-btn-block"
                        >
                          确认已收到 · 更新收益与信誉分
                        </button>
                      )}
                    </div>
                  )}
                  {canPublisherConfirm && (
                    <div className="mt-2 text-[11.5px] leading-relaxed text-[#999]">
                      接单人已确认送达。你确认收到之后，接单人的累计接单报酬与信誉分才会增加。
                    </div>
                  )}
                  {pickedUp && !acceptorConfirmed && !endType && (
                    <div className="mt-2 text-[11.5px] leading-relaxed text-[#999]">
                      接单人已取物，等待送达确认；取物后不能再取消接单或委托。
                    </div>
                  )}
                </>
              ) : (
                <div className="mt-2 text-[11.5px] leading-relaxed text-[#999]">
                  一单至多一位接单人，无法重复接单。
                </div>
              )}
            </div>
          </div>
        )}

        {!acc && notice && (
          <div className="mx-auto max-w-[520px] px-4 pb-4">
            <div
              className={`rounded-[8px] px-3 py-2.5 text-[12.5px] leading-relaxed ${
                notice.kind === "ok" ? "bg-[#eaf7f1] text-[#269b68]" : "bg-[#f9eaed] text-[#ae112a]"
              }`}
            >
              {notice.text}
            </div>
          </div>
        )}
      </div>

      {/* 底部操作栏（固定） */}
      <div className="m-actionbar">
        <div className="m-actionbar-in">
          <Link href={participated ? `/mobile/appeal?taskId=${task.id}` : "/mobile/appeal"} className="m-btn m-btn-ghost flex-1">
            申诉 / 记录
          </Link>
          {!activeAcc ? (
            isPublisher ? (
              canPublisherCancelUnaccepted ? (
                <>
                  <Link
                    href={`/mobile/publish?edit=${task.id}`}
                    className="m-btn m-btn-red-soft flex-1"
                  >
                    修改委托
                  </Link>
                  <button
                    type="button"
                    onClick={onCancelTask}
                    className="m-btn m-btn-ghost flex-1"
                  >
                    取消委托
                  </button>
                </>
              ) : (
                <span className="m-btn m-btn-ghost flex-1 pointer-events-none opacity-60">
                  {state === "UNACCEPTED" ? "等待接单人" : ORDER_STATE_LABEL[state]}
                </span>
              )
            ) : canAccept ? (
              <button type="button" onClick={onAccept} className="m-btn m-btn-red flex-1">
                我要接这一单
              </button>
            ) : (
              <span className="m-btn m-btn-ghost flex-1 pointer-events-none opacity-60">
                {expired ? "已超时" : "该单当前不可接单"}
              </span>
            )
          ) : isPublisher && acc ? (
            /* 发布人：确认收款 / 取消接单 */
            endType ? (
              <span className="m-btn m-btn-ghost flex-1 pointer-events-none">
                {endType === "COMPLETED" ? "已完成" : END_TYPE_LABEL[endType]}
              </span>
            ) : canPublisherConfirm ? (
              <button type="button" onClick={onConfirmReceived} className="m-btn m-btn-red flex-1">
                确认已收到
              </button>
            ) : canPublisherRelease ? (
              <>
                <button
                  type="button"
                  onClick={onRelease}
                  className="m-btn m-btn-red-soft flex-1"
                >
                  取消接单 · 释放
                </button>
                {canPublisherCancel && (
                  <button
                    type="button"
                    onClick={onCancelTask}
                    className="m-btn m-btn-ghost flex-1"
                  >
                    取消委托
                  </button>
                )}
              </>
            ) : (
              <span className="m-btn m-btn-ghost flex-1 pointer-events-none opacity-60">
                {acceptorState || "等待接单人送达"}
              </span>
            )
          ) : isAcceptor ? (
            endType ? (
              <span className="m-btn m-btn-ghost flex-1 pointer-events-none">
                {endType === "COMPLETED" ? "已完成" : END_TYPE_LABEL[endType]}
              </span>
            ) : canAcceptorConfirm ? (
              <button type="button" onClick={onConfirm} className="m-btn m-btn-red flex-1">
                确认送达
              </button>
            ) : canAcceptorWithdraw ? (
              <button type="button" onClick={onWithdraw} className="m-btn m-btn-ghost flex-1">
                退出接单
              </button>
            ) : (
              <span className="m-btn m-btn-ghost flex-1 pointer-events-none opacity-60">
                {acceptorConfirmed ? "等待发布人确认" : "请先上传送达凭证"}
              </span>
            )
          ) : (
            <Link href="#evidence" className="m-btn m-btn-red flex-1">
              查看凭证与收益
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- 状态展示 ---------- */

function AddrRow({
  badge,
  name,
  meta,
  detail,
}: {
  badge: string;
  name: string;
  meta?: { type: string; lon: number; lat: number };
  detail: string;
}) {
  return (
    <div className="flex gap-3 py-2">
      <span className="flex h-[22px] w-[22px] flex-shrink-0 items-center justify-center rounded-full bg-[#f9eaed] text-[11px] font-medium text-[#ae112a]">
        {badge}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-medium">{name}</div>
        {meta && (
          <div className="mt-0.5 text-[11.5px] text-[#aaa]">
            {meta.type} · {meta.lon.toFixed(4)}°E, {meta.lat.toFixed(4)}°N
          </div>
        )}
        {detail && <div className="mt-1 text-[12px] text-[#777]">{detail}</div>}
      </div>
    </div>
  );
}

function KV({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[#f2f2f2] py-2.5 last:border-0">
      <span className="flex-shrink-0 text-[12.5px] text-[#999]">{k}</span>
      <span
        className={`text-right text-[13px] ${strong ? "font-semibold text-[#ae112a]" : "text-[#444]"}`}
      >
        {v}
      </span>
    </div>
  );
}
