/**
 * 订阅消息 —— 5 模板归并
 * ------------------------------------------------------------
 * 官方限制（api/open-api/subscribe-message/wx.md）：
 *   · wx.requestSubscribeMessage 单次最多订阅 5 个模板（错误码 20003）
 *   · 一次性模板与长期模板不可混用（错误码 20002）
 *   · 只能在「点击行为」中调用（2.8.2 起）
 *   · 返回值 accept / reject / ban / filter / acceptWithAudio / acceptWithAlert
 *
 * Web 端共有 15 种通知，本模块归并为 5 个模板，
 * **每种通知的具体内容全部保留**（标题与正文见 notifications.js），
 * 只是订阅时归到同一个模板下。
 *
 * ⚠️ TMPL_IDS 里的占位 id 需要在 MP 后台配置后替换。
 */ const { TMPL_IDS, configured } = require("./subscribe-tmpl");
const notifications = require("./notifications");
/** 归并后的 5 个模板 —— 与 MP 后台配置的模板一一对应 */
const TEMPLATES = {
    /** ① 订单进度：接单 / 凭证 / 完成 / 取消 / 释放 */
    ORDER: { id: TMPL_IDS.ORDER, label: "订单进度通知" },
    /** ② 截止与超时：临近截止 / 超时 */
    TIMEOUT: { id: TMPL_IDS.TIMEOUT, label: "截止与超时提醒" },
    /** ③ 信誉分变动：加分 / 扣分 / 管理员调整 */
    CREDIT: { id: TMPL_IDS.CREDIT, label: "信誉分变动通知" },
    /** ④ 评价：发布人对接单人的评价 */
    REVIEW: { id: TMPL_IDS.REVIEW, label: "收到评价通知" },
    /** ⑤ 联系方式交换：申请 / 同意 / 拒绝 */
    CONTACT: { id: TMPL_IDS.CONTACT, label: "联系方式交换通知" },
};
/** 通知类别 → 模板 key 的映射（把 15 种通知归并到 5 个模板） */
const KIND_TO_TEMPLATE = {
    SYSTEM: "ORDER",
    /* ① 订单进度 */
    TASK_ACCEPTED: "ORDER",
    TASK_ACCEPTED_SELF: "ORDER",
    ORDER_EVENT: "ORDER",
    EVIDENCE_UPLOADED: "ORDER",
    TASK_COMPLETED: "ORDER",
    ACCEPTANCE_RELEASED: "ORDER",
    TASK_CANCELLED: "ORDER",
    /* ② 截止与超时 */
    DEADLINE_NEAR: "TIMEOUT",
    TASK_TIMEOUT: "TIMEOUT",
    /* ③ 信誉分 */
    CREDIT_CHANGED: "CREDIT",
    /* ④ 评价 */
    REVIEW_RECEIVED: "REVIEW",
    /* ⑤ 联系方式 */
    CONTACT_REQUEST: "CONTACT",
    CONTACT_APPROVED: "CONTACT",
    CONTACT_REJECTED: "CONTACT",
    /* ⑥ 申诉结果（与评价合并到「订单进度」之外单列，
          但订阅上限 5 个模板，所以并入 ORDER） */
    APPEAL_DECIDED: "ORDER",
};
/**
 * 弹出订阅授权。必须在用户点击行为中调用。
 */
function requestSubscribe(kinds) {
    const tplKeys = [];
    kinds.forEach((k) => {
        /* 用户在提醒设置里关闭的分类不申请订阅 */
        if (!notifications.isEnabled(k))
            return;
        const t = KIND_TO_TEMPLATE[k];
        if (t && tplKeys.indexOf(t) === -1)
            tplKeys.push(t);
    });
    if (!tplKeys.length) {
        return Promise.resolve({ ok: false, error: "没有可订阅的通知类型" });
    }
    if (!configured()) {
        return Promise.resolve({ ok: false, error: "订阅消息模板尚未配置" });
    }
    /* 官方限制：一次最多 5 个 */
    const ids = tplKeys.map((k) => TEMPLATES[k].id).slice(0, 5);
    return new Promise((resolve) => {
        wx.requestSubscribeMessage({
            tmplIds: ids,
            success(res) {
                resolve({ ok: true, result: res });
            },
            fail(err) {
                resolve({ ok: false, error: (err && err.errMsg) || "订阅失败" });
            },
        });
    });
}
/**
 * 常用组合 —— 在关键节点一次性订阅相关模板。
 * 一次性订阅只能下发一条，所以每个节点都要重新订阅。
 */
const SUBSCRIBE_PRESETS = {
    /** 发布委托后：接单通知 + 超时提醒 + 联系方式 */
    publish: ["TASK_ACCEPTED", "DEADLINE_NEAR", "CONTACT_REQUEST"],
    /** 接单后：进度 + 超时 + 联系方式 */
    accept: ["TASK_COMPLETED", "TASK_TIMEOUT", "CONTACT_REQUEST"],
    /** 上传凭证后：完成 + 评价 */
    evidence: ["TASK_COMPLETED", "REVIEW_RECEIVED"],
    /** 确认收货后：评价 + 信誉分 */
    confirm: ["REVIEW_RECEIVED", "CREDIT_CHANGED"],
};
module.exports = {
    TEMPLATES,
    KIND_TO_TEMPLATE,
    requestSubscribe,
    SUBSCRIBE_PRESETS,
};
