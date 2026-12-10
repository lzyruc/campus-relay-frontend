"use client";

/**
 * 通知中心 —— 数据层
 * ------------------------------------------------------------
 * 把散落在各个业务动作里的「需要告诉用户的事」收拢成统一的通知：
 *   · 联系方式申请（收到 / 被同意 / 被拒绝）
 *   · 信誉分变动（完成加分 / 超时扣分 / 管理员调整）
 *   · 订单事件（被接单 / 凭证已上传 / 确认完成 …）
 *
 * 与 live-ops 一样，通知存放在 localStorage 并广播变更事件，
 * 手机端与网页端读同一份数据。后端接入后替换读写实现即可，
 * 对外暴露的接口签名保持不变。
 */

import { readBackendState, refreshClient, useBackendData } from "./backend-data";
import { api, errorText } from "./backend-api";
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";

/* ---------- 键名 ---------- */

const NOTIFY_KEY = "campus-relay.notifications";
const NOTIFY_READ_KEY = "campus-relay.notifications.read";
const NOTIFY_EVENT = "campus-relay:notifications";

/* ---------- 类型 ---------- */

/** 消息分类 —— 15 种通知按业务归入 6 个分类 */
export type NotifyCategory =
  | "SYSTEM"
  | "ORDER"
  | "DEADLINE"
  | "CREDIT"
  | "REVIEW"
  | "CONTACT"
  | "APPEAL";

export const NOTIFY_CATEGORIES: {
  key: NotifyCategory;
  label: string;
  en: string;
  desc: string;
}[] = [
  { key: "SYSTEM", label: "系统消息", en: "System", desc: "平台更新、维护与服务公告" },
  { key: "ORDER", label: "订单进度", en: "Order", desc: "接单、凭证、完成、取消等订单动态" },
  { key: "DEADLINE", label: "截止与超时", en: "Deadline", desc: "临近截止提醒与超时结束" },
  { key: "CREDIT", label: "信誉分", en: "Credit", desc: "信誉分加减与管理员调整" },
  { key: "REVIEW", label: "评价", en: "Review", desc: "收到发布人的评价" },
  { key: "CONTACT", label: "联系方式", en: "Contact", desc: "联系方式交换的申请与答复" },
  { key: "APPEAL", label: "申诉处理", en: "Appeal", desc: "管理员对申诉的回复与结论" },
];

/** 通知类别 */
export type NotifyKind =
  /** 管理员发布的平台公告 */
  | "SYSTEM"
  /** 收到联系方式申请，需要我去同意或拒绝 */
  | "CONTACT_REQUEST"
  /** 对方同意了我的联系方式申请 */
  | "CONTACT_APPROVED"
  /** 对方拒绝了我的联系方式申请 */
  | "CONTACT_REJECTED"
  /** 信誉分发生变化 */
  | "CREDIT_CHANGED"
  /* ---- 订单全生命周期 ---- */
  /** 有人接了我的委托（我是发布人） */
  | "TASK_ACCEPTED"
  /** 我接单成功（我是接单人） */
  | "TASK_ACCEPTED_SELF"
  /** 对方接了我的单 / 我接了对方的单 */
  | "ORDER_EVENT"
  /** 交接凭证已上传 */
  | "EVIDENCE_UPLOADED"
  /** 截止时间临近 */
  | "DEADLINE_NEAR"
  /** 订单超时未完成 */
  | "TASK_TIMEOUT"
  /** 订单成功完成 */
  | "TASK_COMPLETED"
  /** 对方取消了我的接单（我是接单人，被释放） */
  | "ACCEPTANCE_RELEASED"
  /** 对方取消了委托（我是接单人，单被撤） */
  | "TASK_CANCELLED"
  /** 收到了发布人对我的评价 */
  | "REVIEW_RECEIVED"
  /** 管理员对我的申诉给出了处理结论 */
  | "APPEAL_DECIDED";

