"use client";

import { ACCEPTANCES, ACCEPTANCES_BY_TASK, APPEALS, REVIEWS, baseScoreOf, getTask, type EndType, type Rating } from "./campus";
import { api, errorText, upload } from "./backend-api";
import { readBackendState, refreshClient, useBackendData } from "./backend-data";

export interface LiveAcceptance {
  /** 接单记录 id（本地生成，负数避免与数据库自增 id 冲突） */
  id: number;
  taskId: number;
  acceptorId: string;
  acceptedAt: string;
  pickedUpAt: string;
  acceptorConfirmedAt: string;
  publisherConfirmedAt: string;
  endedAt: string;
  endType: EndType | "";
  endReason: string;
  evidence: { stage: "PICKUP" | "DELIVERY"; path: string; caption: string }[];
}
/** 一条申诉的状态变更 */
export interface LiveAppealDecision {
  appealId: number;
  status: "APPROVED" | "REJECTED" | "PENDING_COMPENSATION" | "REPLIED";
  resolution: string;
  reviewerId: string;
  reviewedAt: string;
}

/** 用户新提交的申诉（尚未被管理员处理） */
export interface LiveAppeal {
  id: number;
  appellantId: string;
  targetTransactionId: number | null;
  targetCreditId: number | null;
  /** 关联的委托 id（可选） */
  taskId: number | null;
  reason: string;
  evidence: string;
  createdAt: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "PENDING_COMPENSATION";
  reviewerId: string;
  resolution: string;
  reviewedAt: string;
}

/** 发布人追加报酬的记录 */
export interface LiveRewardTopUp {
  taskId: number;
  publisherId: string;
  /** 累计追加金额 */
  total: number;
  history: { amount: number; at: string }[];
}

/**
 * 联系方式交换申请。
 * 申请方希望拿到对方的联系方式，对方同意后才解锁。
 */
export interface LiveContactRequest {
  id: number;
  taskId: number;
  /** 发起申请的人 */
  requesterId: string;
  /** 被申请的人（联系方式的归属方） */
  targetId: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  message: string;
  createdAt: string;
  /** 对方同意或拒绝的时间 */
  resolvedAt: string;
}

/**
 * 用户提交的评价。
 *
 * 平台规则：只有发布人可以对接单人评价，每一单只有一次评价机会。
 */
export interface LiveReview {
  id: number;
  taskId: number;
  /** 接单记录 id */
  acceptanceId: number;
  /** 评价人 —— 只能是发布人 */
  reviewerId: string;
  /** 被评价人 —— 接单人 */
  revieweeId: string;
  rating: Rating;
  content: string;
  createdAt: string;
}

/**
 * 管理员调整信誉分的记录。
 * 管理员可以给任何用户加分或减分，这里只记录增量，
 * 最终分 = 数据库快照分 + 所有调整增量。
 */export interface LiveCreditAdjustment {
  id: number;
  studentId: string;
  /** 增量，可正可负 */
  delta: number;
  reason: string;
  operatorId: string;
  createdAt: string;
}


type Failure = { ok: false; error: string };
type Success<T extends object = {}> = { ok: true } & T;
const failed = (error: unknown): Failure => ({ ok: false, error: errorText(error) });
const running = new Set<string>();
async function perform<T extends object>(key: string, taskId: number | undefined, run: () => Promise<T>): Promise<Success<T> | Failure> {
  if (running.has(key)) return failed(new Error("正在提交，请稍候"));
  running.add(key);
  try {
    const value = await run();
    await refreshClient().catch(() => {});
    if (taskId) await refreshClient(taskId).catch(() => {});
    return { ok: true, ...value };
  } catch (error) {
    if (taskId) await refreshClient(taskId).catch(() => {});
    return failed(error);
  } finally {
    running.delete(key);
  }
}
function active(taskId: number) {
  const task = getTask(taskId);
  return (ACCEPTANCES_BY_TASK[taskId] ?? []).find((row) => row.id === task?.activeAcceptanceId);
}
function latest(taskId: number) {
  return active(taskId) ?? ACCEPTANCES_BY_TASK[taskId]?.at(-1) ?? null;
}
function requireAcceptance(taskId: number, allowEnded = false) {
  const row = allowEnded ? latest(taskId) : active(taskId);
  if (!row) throw new Error("当前没有可操作的接单记录");
  return row.id;
}
function post<T = Record<string, never>>(path: string, body = {}) {
  return api<T>(path, { body, write: true });
}
function orderChange(taskId: number, action: string, reason?: string) {
  return perform(action + ":" + taskId, taskId, async () => {
    await post("/acceptances/" + requireAcceptance(taskId) + "/" + action, reason ? { reason } : {});
    return {};
  });
}
export const acceptTask = (taskId: number, _studentId: string) => perform("accept:" + taskId, taskId, async () => {
  await post("/tasks/" + taskId + "/accept");
  return {};
});
export const releaseAcceptor = (taskId: number, _studentId: string) =>
  orderChange(taskId, "release", "发布者撤销本次接单");
export const withdrawAcceptance = (taskId: number, _studentId: string) =>
  orderChange(taskId, "withdraw", "接单人主动退出");
export const cancelTask = (taskId: number, _studentId: string) => perform("cancel:" + taskId, taskId, async () => {
  await post("/tasks/" + taskId + "/cancel", { reason: "发布者取消委托" });
  return {};
});
export function uploadEvidence(taskId: number, stage: "PICKUP" | "DELIVERY", photo?: { dataUrl: string; name: string }) {
  return perform("image:" + taskId, taskId, async () => {
    if (!photo) throw new Error("请选择凭证图片");
    const aid = requireAcceptance(taskId);
    const blob = await fetch(photo.dataUrl).then((response) => response.blob());
    await upload("/acceptances/" + aid + "/images?stage=" + stage + (stage === "PICKUP" ? "&confirm_pickup=true" : ""), blob);
    return {};
  });
}
export const confirmDelivery = (taskId: number, by: "acceptor" | "publisher") =>
  orderChange(taskId, by === "acceptor" ? "deliver" : "confirm");

