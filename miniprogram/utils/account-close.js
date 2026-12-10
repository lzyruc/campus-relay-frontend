/**
 * 账号注销
 * ------------------------------------------------------------
 * 依据 framework/user-privacy/miniprogram-intro.md：
 *   隐私指引需包含「用户权益」板块，并说明用户可通过
 *   「通知开发者删除」路径撤回，开发者承诺收到通知后删除信息。
 *
 * 平台规则：
 *   · 注销后，本机保存的账号资料、登录态与个人信息立即清除
 *   · 账号存续期间产生且已完成的委托、接单、评价与信誉记录，
 *     属于「履行法定义务与处理历史纠纷」所需，按隐私指引的
 *     保存期限（2 年）保留，注销满 6 个月后由服务端删除或匿名化
 *   · 有进行中的委托、未处理的申诉或联系方式申请时，暂不能注销
 *
 * Web 端等价实现：src/lib/account-close.ts
 * 两侧规则保持一致，改动请同步。
 */
const { clearSession } = require("./session");
const api = require("./api");
const session = require("./session");
const storage = require("./storage");
const { KEYS } = storage;

function localCloseState(studentId) {
    const ops = storage.get(KEYS.ops, {}) || {};
    const runningTasks = Object.values(ops.acceptances || {}).filter((row) => row.acceptorId === studentId && !row.endType).length;
    const pendingAppeals = Object.values(ops.submittedAppeals || {}).filter((row) => row.appellantId === studentId && row.status === "PENDING").length;
    const pendingContacts = Object.values(ops.contactRequests || {}).filter((row) => row.targetId === studentId && row.status === "PENDING").length;
    const blockers = [];
    if (runningTasks)
        blockers.push("有进行中的委托");
    if (pendingAppeals)
        blockers.push("有待处理的申诉");
    if (pendingContacts)
        blockers.push("有待处理的联系方式申请");
    return { canClose: blockers.length === 0, blockers, runningTasks, pendingAppeals, pendingContacts };
}

function clearLocalAccount(studentId) {
    const registry = storage.get(KEYS.registry, {}) || {};
    delete registry[studentId];
    storage.set(KEYS.registry, registry);
    const ops = storage.get(KEYS.ops, {}) || {};
    for (const row of Object.values(ops.reviews || {})) {
        if (row.reviewerId === studentId)
            delete row.content;
    }
    for (const [id, row] of Object.entries(ops.submittedAppeals || {})) {
        if (row.appellantId === studentId)
            delete ops.submittedAppeals[id];
    }
    for (const [id, row] of Object.entries(ops.contactRequests || {})) {
        if (row.requesterId === studentId || row.targetId === studentId)
            delete ops.contactRequests[id];
    }
    storage.set(KEYS.ops, ops);
    storage.remove("session");
    clearSession();
}
/**
 * 检查某账号当前是否可以注销。
 * @param studentId 学号（账户主码）
 * @returns { canClose, blockers, runningTasks, pendingAppeals, pendingContacts }
 */
function checkCloseAccount(studentId) {
    const account = require("./store").readState().account;
    if ((account === null || account === void 0 ? void 0 : account.student_id) === studentId && account.close_state)
        return account.close_state;
    return localCloseState(studentId);
}
/**
 * 执行注销。
 * 清除：账号资料、登录态、评价内容、联系方式申请留言、申诉补充说明。
 * 保留：已完成委托、接单记录、信誉流水（按保存期限由服务端处理）。
 */
function closeAccount(studentId) {
    if (!studentId)
        return { ok: false, error: "未登录" };
    const state = checkCloseAccount(studentId);
    if (!state.canClose)
        return { ok: false, error: state.blockers.join("；") };
    if (!session.getToken()) {
        clearLocalAccount(studentId);
        return { ok: true };
    }
    return api.post("/me/close", {}).then(() => {
        clearLocalAccount(studentId);
        return { ok: true };
    }).catch((error) => ({ ok: false, error: error.message }));
}
module.exports = {
    checkCloseAccount,
    closeAccount,
};
