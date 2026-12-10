/* Wire format shared by the two clients. */
const pad = (id) => String(id).padStart(6, "0");
const stamp = (value) => {
    if (!value)
        return "";
    const millis = Date.parse(value);
    return Number.isFinite(millis) ? new Date(millis + 28800000).toISOString().slice(0, 19).replace("T", " ") : "";
};
const toIso = (value) => {
    if (!value)
        return null;
    const text = value.trim();
    return /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?$/.test(text)
        ? text.replace(" ", "T") + (text.length === 16 ? ":00" : "") + "+08:00" : text;
};
function taskFromApi(row, zone = "", media = (image) => image.file_path) {
    var _a, _b, _c, _d;
    const items = (((_a = row.package) === null || _a === void 0 ? void 0 : _a.items) || []).map((item) => {
        const images = (item.images || []).map(media).filter(Boolean);
        return { id: item.item_id, name: item.name, category: item.category, count: item.quantity,
            desc: item.description || "", detail: item.location_detail || "", tags: (item.precautions || "").split("、").filter(Boolean),
            images, photos: images };
    });
    return { id: row.task_id, code: "CR—" + pad(row.task_id), publisherId: row.publisher_id, campus: row.campus || "zhongguancun",
        title: row.title, desc: row.description || "", reward: row.reward,
        pickupId: row.pickup_location_id, deliveryId: row.delivery_location_id,
        pickupDetail: row.pickup_detail || "", deliveryDetail: row.delivery_detail || "",
        publishedAt: stamp(row.published_at), createdAt: stamp(row.published_at),
        availableFrom: stamp(row.available_from), deadline: stamp(row.deadline),
        status: row.status, expiryReason: row.expiry_reason || null, activeAcceptanceId: row.active_acceptance_id,
        canceledAt: stamp(row.canceled_at), cancelReason: row.cancel_reason || "",
        packageName: ((_b = row.package) === null || _b === void 0 ? void 0 : _b.package_name) || "", zone, items,
        category: ((_c = items[0]) === null || _c === void 0 ? void 0 : _c.category) || "其他", tags: ((_d = items[0]) === null || _d === void 0 ? void 0 : _d.tags) || [] };
}
function acceptanceFromApi(row, media = (image) => image.file_path) {
    return { id: row.acceptance_id, taskId: row.task_id, acceptorId: row.acceptor_id,
        acceptedAt: stamp(row.accepted_at), pickedUpAt: stamp(row.picked_up_at),
        acceptorConfirmedAt: stamp(row.acceptor_confirmed_at), publisherConfirmedAt: stamp(row.publisher_confirmed_at),
        endedAt: stamp(row.ended_at), endType: row.end_type || "", endReason: row.end_reason || "",
        hasDeliveryEvidence: (row.images || []).some((i) => i.evidence_stage === "DELIVERY"),
        evidence: (row.images || []).map((i) => ({ stage: i.evidence_stage, path: media(i), url: media(i), caption: i.caption || "" })).filter((i) => i.path) };
}
function locationFromApi(row) {
    return { id: row.location_id, name: row.name, lon: row.longitude, lat: row.latitude, type: row.location_type,
        desc: row.description || "", aliases: row.aliases || [], openTaskCount: row.open_task_count || 0,
        campus: row.campus || "zhongguancun", zone: row.zone || undefined };
}
function appealFromApi(row) {
    return { id: row.appeal_id, appellantId: row.appellant_id, taskId: row.task_id, targetTransactionId: null,
        targetCreditId: null, reason: row.reason, evidence: row.evidence || "", createdAt: stamp(row.created_at),
        status: row.status, reviewerId: row.reviewer_id == null ? "" : String(row.reviewer_id), resolution: row.resolution || "",
        reviewedAt: stamp(row.reviewed_at), canReview: !!row.can_review };
}
function notificationFromApi(row) {
    return { id: "server-" + row.notification_id, userId: row.student_id, kind: row.kind, title: row.title,
        body: row.body, taskId: row.task_id, createdAt: stamp(row.created_at), read: !!row.read_at,
        delta: row.score_change == null ? undefined : row.score_change };
}
function adjustmentFromApi(row) {
    return { id: row.credit_ledger_id, studentId: row.student_id, delta: row.score_change,
        reason: row.reason, operatorId: String(row.admin_id), createdAt: stamp(row.created_at) };
}
function reviewFromApi(row, task, acceptance) {
    return { id: row.review_id, taskId: task.id, acceptanceId: acceptance.id, reviewerId: task.publisherId,
        revieweeId: acceptance.acceptorId, rating: row.rating, content: row.content || "", createdAt: stamp(row.created_at),
        status: row.status };
}
function contactRequests(state, tasks, acceptances) {
    const tasksById = new Map(tasks.map((row) => [row.id, row]));
    const active = new Map(acceptances.filter((row) => !row.endedAt).map((row) => [row.taskId, row]));
    const all = [];
    for (const [taskKey, contact] of Object.entries(state.contacts)) {
        const taskId = Number(taskKey);
        const task = tasksById.get(taskId);
        const acceptance = active.get(taskId);
        if (!task || !acceptance)
            continue;
        for (const [direction, row] of [["incoming", contact.incoming], ["outgoing", contact.outgoing]]) {
            if (!row)
                continue;
            all.push({ id: acceptance.id * 2 + (direction === "incoming" ? 1 : 0),
                acceptanceId: acceptance.id, taskId, requesterId: row.requester_id,
                targetId: row.requester_id === task.publisherId ? acceptance.acceptorId : task.publisherId,
                status: row.status, message: "", createdAt: stamp(row.requested_at), resolvedAt: stamp(row.responded_at) });
        }
    }
    return all;
}
function publishPayload(input) {
    return { campus: input.campus === "tongzhou" ? "tongzhou" : "zhongguancun",
        title: input.title.trim(), description: input.description || null, reward: Number(input.reward),
        pickup_location_id: Number(input.pickupId), delivery_location_id: Number(input.deliveryId),
        pickup_detail: input.pickupDetail, delivery_detail: input.deliveryDetail,
        available_from: toIso(input.availableFrom), deadline: toIso(input.deadline),
        items: input.items.map((item) => ({ item_id: item.serverId || undefined, name: item.name, category: item.category, quantity: item.count || 1,
            description: item.desc || null, precautions: (item.tags || []).join("、") || null })) };
}
module.exports = { taskFromApi, acceptanceFromApi, locationFromApi, appealFromApi, reviewFromApi, contactRequests, publishPayload, notificationFromApi, adjustmentFromApi, stamp };