export function submitReview(input: { taskId: number; reviewerId: string; rating: Rating; content: string }) {
  return perform("review:" + input.taskId, input.taskId, async () => {
    await post("/acceptances/" + requireAcceptance(input.taskId, true) + "/review", { rating: input.rating, content: input.content });
    return { creditDelta: { GOOD: 1, NEUTRAL: 0, BAD: -3 }[input.rating] };
  });
}
export function submitAppeal(input: { taskId?: number | null; appellantId: string; reason: string; evidence: string }) {
  return perform("appeal:" + input.taskId, undefined, async () => {
    if (!input.taskId) throw new Error("请从对应的订单提交申诉");
    const result = await api<{ appeal_id: number }>("/appeals", { body: {
      task_id: input.taskId, reason: input.reason, evidence: input.evidence,
    }, write: true });
    return { id: result.appeal_id };
  });
}
export function decideAppeal(id: number, status: LiveAppealDecision["status"], resolution: string, _reviewerId: string) {
  return perform("decide:" + id, undefined, async () => {
    if (status !== "APPROVED" && status !== "REJECTED") throw new Error("后端当前仅支持通过或驳回申诉");
    await post("/admin/appeals/" + id + "/review", { decision: status === "APPROVED" ? "APPROVE" : "REJECT", resolution });
    return {};
  });
}
export function topUpReward(taskId: number, _publisherId: string, amount: number, _isAccepted: boolean) {
  return perform("reward:" + taskId, taskId, async () => {
    const task = getTask(taskId);
    if (!task) throw new Error("找不到委托");
    await post("/tasks/" + taskId + "/reward", { reward: task.reward + amount });
    return { topUp: { total: amount } };
  });
}
export function requestContact(taskId: number, _requesterId: string, _targetId: string) {
  return perform("contact:" + taskId, taskId, async () => {
    await post("/acceptances/" + requireAcceptance(taskId) + "/contact-requests");
    return {};
  });
}
export function resolveContactRequest(id: number, status: "APPROVED" | "REJECTED", _respondent: string) {
  const request = readBackendState().contacts.find((item) => item.id === id);
  return perform("contact-response:" + id, request?.taskId, async () => {
    if (!request) throw new Error("找不到该联系方式申请");
    await post("/acceptances/" + request.acceptanceId + "/contact-requests/respond", { decision: status === "APPROVED" ? "APPROVE" : "REJECT" });
    return {};
  });
}
export function adjustCredit(id: string, delta: number, reason: string, _operatorId: string) {
  return perform("credit:" + id, undefined, async () => {
    await post("/admin/credit-adjustments", { student_id: id, delta, reason });
    return {};
  });
}

export function broadcastSystemMessage(title: string, body: string) {
  return perform("system-message", undefined, async () => {
    const result = await post<{ sent_to: number }>("/admin/system-messages", { title, body });
    return { sentTo: result.sent_to };
  });
}

function reviewOf(taskId: number): LiveReview | null {
  const acceptance = latest(taskId);
  const task = getTask(taskId);
  const row = acceptance ? REVIEWS[acceptance.id] : undefined;
  if (!row || !task || !acceptance) return null;
  return { ...row, taskId, acceptanceId: acceptance.id, reviewerId: task.publisherId, revieweeId: acceptance.acceptorId };
}
function noTopUp(_id: number): LiveRewardTopUp | null { return null; }
function noTimeout(_id: number): { reason: string; at: string } | null { return null; }

export function useLiveOps() {
  useBackendData();
  const { contacts, values } = readBackendState();
  return {
    currentAcceptanceOf: latest,
    acceptanceOf: latest,
    acceptancesOfStudent: (id: string) => ACCEPTANCES.filter((row) => row.acceptorId === id),
    appealDecisionOf: (_id: number): LiveAppealDecision | null => null,
    // APPEALS is the shared server list; consumers must use it only once.
    submittedAppeals: [] as LiveAppeal[],
    topUpOf: noTopUp,
    contactRequestOf: (taskId: number, requester: string, target: string) =>
      contacts.find((row) => row.taskId === taskId && row.requesterId === requester && row.targetId === target) ?? null,
    contactFor: (taskId: number, target: string) => values[taskId]?.student_id === target ? values[taskId].contact : undefined,
    incomingContactRequests: (target: string) => contacts.filter((row) => row.targetId === target && row.status === "PENDING"),
    creditAdjustmentsOf: (id: string): LiveCreditAdjustment[] =>
      readBackendState().adjustments.filter((row) => row.studentId === id),
    creditDeltaOf: (_id: string) => 0,
    scoreOf: baseScoreOf,
    timeoutOf: noTimeout,
    reviewOf,
    reviewsOfStudent: (id: string) => ACCEPTANCES.filter((row) => row.acceptorId === id)
      .map((row) => reviewOf(row.taskId)).filter((row): row is LiveReview => row?.revieweeId === id),
    effectiveEndTypeOf: (id: number, supplied: EndType | "" = ""): EndType | "" => supplied || latest(id)?.endType || "",
    liveStatsOf: (_id: string) => ({ acceptedCount: 0, completedCount: 0, earnings: 0 }),
    isReleased: (id: number) => getTask(id)?.status === "OPEN" && !!latest(id)?.endedAt,
    earningsDeltaOf: (_id: string) => 0,
  };
}