export interface AppNotification {
  id: string;
  kind: NotifyKind;
  /** 收这条通知的人（用户主码） */
  userId: string;
  /** 关联的委托 id —— 点开弹窗时可以看这个单的相关提醒 */
  taskId: number | null;
  /** 标题 */
  title: string;
  /** 正文 */
  body: string;
  /** 时间戳（YYYY-MM-DD HH:mm:ss） */
  createdAt: string;
  /** 是否已读 */
  read: boolean;
  /** 来源人（谁触发的这件事） */
  actorId?: string;
  actorName?: string;
  /** 信誉分变动时记录分值变化 */
  delta?: number;
  /** 信誉分变动后的分数 */
  score?: number;
}

/* ---------- 分类映射 ---------- */

const KIND_CATEGORY: Record<NotifyKind, NotifyCategory> = {
  SYSTEM: "SYSTEM",
  TASK_ACCEPTED: "ORDER",
  TASK_ACCEPTED_SELF: "ORDER",
  ORDER_EVENT: "ORDER",
  EVIDENCE_UPLOADED: "ORDER",
  TASK_COMPLETED: "ORDER",
  ACCEPTANCE_RELEASED: "ORDER",
  TASK_CANCELLED: "ORDER",
  DEADLINE_NEAR: "DEADLINE",
  TASK_TIMEOUT: "DEADLINE",
  CREDIT_CHANGED: "CREDIT",
  REVIEW_RECEIVED: "REVIEW",
  CONTACT_REQUEST: "CONTACT",
  CONTACT_APPROVED: "CONTACT",
  CONTACT_REJECTED: "CONTACT",
  APPEAL_DECIDED: "APPEAL",
};

/** 某条通知属于哪个分类 */
export function categoryOf(kind: NotifyKind): NotifyCategory {
  return KIND_CATEGORY[kind] ?? "ORDER";
}

/* ---------- 提醒设置 ----------
   每个分类一个开关。关闭后，该分类的新通知不再写入通知中心
   （也就是不会产生推送提醒）。默认全部开启。
   设置保存在本机，与当前登录账号无关。 */

const SETTINGS_KEY = "campus-relay.notify.settings";
const SETTINGS_EVENT = "campus-relay:notify.settings";

export type NotifySettings = Record<NotifyCategory, boolean>;

const DEFAULT_SETTINGS: NotifySettings = {
  SYSTEM: true,
  ORDER: true,
  DEADLINE: true,
  CREDIT: true,
  REVIEW: true,
  CONTACT: true,
  APPEAL: true,
};

export function readNotifySettings(): NotifySettings {
  if (typeof window === "undefined") return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<NotifySettings>;
    const out = { ...DEFAULT_SETTINGS };
    for (const c of NOTIFY_CATEGORIES) {
      if (typeof parsed[c.key] === "boolean") out[c.key] = parsed[c.key] as boolean;
    }
    return out;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function writeNotifySettings(settings: NotifySettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(SETTINGS_EVENT));
}

export function setNotifyCategory(category: NotifyCategory, enabled: boolean): void {
  const next = { ...readNotifySettings(), [category]: enabled };
  writeNotifySettings(next);
}

export function toggleNotifyCategory(category: NotifyCategory): void {
  const current = readNotifySettings();
  setNotifyCategory(category, !current[category]);
}

/** 某类通知是否允许提醒 */
export function isNotifyEnabled(kind: NotifyKind): boolean {
  return readNotifySettings()[categoryOf(kind)];
}

/* ---------- 内部工具 ---------- */

function nowStamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(
    d.getMinutes(),
  )}:${p(d.getSeconds())}`;
}

let idSeq = 0;
function nextId(): string {
  idSeq += 1;
  return `n${Date.now().toString(36)}${idSeq.toString(36)}`;
}

function readAll(): AppNotification[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(NOTIFY_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as AppNotification[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeAll(list: AppNotification[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NOTIFY_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(NOTIFY_EVENT));
  } catch {
    /* ignore */
  }
}

/**
 * 追加一条通知。
 * 同一用户 + 同一类别 + 同一委托 的通知会被合并成一条，
 * 避免同一个事件反复提醒（重复点击同意等）。
 */
export function pushNotification(
  n: Omit<AppNotification, "id" | "createdAt" | "read">,
): AppNotification | null {
  /* 用户在「提醒设置」里关闭了该分类 → 不再产生这条提醒 */
  if (!isNotifyEnabled(n.kind)) return null;
  const list = readAll();

  /* 合并同类通知：同一单 + 同一类别只保留一条 */
  const dupIdx = list.findIndex(
    (x) =>
      x.userId === n.userId &&
      x.kind === n.kind &&
      (x.taskId ?? null) === (n.taskId ?? null),
  );

  const item: AppNotification = {
    ...n,
    id: nextId(),
    createdAt: nowStamp(),
    read: false,
  };

  if (dupIdx >= 0) {
    /* 覆盖旧的未读通知：内容刷新、时间刷新、重新置为未读 */
    const merged = { ...list[dupIdx], ...item, id: list[dupIdx].id };
    list[dupIdx] = merged;
  } else {
    list.unshift(item);
  }

  writeAll(list);
  return item;
}

/** 把某条（或全部）通知标记为已读 */
async function markServerRead(path: string) {
  try {
    await api(path, { body: {}, write: true });
    await refreshClient();
  } catch (error) { window.alert(errorText(error)); }
}

export function markRead(id: string): void {
  if (id.startsWith("server-")) {
    void markServerRead("/me/notifications/" + id.slice(7) + "/read");
    return;
  }
  const list = readAll();
  const next = list.map((n) => (n.id === id ? { ...n, read: true } : n));
  writeAll(next);
}

export function markAllRead(userId: string): void {
  if (readBackendState().account?.student_id === userId) void markServerRead("/me/notifications/read-all");
  const list = readAll();
  const next = list.map((n) => (n.userId === userId ? { ...n, read: true } : n));
  writeAll(next);
}

export function clearNotifications(userId: string): void {
  const list = readAll().filter((n) => n.userId !== userId);
  writeAll(list);
}

/* ============================================================
   信誉分变动 —— 自动侦测
   ------------------------------------------------------------
   信誉分有三处来源：履约完成、超时未完成、管理员手动调整。
   超时判定发生在读取数据的过程中（processTimeouts），
   不适合在那里直接写通知（会在渲染期产生副作用）。
   所以这里用「上次见到的分数」做差值比对：
   分数一变，就补一条信誉分变动通知。
   ============================================================ */

const CREDIT_WATCH_KEY = "campus-relay.credit.watch";

function readWatch(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CREDIT_WATCH_KEY);
    if (!raw) return {};
    const obj = JSON.parse(raw) as Record<string, number>;
    return obj && typeof obj === "object" ? obj : {};
  } catch {
    return {};
  }
}

function writeWatch(w: Record<string, number>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CREDIT_WATCH_KEY, JSON.stringify(w));
  } catch {
    /* ignore */
  }
}

/**
 * 比对信誉分是否发生变化，变化则生成通知。
 * @param scores  userId → 当前信誉分
 * @param names   userId → 名字（用于文案，可选）
 * @param context userId → 关联的委托 id（点开弹窗时能定位到具体单，可选）
 * @returns 新产生的通知条数
 */
export function syncCreditNotifications(
  scores: Record<string, number>,
  names: Record<string, string> = {},
): number {
  const watch = readWatch();
  const next = { ...watch };
  let created = 0;

  for (const [userId, score] of Object.entries(scores)) {
    const prev = watch[userId];
    next[userId] = score;
    /* 第一次见到这个人 —— 只记录，不通知（避免一进页面就弹一堆） */
    if (prev === undefined) continue;
    if (prev === score) continue;

    const delta = score - prev;
    const name = names[userId] ?? userId;
    pushNotification({
      kind: "CREDIT_CHANGED",
      userId,
      taskId: null,
      title: `信誉分 ${delta > 0 ? "+" : ""}${delta}`,
      body:
        delta > 0
          ? `${name} 的信誉分上升到 ${score} 分。`
          : `${name} 的信誉分下降到 ${score} 分，可在信誉记录中查看原因。`,
      delta,
      score,
      actorName: name,
    });
    created += 1;
  }

  writeWatch(next);
  return created;
}

/**
 * 记下某人当前的信誉分，用于下次比对。
 * 业务动作里已经直接发过信誉分通知时调用它，
 * 避免同一��变动被重复提醒。
 */
export function noteCreditScore(userId: string, score: number): void {
  const watch = readWatch();
  watch[userId] = score;
  writeWatch(watch);
}

/* ============================================================
   React Hook
   ============================================================ */

function subscribe(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", cb);
  window.addEventListener(NOTIFY_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(NOTIFY_EVENT, cb);
  };
}

let cache: AppNotification[] | null = null;
let cacheRaw: string | null = null;

function getSnapshot(): AppNotification[] {
  if (typeof window === "undefined") return EMPTY_LIST;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(NOTIFY_KEY);
  } catch {
    return EMPTY_LIST;
  }
  if (raw === cacheRaw && cache) return cache;
  cacheRaw = raw;
  try {
    cache = raw ? (JSON.parse(raw) as AppNotification[]) : [];
    if (!Array.isArray(cache)) cache = [];
  } catch {
    cache = [];
  }
  return cache;
}

const EMPTY_LIST: AppNotification[] = [];

function getServerSnapshot(): AppNotification[] {
  return EMPTY_LIST;
}

/* ---------- 提醒设置 Hook ---------- */

let settingsCache: NotifySettings | null = null;
let settingsCacheRaw: string | null = null;

function subscribeSettings(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", cb);
  window.addEventListener(SETTINGS_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(SETTINGS_EVENT, cb);
  };
}

function getSettingsSnapshot(): NotifySettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(SETTINGS_KEY);
  } catch {
    return DEFAULT_SETTINGS;
  }
  if (raw === settingsCacheRaw && settingsCache) return settingsCache;
  settingsCacheRaw = raw;
  settingsCache = readNotifySettings();
  return settingsCache;
}

function getSettingsServerSnapshot(): NotifySettings {
  return DEFAULT_SETTINGS;
}

export function useNotifySettings() {
  const settings = useSyncExternalStore(
    subscribeSettings,
    getSettingsSnapshot,
    getSettingsServerSnapshot,
  );
  const setCategory = useCallback((category: NotifyCategory, enabled: boolean) => {
    setNotifyCategory(category, enabled);
  }, []);
  const toggle = useCallback((category: NotifyCategory) => {
    toggleNotifyCategory(category);
  }, []);
  return { settings, setCategory, toggle };
}

export function useNotifications(userId: string | null | undefined) {
  const local = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useBackendData();
  const remote: AppNotification[] = readBackendState().notifications;
  const { settings } = useNotifySettings();

  const mine = useMemo(
    () =>
      userId
        ? [...remote.filter((n) => settings[categoryOf(n.kind)]), ...local]
            .filter((n) => n.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : [],
    [local, remote, settings, userId],
  );

  const unreadCount = useMemo(() => mine.filter((n) => !n.read).length, [mine]);

  /** 与某个委托有关的通知 —— 点击铃铛弹出该单的提醒流时用 */
  const ofTask = useCallback(
    (taskId: number) => mine.filter((n) => n.taskId === taskId),
    [mine],
  );

  return { notifications: mine, unreadCount, ofTask };
}

/* ============================================================
   信誉分变动 —— 自动侦测 Hook
   ------------------------------------------------------------
   管理员在管理台给别人加减分、超时自动扣分等情形，
   如果操作发生在别的标签页 / 别的设备上，本页未必能收到事件。
   这个 Hook 定期比对分数快照，分数一变就补一条通知。
   ============================================================ */

export function useCreditWatch(
  scores: Record<string, number>,
  names: Record<string, string> = {},
) {
  const ref = useRef({ scores, names });
  ref.current = { scores, names };

  useEffect(() => {
    const tick = () => {
      const { scores: s, names: n } = ref.current;
      if (!s || Object.keys(s).length === 0) return;
      syncCreditNotifications(s, n);
    };
    /* 首次只记录基线，不发通知 */
    const first = setTimeout(tick, 1200);
    const timer = setInterval(tick, 4000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
}
