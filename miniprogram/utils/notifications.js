/**
 * 通知中心 —— 数据层
 * ------------------------------------------------------------
 * 与 Web 端 src/lib/notifications.ts 行为一致：
 *   · 同一用户 + 同一类别 + 同一委托 的通知合并成一条
 *   · 存在 wx.storage，容量受 10MB 限制（storage.js 已做保护）
 *
 * 通知类别（15 种，归并到 5 个订阅消息模板，见 utils/subscribe.js）：
 *   联系方式申请 / 信誉分变动 / 订单全生命周期 / 评价
 */
const storage = require("./storage");
const { KEYS } = require("./storage");
/* ============================================================
   消息分类 —— 15 种通知归入 6 个分类（与 Web 端一致）
   ============================================================ */
const NOTIFY_CATEGORIES = [
    { key: "SYSTEM", label: "系统消息", desc: "平台更新、维护与服务公告" },
    { key: "ORDER", label: "订单进度", desc: "接单、凭证、完成、取消等订单动态" },
    { key: "DEADLINE", label: "截止与超时", desc: "临近截止提醒与超时结束" },
    { key: "CREDIT", label: "信誉分", desc: "信誉分加减与管理员调整" },
    { key: "REVIEW", label: "评价", desc: "收到发布人的评价" },
    { key: "CONTACT", label: "联系方式", desc: "联系方式交换的申请与答复" },
    { key: "APPEAL", label: "申诉处理", desc: "管理员对申诉的回复与结论" },
];
const KIND_CATEGORY = {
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
;
function categoryOf(kind) {
    return KIND_CATEGORY[kind] || "ORDER";
}
/* ---------- 提醒设置：每个分类一个开关，默认全开 ---------- */
const DEFAULT_SETTINGS = {
    SYSTEM: true,
    ORDER: true,
    DEADLINE: true,
    CREDIT: true,
    REVIEW: true,
    CONTACT: true,
    APPEAL: true,
};
function readSettings() {
    const v = storage.get(KEYS.notifySettings, null);
    const out = Object.assign({}, DEFAULT_SETTINGS);
    if (v && typeof v === "object") {
        NOTIFY_CATEGORIES.forEach((c) => {
            if (typeof v[c.key] === "boolean")
                out[c.key] = v[c.key];
        });
    }
    return out;
}
function writeSettings(settings) {
    storage.set(KEYS.notifySettings, settings);
}
function setCategory(category, enabled) {
    const next = Object.assign({}, readSettings(), { [category]: !!enabled });
    writeSettings(next);
    return next;
}
function isEnabled(kind) {
    return readSettings()[categoryOf(kind)] !== false;
}
/** 通知类别的展示元信息（与 Web 端保持一致） */
const NOTIFY_META = {
    SYSTEM: { icon: "i", tag: "系统消息", tone: "red" },
    CONTACT_REQUEST: { icon: "☎", tag: "待处理", tone: "red" },
    CONTACT_APPROVED: { icon: "✓", tag: "已同意", tone: "green" },
    CONTACT_REJECTED: { icon: "✕", tag: "已拒绝", tone: "gray" },
    CREDIT_CHANGED: { icon: "★", tag: "信誉分", tone: "green" },
    TASK_ACCEPTED: { icon: "→", tag: "有人接单", tone: "red" },
    TASK_ACCEPTED_SELF: { icon: "✓", tag: "接单成功", tone: "green" },
    ORDER_EVENT: { icon: "▸", tag: "订单", tone: "gray" },
    EVIDENCE_UPLOADED: { icon: "▣", tag: "凭证", tone: "gray" },
    DEADLINE_NEAR: { icon: "⏱", tag: "即将超时", tone: "orange" },
    TASK_TIMEOUT: { icon: "!", tag: "超时", tone: "red" },
    TASK_COMPLETED: { icon: "★", tag: "已完成", tone: "green" },
    ACCEPTANCE_RELEASED: { icon: "↩", tag: "接单取消", tone: "orange" },
    TASK_CANCELLED: { icon: "✕", tag: "委托取消", tone: "gray" },
    REVIEW_RECEIVED: { icon: "★", tag: "收到评价", tone: "green" },
    APPEAL_DECIDED: { icon: "⚖", tag: "申诉回复", tone: "orange" },
};
/** 读取全部通知 */
function listAll() {
    const v = storage.get(KEYS.notifications, []);
    return Array.isArray(v) ? v : [];
}
/**
 * 给一条通知补上展示用的元信息（图标 / 标签 / 色调）。
 *
 * 通知在写入时只存 kind，正文里不重复存 icon/tag/tone ——
 * 展示层需要时再按 kind 查 NOTIFY_META 补齐，
 * 这样新增通知类别只要改 NOTIFY_META 一处，历史通知的样式也会跟着更新。
 */
function withMeta(n) {
    const meta = NOTIFY_META[n.kind] || { icon: "•", tag: "通知", tone: "gray" };
    return Object.assign({}, n, {
        icon: meta.icon,
        tag: meta.tag,
        tone: meta.tone,
        category: categoryOf(n.kind),
    });
}
/** 给一批通知补元信息 */
function decorateAll(list) {
    return (list || []).map(withMeta);
}
/** 读取已读标记 */
function readRead() {
    const v = storage.get(KEYS.notifyRead, {});
    return v && typeof v === "object" ? v : {};
}
/** 写回已读标记 */
function writeRead(map) {
    storage.set(KEYS.notifyRead, map);
}
/**
 * 追加一条通知。
 * 同一用户 + 同一类别 + 同一委托 合并成一条（避免重复提醒）。
 */
function pushNotification(n) {
    /* 用户在「提醒设置」里关闭了该分类 → 不再产生这条提醒 */
    if (!isEnabled(n.kind))
        return null;
    const list = listAll();
    const dupIdx = list.findIndex((x) => x.userId === n.userId &&
        x.kind === n.kind &&
        (x.taskId === null || x.taskId === undefined
            ? n.taskId === null || n.taskId === undefined
            : x.taskId === n.taskId));
    const item = {
        id: "n" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36),
        kind: n.kind,
        userId: n.userId,
        taskId: n.taskId === undefined ? null : n.taskId,
        title: n.title,
        body: n.body,
        createdAt: nowStamp(),
        read: false,
        actorId: n.actorId,
        actorName: n.actorName,
        delta: n.delta,
        score: n.score,
    };
    if (dupIdx >= 0) {
        item.createdAt = list[dupIdx].createdAt;
        item.read = list[dupIdx].read;
        list[dupIdx] = item;
    }
    else {
        list.unshift(item);
    }
    /* 只保留最近 200 条，避免撑爆 storage */
    storage.set(KEYS.notifications, list.slice(0, 200));
    return item;
}
/** 某用户的通知（按时间倒序） */
function listFor(userId) {
    const read = readRead();
    const local = listAll().map((n) => (Object.assign(Object.assign({}, n), { read: !!(n.read || read[n.id]) })));
    const remote = require("./store").readState().notifications.filter((n) => isEnabled(n.kind));
    return decorateAll(remote.concat(local).filter((n) => n.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}
/** 未读数量 */
function unreadCount(userId) {
    return listFor(userId).filter((n) => !n.read).length;
}
/** 标记已读 */
async function markServerRead(path) {
    try {
        await require("./api").post(path, {});
        await require("./store").refresh();
    }
    catch (error) {
        wx.showToast({ title: error.message || "请求失败", icon: "none" });
    }
}
async function markRead(id) {
    if (id.startsWith("server-"))
        return markServerRead("/me/notifications/" + id.slice(7) + "/read");
    const read = readRead();
    read[id] = nowStamp();
    writeRead(read);
}
/** 全部标记已读 */
async function markAllRead(userId) {
    await markServerRead("/me/notifications/read-all");
    const read = readRead();
    listAll().filter((n) => n.userId === userId).forEach((n) => {
        read[n.id] = nowStamp();
    });
    writeRead(read);
}
/** 某单相关的通知（点开弹窗时展示） */
function listForTask(userId, taskId) {
    return listFor(userId).filter((n) => n.taskId === taskId);
}
/* ---------- 信誉分侦测 ---------- */
/** 读取已记录的分数 */
function readWatch() {
    const v = storage.get(KEYS.notifyWatch, {});
    return v && typeof v === "object" ? v : {};
}
/** 记下某人当前分数 */
function noteCreditScore(userId, score) {
    const watch = readWatch();
    watch[userId] = score;
    storage.set(KEYS.notifyWatch, watch);
}
/** 时间戳（与数据库一致：YYYY-MM-DD HH:mm:ss） */
function nowStamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return (d.getFullYear() +
        "-" + p(d.getMonth() + 1) +
        "-" + p(d.getDate()) +
        " " + p(d.getHours()) +
        ":" + p(d.getMinutes()) +
        ":" + p(d.getSeconds()));
}
module.exports = {
    NOTIFY_META,
    NOTIFY_CATEGORIES,
    categoryOf,
    readSettings,
    writeSettings,
    setCategory,
    isEnabled,
    listAll,
    pushNotification,
    listFor,
    withMeta,
    decorateAll,
    unreadCount,
    markRead,
    markAllRead,
    listForTask,
    noteCreditScore,
    nowStamp,
};
