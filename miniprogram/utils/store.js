const api = require("./api");
const session = require("./session");
const mapping = require("./relay-data");
const empty = { tasks: [], acceptances: [], profiles: {}, account: null, appeals: [], contacts: {}, contact_values: {}, locations: [] };
let base = empty;
const details = new Map();
const pending = new Map();
const images = new Map();
const locks = new Set();
let identity = "";
const codeOf = (id) => "CR—" + String(id).padStart(6, "0");
function merge() {
    var _a;
    const tasks = new Map(base.tasks.map((row) => [row.task_id, row]));
    const acceptances = new Map(base.acceptances.map((row) => [row.acceptance_id, row]));
    const profiles = Object.assign({}, base.profiles);
    const contacts = Object.assign({}, base.contacts);
    const contactValues = Object.assign({}, base.contact_values);
    for (const [id, result] of details) {
        tasks.set(id, result.tasks[0]);
        for (const row of result.acceptances)
            acceptances.set(row.acceptance_id, row);
        Object.assign(profiles, result.profiles);
        delete contacts[id];
        delete contactValues[id];
        Object.assign(contacts, result.contacts);
        Object.assign(contactValues, result.contact_values);
    }
    const media = (image) => images.get(image.image_id) || "";
    const taskRows = [...tasks.values()].map((row) => mapping.taskFromApi(row, "", media));
    const acceptedRows = [...acceptances.values()].map((row) => mapping.acceptanceFromApi(row, media));
    const tasksIndexed = Object.fromEntries(taskRows.map((row) => [row.id, row]));
    const acceptsIndexed = Object.fromEntries(acceptedRows.map((row) => [row.id, row]));
    const profileMap = Object.fromEntries(Object.values(profiles).map((row) => {
        var _a;
        const own = ((_a = base.account) === null || _a === void 0 ? void 0 : _a.student_id) === row.student_id ? base.account : null;
        return [row.student_id, { id: row.student_id, name: row.name, score: row.credit_score,
                credit: row.credit_score, registeredAt: mapping.stamp(own === null || own === void 0 ? void 0 : own.registered_at),
                role: (own === null || own === void 0 ? void 0 : own.admin_id) ? "admin" : "student", contact: own === null || own === void 0 ? void 0 : own.contact, status: (own === null || own === void 0 ? void 0 : own.account_status) || "ACTIVE" }];
    }));
    const reviews = {};
    const byTask = {};
    for (const row of acceptances.values()) {
        if (((_a = row.reviews) === null || _a === void 0 ? void 0 : _a.length) && tasksIndexed[row.task_id]) {
            reviews[row.task_id] = mapping.reviewFromApi(row.reviews[0], tasksIndexed[row.task_id], acceptsIndexed[row.acceptance_id]);
        }
    }
    for (const row of acceptedRows) {
        if (!byTask[row.taskId] || (!row.endedAt || byTask[row.taskId].endedAt))
            byTask[row.taskId] = row;
    }
    return { tasks: tasksIndexed, acceptances: byTask, allAcceptances: acceptedRows, reviews,
        profiles: profileMap, account: base.account,
        contactRequests: Object.fromEntries(mapping.contactRequests({ contacts }, taskRows, acceptedRows).map((row) => [row.id, row])),
        contactValues, appeals: Object.fromEntries(base.appeals.map((row) => [row.appeal_id, mapping.appealFromApi(row)])),
        submittedAppeals: {}, topUps: {}, notifications: (base.notifications || []).map(mapping.notificationFromApi),
        creditAdjustments: (base.credit_adjustments || []).map(mapping.adjustmentFromApi), timeouts: {}, deadlineWarned: {},
        earnings: base.account ? { [base.account.student_id]: base.account.total_earned } : {},
        creditDeltas: Object.fromEntries(Object.values(profiles).map((row) => [row.student_id, row.credit_score - 100])),
        locations: base.locations.map(mapping.locationFromApi) };
}
let state = merge();
function checkIdentity() {
    const current = session.getToken();
    if (current !== identity) {
        identity = current;
        base = empty;
        details.clear();
        pending.clear();
        images.clear();
        state = merge();
    }
    return current;
}
function readState() { checkIdentity(); return state; }
function listTasks() {
    return Object.values(readState().tasks).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
}
function getTask(id) { return readState().tasks[id]; }
function acceptanceOf(id) { return readState().acceptances[id] || null; }
function activeId(id, allowEnded = false) {
    var _a;
    const task = getTask(id);
    const acceptanceId = (task === null || task === void 0 ? void 0 : task.activeAcceptanceId) || (allowEnded ? (_a = acceptanceOf(id)) === null || _a === void 0 ? void 0 : _a.id : null);
    if (!acceptanceId)
        throw new Error("当前没有可操作的接单记录");
    return acceptanceId;
}
async function preload(result, token) {
    if (!token)
        return;
    const imgs = result.tasks.flatMap((task) => { var _a, _b; return ((_b = (_a = task.package) === null || _a === void 0 ? void 0 : _a.items) === null || _b === void 0 ? void 0 : _b.flatMap((item) => item.images || [])) || []; })
        .concat(result.acceptances.flatMap((row) => row.images || []));
    await Promise.all(imgs.filter((image) => !images.has(image.image_id)).map(async (image) => {
        const local = await api.download(image.file_path);
        if (local && token === session.getToken())
            images.set(image.image_id, local);
    }));
}
function refresh(taskId) {
    const token = checkIdentity();
    const key = String(taskId || 0);
    const original = pending.get(key);
    if (original)
        return original;
    const request = api.get("/client-state", taskId ? { task_id: taskId } : undefined).then(async (data) => {
        if (token !== session.getToken())
            return readState();
        if (taskId) {
            await preload(data, token);
            if (token !== session.getToken())
                return readState();
            details.set(taskId, data);
        }
        else {
            base = data;
            require("./map-locations").replaceLocations(data.locations.map(mapping.locationFromApi));
            const newer = new Map(data.tasks.map((task) => [task.task_id, task]));
            for (const [id, old] of details) {
                const latest = newer.get(id), previous = old.tasks[0];
                if (!latest || latest.status !== previous.status || latest.active_acceptance_id !== previous.active_acceptance_id
                    || latest.reward !== previous.reward)
                    details.delete(id);
            }
        }
        state = merge();
        return state;
    }).finally(() => {
        if (pending.get(key) === request)
            pending.delete(key);
    });
    pending.set(key, request);
    return request;
}
async function perform(key, taskId, callback) {
    if (locks.has(key))
        return { ok: false, error: "正在提交，请稍候" };
    locks.add(key);
    try {
        const value = await callback();
        await refresh().catch(() => { });
        if (taskId)
            await refresh(taskId).catch(() => { });
        return Object.assign({ ok: true }, value);
    }
    catch (error) {
        if (taskId)
            await refresh(taskId).catch(() => { });
        return { ok: false, error: error.message || "操作失败，请重试" };
    }
    finally {
        locks.delete(key);
    }
}
async function createTask(input) {
    const payload = mapping.publishPayload(input);
    if (!payload.pickup_detail.trim() || !payload.delivery_detail.trim())
        throw new Error("请填写取送地点的详细地址");
    if (payload.available_from && Date.parse(payload.available_from) <= Date.now())
        throw new Error("请选择晚于当前时间的领取时间");
    const task = await api.post("/tasks", payload);
    const uploads = await Promise.allSettled(input.items.flatMap((item, index) => (item.photos || []).map((photo) => api.upload("/items/" + task.package.items[index].item_id + "/images", photo.local || photo.url))));
    await refresh().catch(() => { });
    return Object.assign(Object.assign({}, mapping.taskFromApi(task)), { attachmentFailed: uploads.some((result) => result.status === "rejected") });
}
const change = (id, action, reason) => perform(action + ":" + id, id, async () => {
    await api.post("/acceptances/" + activeId(id) + "/" + action, reason ? { reason } : {});
});
const acceptTask = (id) => perform("accept:" + id, id, () => api.post("/tasks/" + id + "/accept", {}));
const releaseAcceptor = (id) => change(id, "release", "发布者撤销本次接单");
const withdrawAcceptance = (id) => change(id, "withdraw", "接单人主动退出");
const cancelTask = (id) => perform("cancel:" + id, id, () => api.post("/tasks/" + id + "/cancel", { reason: "发布者取消委托" }));
function uploadEvidence(id, stage, photo) {
    return perform("evidence:" + id, id, async () => {
        if (!(photo === null || photo === void 0 ? void 0 : photo.local) && !(photo === null || photo === void 0 ? void 0 : photo.url))
            throw new Error("请选择凭证照片");
        const acceptanceId = activeId(id);
        await api.upload("/acceptances/" + acceptanceId + "/images?stage=" + stage
            + (stage === "PICKUP" ? "&confirm_pickup=true" : ""), photo.local || photo.url);
    });
}
const confirmDelivery = (id, by) => change(id, by === "acceptor" ? "deliver" : "confirm");
const nameOf = (profiles, id) => { var _a; return ((_a = profiles === null || profiles === void 0 ? void 0 : profiles[id]) === null || _a === void 0 ? void 0 : _a.name) || id || "对方"; };
module.exports = { readState, refresh, codeOf, nameOf, listTasks, getTask, acceptanceOf, activeId, perform,
    createTask, acceptTask, releaseAcceptor, withdrawAcceptance, cancelTask, uploadEvidence, confirmDelivery };
