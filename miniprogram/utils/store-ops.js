const api = require("./api");
const store = require("./store");
const read = store.readState;
const reviewOf = (id) => read().reviews[id] || null;
const reviewsOfStudent = (id) => Object.values(read().reviews).filter((row) => row.revieweeId === id);
function submitReview(input) {
    return store.perform("review:" + input.taskId, input.taskId, async () => {
        await api.post("/acceptances/" + store.activeId(input.taskId, true) + "/review", { rating: input.rating, content: input.content || "" });
        return { creditDelta: { GOOD: 1, NEUTRAL: 0, BAD: -3 }[input.rating] };
    });
}
function topUpReward(id, publisher, amount) {
    return store.perform("reward:" + id, id, async () => {
        const task = store.getTask(id);
        if (!task)
            throw new Error("找不到委托");
        await api.post("/tasks/" + id + "/reward", { reward: task.reward + amount });
    });
}
function requestContact(id) {
    return store.perform("contact:" + id, id, () => api.post("/acceptances/" + store.activeId(id) + "/contact-requests", {}));
}
function resolveContactRequest(id, status) {
    const row = read().contactRequests[id];
    return store.perform("respond:" + id, row === null || row === void 0 ? void 0 : row.taskId, () => {
        if (!row)
            throw new Error("找不到该联系方式申请");
        return api.post("/acceptances/" + row.acceptanceId + "/contact-requests/respond", { decision: status === "APPROVED" ? "APPROVE" : "REJECT" });
    });
}
const contactRequestOf = (taskId, requesterId, targetId) => Object.values(read().contactRequests).find((row) => row.taskId === taskId && row.requesterId === requesterId && row.targetId === targetId) || null;
const contactRequestsFor = (id) => Object.values(read().contactRequests).filter((row) => row.targetId === id && row.status === "PENDING");
function submitAppeal(input) {
    return store.perform("appeal:" + input.taskId, undefined, async () => {
        if (!input.taskId)
            throw new Error("请选择要申诉的订单");
        const appeal = await api.post("/appeals", { task_id: Number(input.taskId), reason: input.reason,
            evidence: input.evidence || "" });
        return { id: appeal.appeal_id };
    });
}
const allAppeals = () => Object.values(read().appeals).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
const appealsOf = (id) => allAppeals().filter((row) => row.appellantId === id);
function decideAppeal(id, status, resolution) {
    return store.perform("decide:" + id, undefined, async () => {
        if (status !== "APPROVED" && status !== "REJECTED")
            throw new Error("后端当前仅支持通过或驳回申诉");
        await api.post("/admin/appeals/" + id + "/review", { decision: status === "APPROVED" ? "APPROVE" : "REJECT", resolution });
    });
}
function adjustCredit(id, delta, reason) {
    return store.perform("credit:" + id, undefined, async () => {
        const row = await api.post("/admin/credit-adjustments", { student_id: id, delta, reason });
        return { adjustment: { delta: row.score_change } };
    });
}
const creditAdjustmentsOf = (id) => read().creditAdjustments.filter((row) => row.studentId === id);
const earningsOf = (id) => read().earnings[id] || 0;
const creditDeltaOf = (id) => read().creditDeltas[id] || 0;
const tasksOf = (id) => store.listTasks().filter((task) => task.publisherId === id);
const acceptedOf = (id) => read().allAcceptances.filter((row) => row.acceptorId === id).sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt));
module.exports = { submitReview, reviewOf, reviewsOfStudent, topUpReward, requestContact, resolveContactRequest, contactRequestOf,
    contactRequestsFor, submitAppeal, appealsOf, allAppeals, decideAppeal, adjustCredit, creditAdjustmentsOf,
    earningsOf, creditDeltaOf, tasksOf, acceptedOf, refresh: store.refresh };
