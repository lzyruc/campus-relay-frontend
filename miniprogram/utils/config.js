/* The loopback service is used by WeChat Developer Tools. */
const DEVELOPMENT_API = "http://127.0.0.1:8000";
const RELEASE_API = "https://www.nilu-campus.site";
function currentApiBase() {
    const info = typeof wx.getAccountInfoSync === "function" ? wx.getAccountInfoSync() : null;
    const version = info && info.miniProgram && info.miniProgram.envVersion;
    return version === "trial" || version === "release" ? RELEASE_API : DEVELOPMENT_API;
}
const API_BASE = currentApiBase();
const USE_MOCK = false;
function apiUrl(path) {
    if (!API_BASE)
        throw new Error("尚未配置小程序正式环境的 HTTPS 后端地址");
    return API_BASE + (path.startsWith("/api/v1/") ? path : "/api/v1" + (path.startsWith("/") ? path : "/" + path));
}
/* ============================================================
   平台支持信息 —— 忘记密码弹窗等共用
   ============================================================ */
const SUPPORT_EMAIL = "sunweijie2024201578@ruc.edu.cn";
const SUPPORT_NAME = "孙炜杰";
/* ============================================================
   业务常量 —— 与 Web 端保持一致
   ============================================================ */
/** 信誉分初始分数（与 Web 端 baseScoreOf 一致：注册即为 100 分） */
const CREDIT_BASE_SCORE = 100;
/** 任务状态标签 */
const STATUS_LABEL = {
    OPEN: "待接单",
    ACCEPTED: "已接单",
    PICKED_UP: "已取物",
    CONFIRMING: "待确认",
    COMPLETED: "已完成",
    CANCELED: "已取消",
    EXPIRED: "已过期",
};
/** 结束类型标签 */
const END_TYPE_LABEL = {
    COMPLETED: "完成",
    AGENT_WITHDRAW: "接单人撤回",
    PUBLISHER_CANCEL: "发布人取消",
    PUBLISHER_RELEASE: "发布人撤销接单",
    TIMEOUT: "超时",
    ADMIN_TERMINATE: "管理员终止",
};
/** 评价档位 */
const RATING_LABEL = { GOOD: "好评", NEUTRAL: "中评", BAD: "差评" };
/** 评价档位的规范文案（规则文案用「满意 / 一般 / 不满意」） */
const RATING_TEXT = { GOOD: "满意", NEUTRAL: "一般", BAD: "不满意" };
/** 评价 → 信誉分变动 */
const REVIEW_CREDIT_DELTA = { GOOD: 1, NEUTRAL: 0, BAD: -3 };
/** 评价 → 信誉分变动文案 */
const RATING_CREDIT_TEXT = {
    GOOD: "信誉分 +1",
    NEUTRAL: "信誉分不变",
    BAD: "信誉分 −3",
};
/** 申诉状态文案（与 Web 端 APPEAL_STATUS_TEXT 一致） */
const APPEAL_STATUS_TEXT = {
    PENDING: "待处理",
    APPROVED: "申诉成立",
    REJECTED: "申诉不成立",
    PENDING_COMPENSATION: "需补充材料",
    REPLIED: "已回复",
};
/** 申诉状态 → 标签色（与 Web 端 APPEAL_STATUS_TONE 一致） */
const APPEAL_STATUS_TONE = {
    PENDING: "m-tag-orange",
    APPROVED: "m-tag-green",
    REJECTED: "m-tag-red",
    PENDING_COMPENSATION: "m-tag-gray",
    REPLIED: "m-tag-gray",
};
/** 申诉状态筛选（与 Web 端 /mobile/appeal 的 FILTERS 一致） */
const APPEAL_FILTERS = [
    { key: "ALL", label: "全部" },
    { key: "PENDING", label: "待处理" },
    { key: "APPROVED", label: "申诉成立" },
    { key: "REJECTED", label: "申诉不成立" },
    { key: "PENDING_COMPENSATION", label: "需补充材料" },
];
/** 订单状态标签 */
const ORDER_STATE_LABEL = {
    COMPLETED: "已完成",
    IN_PROGRESS: "进行中",
    UNACCEPTED: "未接单",
    TIMEOUT_UNACCEPTED: "超时未接单",
    TIMEOUT_INCOMPLETE: "超时未完成",
    CANCELED: "已取消",
};
/** 订单状态筛选分组 */
const ORDER_STATE_FILTERS = [
    { key: "ALL", label: "全部" },
    { key: "UNACCEPTED", label: "未接单" },
    { key: "IN_PROGRESS", label: "进行中" },
    { key: "COMPLETED", label: "已完成" },
    { key: "TIMEOUT", label: "超时" },
    { key: "CANCELED", label: "已取消" },
];
/** 订单状态 → 筛选分组 */
function orderStateFilterOf(state) {
    if (state === "TIMEOUT_UNACCEPTED" || state === "TIMEOUT_INCOMPLETE")
        return "TIMEOUT";
    return state;
}
/** 状态是否落在筛选分组内 */
function matchesStateFilter(state, filter) {
    if (filter === "ALL")
        return true;
    return orderStateFilterOf(state) === filter;
}
/** 订单状态 → 标签色（与 Web 端 m-tag-* 一致） */
function orderStateMobileTone(state) {
    switch (state) {
        case "COMPLETED": return "m-tag-green";
        case "IN_PROGRESS": return "m-tag-orange";
        case "TIMEOUT_UNACCEPTED":
        case "TIMEOUT_INCOMPLETE": return "m-tag-red";
        case "CANCELED": return "m-tag-gray";
        default: return "m-tag-red";
    }
}
/** 委托类别（大厅筛选，与 Web 端完全一致） */
const CATEGORIES = ["全部", "书籍", "快递", "学习资料", "文具", "日用品", "食物外卖"];
/** 报酬档位 */
const REWARD_STEPS = [0, 8, 12, 16];
/** 校区地理范围（与 _build_geo.py 生成的 campus-geo.json 完全一致） */
const CAMPUS_BOUNDS = {
    minLon: 116.2995,
    maxLon: 116.3145,
    minLat: 39.9658,
    maxLat: 39.9730,
};
/** 通州校区地理范围（OSM way/645644236 外扩） */
const CAMPUS_BOUNDS_TONGZHOU = {
    minLon: 116.7325,
    maxLon: 116.7478,
    minLat: 39.9005,
    maxLat: 39.9094,
};
const CAMPUS_BOUNDS_BY_KEY = {
    zhongguancun: CAMPUS_BOUNDS,
    tongzhou: CAMPUS_BOUNDS_TONGZHOU,
};
/** 经纬度 → 画布坐标（与 Web 端 projectFor() 逻辑一致） */
function projectFor(campus, lon, lat, w, h, pad = 0.07) {
    const { minLon, maxLon, minLat, maxLat } = CAMPUS_BOUNDS_BY_KEY[campus] || CAMPUS_BOUNDS;
    const px = (lon - minLon) / (maxLon - minLon);
    const py = 1 - (lat - minLat) / (maxLat - minLat);
    return {
        x: (pad + px * (1 - pad * 2)) * w,
        y: (pad + py * (1 - pad * 2)) * h,
    };
}
/** 默认中关村校区 */
function project(lon, lat, w, h, pad = 0.07) {
    return projectFor("zhongguancun", lon, lat, w, h, pad);
}
/** 两点间近似步行距离（米） */
function distanceMeters(a, b) {
    const R = 6371000;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLon = ((b.lon - a.lon) * Math.PI) / 180;
    const la1 = (a.lat * Math.PI) / 180;
    const la2 = (b.lat * Math.PI) / 180;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
    return Math.round(2 * R * Math.asin(Math.sqrt(x)));
}
module.exports = {
    USE_MOCK,
    apiUrl,
    SUPPORT_EMAIL,
    SUPPORT_NAME,
    CREDIT_BASE_SCORE,
    STATUS_LABEL,
    END_TYPE_LABEL,
    RATING_LABEL,
    RATING_TEXT,
    REVIEW_CREDIT_DELTA,
    RATING_CREDIT_TEXT,
    APPEAL_STATUS_TEXT,
    APPEAL_STATUS_TONE,
    APPEAL_FILTERS,
    ORDER_STATE_LABEL,
    ORDER_STATE_FILTERS,
    orderStateFilterOf,
    matchesStateFilter,
    orderStateMobileTone,
    CATEGORIES,
    REWARD_STEPS,
    CAMPUS_BOUNDS,
    CAMPUS_BOUNDS_TONGZHOU,
    CAMPUS_BOUNDS_BY_KEY,
    projectFor,
    project,
    distanceMeters,
};
