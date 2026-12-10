"use client";

import { useTaskData } from "@/lib/backend-data";

import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import { CampusMap } from "@/components/CampusMap";
import { CampusTag } from "@/components/CampusTag";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { Tag, Stamp } from "@/components/ui";
import {
  ACCEPTANCES,
  getLocation,
  getStudent,
  getPublicProfile,
  getReview,
  END_TYPE_LABEL,
  orderStateOf,
  orderStateTone,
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
import { AppealComposer } from "@/components/AppealComposer";
import { ReviewComposer } from "@/components/ReviewComposer";
import { RewardTopUp } from "@/components/RewardTopUp";
import { ContactExchange, ContactRequestInbox } from "@/components/ContactExchange";
import { EvidenceUploader, isRealPhoto } from "@/components/EvidenceUploader";
import { useNow, useNowTick } from "@/lib/use-now";

const FLOW = ["已接单", "前往取物", "已取物", "前往送达", "已上传凭证", "确认完成"];

/** 由 TaskAcceptance 的时间戳推导当前进度 */
function stepOf(a: (typeof ACCEPTANCES)[number]): number {
  if (a.publisherConfirmedAt || a.acceptorConfirmedAt) return 5;
  if (a.endedAt) return 4;
  if (a.pickedUpAt) return 3;
  if (a.acceptedAt) return 1;
  return 0;
}

export function OrderDetail({ task: initialTask }: { task: RelayTask }) {
  const task = useTaskData(initialTask);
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

  /* 参与业务的用户主码（管理员用自己关联的用户账户） */
  const myId = account?.studentId ?? null;

  // 该委托的真实接单记录（TaskAcceptance）+ 本次演示中新增的接单
  const dbAcc = ACCEPTANCES.find((a) => a.taskId === task.id);
  /* 当前接单记录 —— 已被发布人释放的单不再算有接单人 */
  const acc = currentAcceptanceOf(task.id);
  /* 有效结束类型 —— 合并数据库快照与系统判定出的超时结论 */
  const endType = acc ? effectiveEndTypeOf(task.id, acc.endType ?? "") : "";
  /* 已经结束的接单（完成 / 撤回 / 超时）不再锁定这一单 */
  const activeAcc = acc && !endType && acc.id === task.activeAcceptanceId ? acc : null;
  const realStep = acc ? stepOf(acc as (typeof ACCEPTANCES)[number]) : 0;
  const publisher = getStudent(task.publisherId);
  const review = reviewOf(task.id);
  const dbReview = dbAcc ? getReview(dbAcc.id) : undefined;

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
    if (res.ok) {
      setNotice({ kind: "ok", text: "接单成功，这一单已经锁定给你" });
    } else {
      setNotice({ kind: "err", text: res.error });
    }
  };

  /* 发布人取消接单人的接单 —— 释放成未接单 */
  const onRelease = async () => {
    if (!myId) {
      setNotice({ kind: "err", text: "请先登录" });
      return;
    }
    const res = await releaseAcceptor(task.id, myId);
    setNotice(
      res.ok
        ? { kind: "ok", text: "已取消该接单人的接单，这一单重新变成未接单状态" }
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
        ? { kind: "ok", text: "已退出接单，这一单重新变成未接单状态，信誉分 −5" }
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
    setNotice(res.ok ? { kind: "ok", text: "已确认送达，等待发布人确认收款" } : { kind: "err", text: res.error });
  };

  /* 发布人确认收到（收款确认） */
  const onConfirmReceived = async () => {
    const res = await confirmDelivery(task.id, "publisher");
    setNotice(
      res.ok
        ? { kind: "ok", text: "已确认收到，接单人的累计接单报酬与信誉分已更新" }
        : { kind: "err", text: res.error },
    );
  };

  // 事件时间线：用真实时间戳
  const timeline: { label: string; detail: string }[] = acc
    ? [
        { label: "已接单", detail: `${acc.acceptedAt} · ${acc.acceptorId} 接单` },
        { label: "前往取物", detail: "等待取物凭证" },
        {
          label: "已取物",
          detail: acc.pickedUpAt ? `${acc.pickedUpAt} · 取物凭证已上传` : "尚未取物",
        },
        { label: "前往送达", detail: "等待送达凭证" },
        {
          label: "已上传凭证",
          detail: acc.evidence.length
            ? `${acc.evidence.length} 份凭证 · ${acc.evidence.map((e) => e.stage).join(" / ")}`
            : "暂无凭证",
        },
        {
          label: "确认完成",
          detail: acc.publisherConfirmedAt
            ? `${acc.publisherConfirmedAt} · 发布人已确认`
            : acc.acceptorConfirmedAt
              ? `${acc.acceptorConfirmedAt} · 接单人已确认`
              : "等待发布人确认",
        },
      ]
    : FLOW.map((f) => ({ label: f, detail: "等待接单" }));

  return (
    <main className="min-h-svh bg-paper pt-16">
      <Nav />
      <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-5 border-b border-line pb-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono-ui text-[11px] tracking-[0.12em] text-ink-3 sm:tracking-[0.2em]">{task.code}</span>
              <Tag tone={orderStateTone(state)}>
                {ORDER_STATE_LABEL[state]}
              </Tag>
              <CampusTag campus={task.campus} />
            </div>
            <h1 className="mt-2.5 font-display text-[clamp(1.7rem,3.4vw,2.6rem)] leading-tight">
              {task.title}
            </h1>
          </div>

          <div className="flex w-full items-end justify-between gap-4 sm:w-auto sm:gap-6">
            <div className="text-right">
              <div className="font-mono-ui text-[10px] uppercase tracking-[0.12em] text-ink-3 sm:text-[9.5px] sm:tracking-[0.2em]">报酬</div>
              <div className="font-display text-[clamp(28px,9vw,40px)] leading-none text-brick">¥{totalReward}</div>
              {topUp && topUp.total > 0 && (
                <div className="mt-1 font-mono-ui text-[9.5px] text-ink-3">
                  含追加 ¥{topUp.total}
                </div>
              )}
            </div>
            <div className="text-right">
              <div className="font-mono-ui text-[10px] uppercase tracking-[0.12em] text-ink-3 sm:text-[9.5px] sm:tracking-[0.2em]">截止</div>
              <div className="font-mono-ui text-[14px] text-ink sm:text-[15px]">{task.deadline}</div>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-5">
            <div className="relative h-[240px] overflow-hidden border border-ink/15 sm:h-[340px]">
              <CampusMap campus={task.campus ?? "zhongguancun"} pickupId={task.pickupId} deliveryId={task.deliveryId} showRoute />
              <div className="pointer-events-none absolute left-3 top-3 max-w-[calc(100%-1.5rem)] truncate bg-ink/90 px-2.5 py-1 font-mono-ui text-[9.5px] uppercase tracking-[0.14em] text-paper">
                Route · {pickup?.name} → {delivery?.name}
              </div>
            </div>

            <div className="border border-ink/15 bg-paper">
              <div className="border-b border-line px-5 py-3.5">
                <span className="font-display text-[15px]">物品清单</span>
                <span className="ml-3 font-mono-ui text-[10px] text-ink-3">{task.items.length} 件</span>
              </div>
              <div className="divide-y divide-line">
                {task.items.map((it, i) => (
                  <div key={it.id} className="flex items-start gap-3 px-4 py-4 sm:gap-4 sm:px-5">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center border border-dashed border-ink/20 bg-paper-2/50 sm:h-16 sm:w-16">
                      <span className="font-mono-ui text-[9px] text-ink-3">无图</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="font-mono-ui text-[9.5px] text-ink-3">#{i + 1}</span>
                        <span className="min-w-0 font-sans text-[14px]">{it.name}</span>
                        <span className="font-mono-ui text-[11px] text-ink-3">×{it.count}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <Tag>{it.category}</Tag>
                        {it.tags.map((t, ti) => (
                          <Tag key={`${t}-${ti}`} tone="brick">{t}</Tag>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-ink/15 bg-paper p-5">
              <div className="font-display text-[15px]">订单事件</div>
              <div className="mt-5">
                {FLOW.map((f, i) => {
                  const done = i < realStep;
                  const current = i === realStep;
                  return (
                    <div key={f} className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <motion.span
                          initial={false}
                          animate={{ scale: current ? [1, 1.25, 1] : 1 }}
                          transition={{ duration: 1.6, repeat: current ? Infinity : 0 }}
                          className={`mt-0.5 h-3 w-3 shrink-0 rounded-full border-2 ${
                            done
                              ? "border-forest bg-forest"
                              : current
                                ? "border-brick bg-brick"
                                : "border-ink/20 bg-paper"
                          }`}
                        />
                        {i < FLOW.length - 1 && (
                          <span className={`w-px flex-1 ${done ? "bg-forest" : "bg-ink/12"}`} style={{ minHeight: 26 }} />
                        )}
                      </div>
                      <div className="flex-1 pb-4">
                        <div className={`font-sans text-[13px] ${done ? "text-ink" : current ? "text-brick" : "text-ink-3/55"}`}>
                          {f}
                        </div>
                        {(done || current) && (
                          <div className="mt-0.5 font-mono-ui text-[9.5px] text-ink-3">
                            {timeline[i]?.detail}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <div className="border border-ink/15 bg-paper p-5">
              <div className="font-mono-ui text-[9.5px] uppercase tracking-[0.2em] text-ink-3">Addresses</div>
              <div className="mt-4 space-y-4">
                <div className="flex gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brick text-[9px] text-paper">取</span>
                  <div>
                    <div className="font-display text-[15px]">{pickup?.name}</div>
                    <div className="mt-0.5 font-mono-ui text-[10px] text-ink-3">
                      {pickup?.type} · {pickup?.lon.toFixed(4)}°E, {pickup?.lat.toFixed(4)}°N
                    </div>
                    <div className="mt-1 font-sans text-[12px] text-ink-2">{task.pickupDetail}</div>
                  </div>
                </div>
                <div className="ml-[7px] h-4 border-l border-dashed border-ink/25" />
                <div className="flex gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-forest text-[9px] text-paper">送</span>
                  <div>
                    <div className="font-display text-[15px]">{delivery?.name}</div>
                    <div className="mt-0.5 font-mono-ui text-[10px] text-ink-3">
                      {delivery?.type} · {delivery?.lon.toFixed(4)}°E, {delivery?.lat.toFixed(4)}°N
                    </div>
                    <div className="mt-1 font-sans text-[12px] text-ink-2">{task.deliveryDetail}</div>
                  </div>
                </div>
              </div>
            </div>

            <div id="evidence" className="scroll-mt-24 border border-ink/15 bg-paper p-5">
              <div className="font-display text-[15px]">交付凭证</div>
              {acc && acc.evidence.length > 0 ? (
                <div className="mt-4 space-y-2">
                  {acc.evidence.map((e, i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center gap-2 border border-forest/30 bg-forest/6 px-3 py-2.5 sm:flex-nowrap sm:gap-3 sm:px-3.5 sm:py-3"
                    >
                      {isRealPhoto(e.path) ? (
                        // 用户上传的真实照片
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={e.path}
                          alt={e.caption}
                          className="h-[54px] w-[54px] shrink-0 object-cover"
                        />
                      ) : (
                        <svg width="26" height="26" viewBox="0 0 34 34" className="shrink-0">
                          <path
                            d="M7 17.5 L14 24 L27 10"
                            fill="none"
                            stroke="var(--color-forest)"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-sans text-[13px]">
                          {e.stage === "PICKUP" ? "取物凭证" : "送达凭证"}
                          <span className="mt-0.5 block font-mono-ui text-[9.5px] text-ink-3 sm:ml-2 sm:mt-0 sm:inline">
                            evidence_stage = {e.stage}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate font-mono-ui text-[9.5px] text-ink-3">
                          {e.caption}
                        </div>
                      </div>
                      <Stamp text={e.stage} color="var(--color-forest)" rot={-6} className="px-2 py-1 text-[9px] sm:px-3 sm:py-1.5 sm:text-[11px]" />
                    </div>
                  ))}
                  {acc.endedAt && (
                    <div className="mt-1 font-mono-ui text-[9.5px] text-ink-3">
                      结束时间 {acc.endedAt}（服务器记录）
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-4 border border-dashed border-ink/25 bg-paper-2/40 px-4 py-8 text-center">
                  <span className="font-sans text-[13px] text-ink-3">
                    {acc ? "该接单尚无凭证记录" : "该委托尚未被接单"}
                  </span>
                </div>
              )}

              {/* 接单人的凭证上传入口 —— 拍照或从相册 / 电脑选择 */}
              {isAcceptor && !acc?.endType && (
                <div className="mt-4 border-t border-line pt-4">
                  <div className="font-sans text-[13px] font-medium">上传凭证</div>
                  <p className="mt-1 font-sans text-[12px] leading-relaxed text-ink-3">
                    取物后拍一张，送达后再拍一张，双方都能看到。
                  </p>
                  <div className="mt-3 flex gap-2">
                    {(["PICKUP", "DELIVERY"] as const).map((st) => {
                      const disabled = st === "PICKUP" ? !canPickup : !canDeliver;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            if (!disabled) setUploadStage(uploadStage === st ? null : st);
                          }}
                          className={`min-h-[38px] border px-4 font-sans text-[12.5px] transition-colors ${
                            disabled
                              ? "cursor-not-allowed border-ink/10 text-ink-3/40"
                              : uploadStage === st
                                ? "border-brick bg-brick text-paper"
                                : "border-ink/25 text-ink hover:border-forest hover:text-forest"
                          }`}
                        >
                          {st === "PICKUP" ? "取物凭证" : "送达凭证"}
                        </button>
                      );
                    })}
                  </div>
                  {pickupHint && !pickedUp && (
                    <p className="mt-2 font-sans text-[11.5px] text-brick">{pickupHint}</p>
                  )}
                  {!pickedUp && !pickupHint && (
                    <p className="mt-2 font-sans text-[11.5px] text-ink-3">
                      请先确认取物，再上传送达凭证。
                    </p>
                  )}

                  {uploadStage && (
                    <div className="mt-3">
                      <EvidenceUploader
                        onPick={(photo) => onEvidence(uploadStage, photo)}
                        hint="手机上可以直接拍照，也可以从相册里选；电脑上选一张图片即可。"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="border border-ink/15 bg-paper p-4 sm:p-5">
              <div className="font-display text-[15px]">报酬记录</div>
              <div className="mt-3 space-y-2 font-mono-ui text-[11px]">
                <div className="flex justify-between gap-3">
                  <span className="text-ink-3">Task.reward 委托报酬</span>
                  <span className="shrink-0 text-ink-2">¥{task.reward}</span>
                </div>
                {topUp && topUp.total > 0 && (
                  <div className="flex justify-between gap-3">
                    <span className="text-ink-3">追加奖励 TOPUP</span>
                    <span className="shrink-0 text-ink-2">+¥{topUp.total}</span>
                  </div>
                )}
                <div className="flex justify-between gap-3 border-t border-line pt-2">
                  <span className="text-ink-3">报酬总额</span>
                  <span className="shrink-0 font-semibold text-brick">¥{totalReward}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-ink-3">发布人 {task.publisherId}</span>
                  <span className="shrink-0 text-ink-2">{publisher?.name ?? "—"}</span>
                </div>
                {acc ? (
                  <>
                    <div className="flex flex-col gap-0.5 border-t border-line pt-2 sm:flex-row sm:justify-between sm:gap-3">
                      <span className="min-w-0 text-ink-3">
                        接单人 {acc.acceptorId} · {endType ? END_TYPE_LABEL[endType] : "进行中"}
                      </span>
                      <span className="shrink-0 text-forest">
                        {endType === "COMPLETED" ? `¥${totalReward} 已计入收益` : `¥${totalReward} 进行中`}
                      </span>
                    </div>
                    {/* 接单人的公开信息 —— 信誉分可见，联系方式等隐私隐藏 */}
                    {(() => {
                      const p = getPublicProfile(acc.acceptorId);
                      if (!p) return null;
                      return (
                        <div className="border-t border-line pt-2">
                          <div className="font-mono-ui text-[9.5px] uppercase tracking-[0.16em] text-ink-3">
                            接单人公开档案
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-ui text-[11px] text-ink-2">
                            <span>{p.name}</span>
                            <span className="text-ink-3">{p.id}</span>
                            <span className={p.score >= 0 ? "text-forest" : "text-brick"}>
                              信誉分 {p.score}
                            </span>
                            <span className="text-ink-3">完成 {p.completedCount} 单</span>
                            <span className="text-ink-3">接单 {p.acceptedCount} 单</span>
                          </div>
                        </div>
                      );
                    })()}
                  </>
                ) : (
                  <div className="flex justify-between gap-3 border-t border-line pt-2">
                    <span className="text-ink-3">接单后金额锁定</span>
                    <span className="shrink-0 text-forest">¥{totalReward}</span>
                  </div>
                )}
              </div>

              {/* 评价 —— 只有发布人可以评价接单人，评价联动信誉分 */}
              {(review || isPublisher) && acc && (
                <div className="mt-4 border-t border-line pt-4">
                  <ReviewComposer
                    variant="desktop"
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
            </div>

            {/* 发布人追加报酬 */}
            {isPublisher && (
              <RewardTopUp
                taskId={task.id}
                publisherId={task.publisherId}
                currentReward={task.reward}
                accepted={!!acc}
              />
            )}

            {/* 联系方式交换 —— 隐私信息需要对方同意才解锁
                发布人与接单人是双向的：谁都可以向对方申请。 */}
            {myId && acc && (
              <ContactExchange
                taskId={task.id}
                requesterId={myId}
                targetId={acc.acceptorId === myId ? task.publisherId : acc.acceptorId}
                targetName={
                  acc.acceptorId === myId
                    ? getStudent(task.publisherId)?.name
                    : getStudent(acc.acceptorId)?.name
                }
                onNotice={(kind, text) => setNotice({ kind, text })}
              />
            )}

            {/* 我需要处理的联系方式申请 */}
            {myId && (
              <ContactRequestInbox
                requesterId={myId}
                onNotice={(kind, text) => setNotice({ kind, text })}
              />
            )}

            {/* 操作区 */}
            <div className="border border-ink/15 bg-paper p-4 sm:p-5">
              {notice && (
                <div
                  className={`mb-4 border px-3.5 py-2.5 font-sans text-[12.5px] ${
                    notice.kind === "ok"
                      ? "border-forest/35 bg-forest/8 text-forest"
                      : "border-brick/35 bg-brick/8 text-brick"
                  }`}
                >
                  {notice.text}
                </div>
              )}

              {canAccept ? (
                <>
                  <div className="font-display text-[15px]">我要接这一单</div>
                  <p className="mt-1.5 font-sans text-[12px] leading-relaxed text-ink-3">
                    接单后这一单会锁定给你，双方确认完成才结算，双方的收益都会记录在累计接单报酬里。
                  </p>
                  <button
                    type="button"
                    onClick={onAccept}
                    disabled={expired}
                    className="mt-4 flex min-h-[46px] w-full items-center justify-center bg-ink px-4 py-3 text-center font-sans text-[13px] text-paper transition-colors hover:bg-forest-deep disabled:opacity-40"
                  >
                    {expired ? "已超时，无法接单" : "我要接这一单"}
                  </button>
                  {expired && (
                    <p className="mt-2 font-sans text-[11.5px] leading-relaxed text-brick">
                      这一单已经超过截止时间，已按「超时未接单」自动结束。
                    </p>
                  )}
                </>
              ) : isPublisher && state === "UNACCEPTED" ? (
                <>
                  <div className="font-display text-[15px]">等待接单人</div>
                  <p className="mt-1.5 font-sans text-[12px] leading-relaxed text-ink-3">
                    这一单还没有人接单，发布后会对附近的接单用户可见。
                  </p>
                  {canPublisherCancelUnaccepted && (
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <Link
                        href={`/mobile/publish?edit=${task.id}`}
                        className="flex min-h-[44px] flex-1 items-center justify-center border border-brick/40 bg-brick/6 px-4 py-3 text-center font-sans text-[13px] text-brick transition-colors hover:bg-brick hover:text-paper"
                      >
                        修改委托
                      </Link>
                      <button
                        type="button"
                        onClick={onCancelTask}
                        className="flex min-h-[44px] flex-1 items-center justify-center border border-ink/25 px-4 py-3 text-center font-sans text-[13px] text-ink-3 transition-colors hover:border-brick hover:text-brick"
                      >
                        取消委托
                      </button>
                    </div>
                  )}
                </>
              ) : isPublisher && acc ? (
                /* 发布人视角：确认收款 / 取消接单 */
                <>
                  <div className="font-display text-[15px]">接单情况</div>
                  <p className="mt-1.5 font-sans text-[12px] leading-relaxed text-ink-3">
                    接单人 {acc.acceptorId} · {endType ? END_TYPE_LABEL[endType] : "进行中"}
                  </p>
                  {!endType && (canPublisherRelease || canPublisherConfirm) && (
                    <div className="mt-4 flex flex-col gap-2">
                      {canPublisherRelease && (
                        <button
                          type="button"
                          onClick={onRelease}
                          className="flex min-h-[46px] w-full items-center justify-center border border-brick/40 bg-brick/6 px-4 py-3 text-center font-sans text-[13px] text-brick transition-colors hover:bg-brick hover:text-paper"
                        >
                          取消该接单人的接单 · 释放为未接单
                        </button>
                      )}
                      {canPublisherConfirm && (
                        <button
                          type="button"
                          onClick={onConfirmReceived}
                          className="flex min-h-[46px] w-full items-center justify-center bg-forest px-4 py-3 text-center font-sans text-[13px] text-paper transition-colors hover:bg-forest-deep"
                        >
                          确认已收到 · 更新收益与信誉分
                        </button>
                      )}
                      {canPublisherCancel && (
                        <button
                          type="button"
                          onClick={onCancelTask}
                          className="flex min-h-[44px] w-full items-center justify-center border border-ink/25 px-4 py-3 text-center font-sans text-[12.5px] text-ink-3 transition-colors hover:border-brick hover:text-brick"
                        >
                          取消整个委托 · 接单结束，信誉分 −5
                        </button>
                      )}
                    </div>
                  )}
                  {canPublisherConfirm && (
                    <p className="mt-2 font-sans text-[11.5px] leading-relaxed text-ink-3">
                      接单人已确认送达。你确认收到之后，接单人的累计接单报酬与信誉分才会增加。
                    </p>
                  )}
                  {pickedUp && !acceptorConfirmed && !endType && (
                    <p className="mt-2 font-sans text-[11.5px] leading-relaxed text-ink-3">
                      接单人已取物，等待送达确认；取物后不能再取消接单或委托。
                    </p>
                  )}
                </>
              ) : isAcceptor ? (
                <>
                  <div className="font-display text-[15px]">履约操作</div>
                  <p className="mt-1.5 font-sans text-[12px] leading-relaxed text-ink-3">
                    接单人 {activeAcc?.acceptorId} · {endType ? END_TYPE_LABEL[endType] : "进行中"}
                  </p>

                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      disabled={!canPickup}
                      onClick={() => {
                        if (canPickup) setUploadStage(uploadStage === "PICKUP" ? null : "PICKUP");
                      }}
                      className={`flex min-h-[46px] flex-1 items-center justify-center border px-4 py-3 text-center font-sans text-[13px] transition-colors ${
                        !canPickup
                          ? "cursor-not-allowed border-ink/10 text-ink-3/40"
                          : uploadStage === "PICKUP"
                            ? "border-brick bg-brick text-paper"
                            : "border-ink/25 text-ink hover:border-forest hover:text-forest"
                      }`}
                    >
                      取物凭证
                    </button>
                    <button
                      type="button"
                      disabled={!canDeliver}
                      onClick={() => {
                        if (canDeliver) setUploadStage(uploadStage === "DELIVERY" ? null : "DELIVERY");
                      }}
                      className={`flex min-h-[46px] flex-1 items-center justify-center border px-4 py-3 text-center font-sans text-[13px] transition-colors ${
                        !canDeliver
                          ? "cursor-not-allowed border-ink/10 text-ink-3/40"
                          : uploadStage === "DELIVERY"
                            ? "border-brick bg-brick text-paper"
                            : "border-ink/25 text-ink hover:border-forest hover:text-forest"
                      }`}
                    >
                      送达凭证
                    </button>
                    {!acceptorConfirmed && (
                      <button
                        type="button"
                        onClick={onConfirm}
                        disabled={!canAcceptorConfirm}
                        className={`flex min-h-[46px] flex-1 items-center justify-center px-4 py-3 text-center font-sans text-[13px] transition-colors ${
                          canAcceptorConfirm
                            ? "bg-forest text-paper hover:bg-forest-deep"
                            : "cursor-not-allowed bg-ink/10 text-ink-3/50"
                        }`}
                      >
                        确认送达
                      </button>
                    )}
                  </div>
                  {pickupHint && !pickedUp && (
                    <p className="mt-2 font-sans text-[11.5px] text-brick">{pickupHint}</p>
                  )}
                  {!pickedUp && !pickupHint && (
                    <p className="mt-2 font-sans text-[11.5px] text-ink-3">
                      请先确认取物，再上传送达凭证或确认送达。
                    </p>
                  )}
                  {acceptorConfirmed && !endType && (
                    <p className="mt-2 font-sans text-[11.5px] text-ink-3">
                      已确认送达，等待发布人确认收货。
                    </p>
                  )}

                  {canAcceptorWithdraw && (
                    <button
                      type="button"
                      onClick={onWithdraw}
                      className="mt-2 flex min-h-[44px] w-full items-center justify-center border border-ink/25 px-4 py-3 text-center font-sans text-[12.5px] text-ink-3 transition-colors hover:border-brick hover:text-brick"
                    >
                      退出接单 · 这一单重新变成未接单，信誉分 −5
                    </button>
                  )}

                  {uploadStage && (
                    <div className="mt-3">
                      <EvidenceUploader
                        onPick={(photo) => onEvidence(uploadStage, photo)}
                        hint="手机上可以直接拍照，也可以从相册里选；电脑上选一张图片即可。"
                      />
                    </div>
                  )}
                </>
              ) : (
                /* 别人接了这一单 —— 锁定 */
                <>
                  <div className="font-display text-[15px]">
                    {acc ? "这一单已被接走" : expired ? "这一单已超时" : "这一单当前不可接单"}
                  </div>
                  <p className="mt-1.5 font-sans text-[12px] leading-relaxed text-ink-3">
                    {acc
                      ? `接单人 ${acc.acceptorId} · ${
                          endType ? END_TYPE_LABEL[endType] : "进行中"
                        }。一单至多一位接单人，无法重复接单。`
                      : expired
                        ? "已过截止时间，不能重复接单。"
                        : "当前状态不允许接单。"}
                  </p>
                </>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Link
                href={`/order/${task.id}#evidence`}
                className="flex min-h-[46px] flex-1 items-center justify-center bg-ink px-4 py-3 text-center font-sans text-[13px] text-paper transition-colors hover:bg-forest-deep"
              >
                {acc ? "查看凭证与收益记录" : "查看详情"}
              </Link>
              <Link
                href={participated ? `/my-relay/appeal?taskId=${task.id}` : "/my-relay/appeal"}
                className="flex min-h-[46px] items-center justify-center border border-ink/25 px-4 py-3 font-sans text-[13px] text-ink-3 transition-colors hover:border-brick hover:text-brick"
              >
                申诉 / 记录
              </Link>
            </div>

            {/* 发起申诉 —— 登录后即可提交，管理员与普通用户都可以 */}
            {user && myId && participated && (
              <AppealComposer
                userId={myId}
                taskId={task.id}
                onSubmitted={() =>
                  setNotice({ kind: "ok", text: "申诉已提交，等待管理员核实处理" })
                }
              />
            )}
          </div>
        </div>
      </div>

      <Footer />
    </main>
  );
}
