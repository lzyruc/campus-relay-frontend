/**
 * 订单详情
 * ------------------------------------------------------------
 * 与 Web 端 /mobile/order/[id] 一致：
 *   · 订单信息 + 地图路线
 *   · 接单 / 释放接单 / 退出接单 / 取消委托
 *   · 上传取物与送达凭证
 *   · 双方确认
 *   · 发布人评价（满意 +1 / 一般 0 / 不满意 −3）
 *   · 联系方式交换（双方同意后才展示）
 */
const store = require("../../utils/store");
const ops = require("../../utils/store-ops");
const view = require("../../utils/view");
const users = require("../../utils/users");
const media = require("../../utils/media");
const subscribe = require("../../utils/subscribe");
const config = require("../../utils/config");
const { maskContact, copyContact } = require("../../utils/contact-mask");
const { onPrivacyAgreed, onPrivacyRejected } = require("../../utils/privacy-gate");
const { applyNav, refreshData } = require("../../utils/page-mixin");
/* 接单是否已完成（双方都确认） */
function acceptanceDone(acc) {
    return !!(acc && acc.acceptorConfirmedAt && acc.publisherConfirmedAt);
}
/* 凭证路径是否是图片（本地临时文件 / 上传后的 URL / dataURL） */
function isImagePath(path) {
    if (!path)
        return false;
    /* 本地临时文件 / 上传后的网络地址 / dataURL 才按图片展示；
       开发期的 uploads/evidence_*.svg 占位路径显示为「已上传」图标 */
    return /^(data:image|https?:|wxfile:|blob:)/i.test(path);
}
Page({
    data: {
        /* 导航栏尺寸（状态栏 / 胶囊按钮） */
        nav: {},
        statusBarHeight: 20,
        navContentHeight: 44,
        navTotalHeight: 64,
        capsuleWidth: 87,
        capsuleRight: 7,
        taskId: 0,
        task: null,
        acceptance: null,
        review: null,
        state: "",
        stateLabel: "",
        campusLabel: "中关村",
        stateTone: "",
        /* 展示数据 */
        items: [],
        events: [],
        evidence: [],
        ended: false,
        endedAt: "",
        endedLabel: "",
        expired: false,
        topUp: 0,
        totalReward: 0,
        publisherName: "",
        peerProfile: null,
        peerName: "",
        acceptorState: "",
        acceptorCardTitle: "履约操作",
        earningStatus: "",
        reviewTone: "m-tag-green",
        reviewLabel: "满意",
        reviewDelta: "+1",
        /* 身份 */
        isPublisher: false,
        isAcceptor: false,
        me: null,
        /* 接单 / 取物 / 送达 / 收货状态与按钮可见性 */
        pickedUp: false,
        acceptorConfirmed: false,
        publisherConfirmed: false,
        canAccept: false,
        canPickupUpload: false,
        canDeliveryUpload: false,
        canConfirmDelivery: false,
        canAcceptorWithdraw: false,
        canPublisherRelease: false,
        canPublisherCancel: false,
        canPublisherConfirm: false,
        waitingReceipt: false,
        pickupHint: "",
        /* 评价 */
        showReview: false,
        rating: "GOOD",
        reviewContent: "",
        ratings: [
            { key: "GOOD", label: "满意", delta: "+1", tone: "m-tag-green" },
            { key: "NEUTRAL", label: "一般", delta: "0", tone: "m-tag-gray" },
            { key: "BAD", label: "不满意", delta: "−3", tone: "m-tag-red" },
        ],
        /* 联系方式 */
        contactRequest: null,
        peerContact: "",
        peerContactRaw: "",
        showContact: false,
        /* 收到的联系方式申请（待处理） */
        inbox: [],
        /* 凭证 */
        showEvidencePicker: false,
        evidenceStage: "PICKUP",
        uploading: false,
        /* 隐私 */
        showPrivacy: false,
    },
    onLoad(query) {
        applyNav(this);
        this.setData({ taskId: Number(query.id || 0) });
    },
    onShow() {
        applyNav(this);
        this.refresh();
    },
    async refresh() {
        if (!this.data.taskId)
            return;
        await refreshData(this.data.taskId);
        const task = store.getTask(this.data.taskId);
        if (!task) {
            this.setData({ task: null });
            return;
        }
        const acc = store.acceptanceOf(task.id);
        const me = users.currentUser();
        const d = view.decorateTask(task, acc);
        const now = Date.now();
        const activeAcc = acc && acc.id === task.activeAcceptanceId && view.hasActiveAcceptance(acc) ? acc : null;
        const isPublisher = !!(me && task.publisherId === me.id);
        const isAcceptor = !!(me && activeAcc && activeAcc.acceptorId === me.id);
        const passed = view.isPastDeadline(task, now);
        const ended = ["COMPLETED", "CANCELED", "TIMEOUT_INCOMPLETE", "TIMEOUT_UNACCEPTED"].includes(d.state);
        const pickedUp = !!(acc && acc.pickedUpAt);
        const acceptorConfirmed = !!(acc && acc.acceptorConfirmedAt);
        const publisherConfirmed = !!(acc && acc.publisherConfirmedAt);
        const openAt = view.parseStamp(task.availableFrom);
        const closeAt = view.parseStamp(task.deadline);
        const tooEarly = !!(openAt && now < openAt);
        const tooLate = !!(closeAt && now >= closeAt);
        const canAccept = view.canAcceptTask(task, acc) &&
            (!me || me.id !== task.publisherId);
        const canPickupUpload = isAcceptor && task.status === "ACCEPTED" && !pickedUp && !tooEarly && !tooLate;
        const canDeliveryUpload = isAcceptor && task.status === "PICKED_UP" && pickedUp && !acceptorConfirmed;
        const canConfirmDelivery = canDeliveryUpload && acc.hasDeliveryEvidence;
        const beforePickup = !!activeAcc && task.status === "ACCEPTED" && !passed && !pickedUp;
        const canAcceptorWithdraw = isAcceptor && beforePickup;
        const canPublisherRelease = isPublisher && beforePickup;
        const canPublisherCancel = canPublisherRelease;
        const waitingReceipt = isPublisher && !!activeAcc && task.status === "CONFIRMING" && acceptorConfirmed && !publisherConfirmed;
        const canPublisherConfirm = waitingReceipt;
        const pickupHint = isAcceptor && !pickedUp && !ended
            ? tooEarly
                ? (String(task.availableFrom || "").slice(11, 16) || "可取时间") + " 后可确认取物"
                : tooLate
                    ? "已超过截止时间，无法再确认取物"
                    : ""
            : "";
        /* 接单状态文案 */
        let acceptorState = "";
        if (acc) {
            if (acc.endType)
                acceptorState = config.END_TYPE_LABEL[acc.endType] || "已结束";
            else if (acceptanceDone(acc))
                acceptorState = "已完成";
            else if (acc.acceptorConfirmedAt)
                acceptorState = "已确认送达，等待发布人确认";
            else if (acc.pickedUpAt)
                acceptorState = "已取物，等待送达";
            else
                acceptorState = "已接单，等待取物";
        }
        /* 报酬追加 */
        let topUp = 0;
        try {
            const st = store.readState();
            const item = st.topUps[String(task.id)];
            topUp = item ? Number(item.total) || 0 : 0;
        }
        catch (e) {
            topUp = 0;
        }
        const totalReward = Number(task.reward || 0) + topUp;
        /* 物品 */
        const items = (task.items || []).map((it, idx) => typeof it === "string"
            ? { id: idx, name: it, count: 1, category: "", tags: [] }
            : Object.assign({ id: idx, count: 1, category: "", tags: [] }, it));
        /* 凭证 */
        const evidence = (acc && acc.evidence ? acc.evidence : []).map((e) => ({
            caption: e.caption || (e.stage === "PICKUP" ? "取物凭证" : "送达凭证"),
            path: e.path || "",
            isImage: isImagePath(e.path || ""),
        }));
        /* 事件时间线 */
        const events = [];
        events.push({
            title: "委托已发布",
            detail: task.createdAt || task.publishedAt || "",
            done: true,
        });
        if (acc) {
            events.push({ title: "接单人已接单", detail: acc.acceptedAt || "", done: true });
            events.push({
                title: "已取物",
                detail: acc.pickedUpAt || "等待接单上传取物凭证",
                done: !!acc.pickedUpAt,
            });
            events.push({
                title: "已确认送达",
                detail: acc.acceptorConfirmedAt || "等待接单人确认送达",
                done: !!acc.acceptorConfirmedAt,
            });
            events.push({
                title: "完成",
                detail: acc.publisherConfirmedAt || (acc.endType === "COMPLETED" ? acc.endedAt : "等待发布人确认收货"),
                done: acc.endType === "COMPLETED",
            });
            if (acc.endType && acc.endType !== "COMPLETED") {
                events.push({
                    title: "订单结束",
                    detail: (config.END_TYPE_LABEL[acc.endType] || "已结束") +
                        (acc.endReason ? " · " + acc.endReason : ""),
                    done: true,
                });
            }
        }
        else if (task.status === "EXPIRED") {
            events.push({ title: "到期结束", detail: "超过截止时间无人接单", done: true });
        }
        else if (task.status === "CANCELED") {
            events.push({ title: "已取消", detail: task.cancelReason || "", done: true });
        }
        /* 评价 */
        const review = ops.reviewOf(task.id);
        const reviewTone = review
            ? review.rating === "GOOD"
                ? "m-tag-green"
                : review.rating === "BAD"
                    ? "m-tag-red"
                    : "m-tag-gray"
            : "m-tag-gray";
        const reviewLabel = review ? config.RATING_TEXT[review.rating] || "" : "";
        const reviewDelta = review
            ? (config.REVIEW_CREDIT_DELTA[review.rating] > 0 ? "+" : "") +
                config.REVIEW_CREDIT_DELTA[review.rating]
            : "";
        /* 发布人 / 对方资料 */
        const publisherProfile = users.publicProfile(task.publisherId);
        const publisherName = publisherProfile ? publisherProfile.name : task.publisherId;
        let peerProfile = null;
        let peerName = "";
        let contactRequest = null;
        let peerContact = "";
        let peerContactRaw = "";
        if (acc && me) {
            const peerId = me.id === task.publisherId ? acc.acceptorId : task.publisherId;
            const p = users.publicProfile(peerId);
            const accepted = ops.acceptedOf(peerId);
            peerProfile = {
                id: peerId,
                name: p ? p.name : peerId,
                score: config.CREDIT_BASE_SCORE + ops.creditDeltaOf(peerId),
                accepted: accepted.length,
                completed: accepted.filter((a) => a.endType === "COMPLETED").length,
            };
            peerName = peerProfile.name;
            contactRequest = ops.contactRequestOf(task.id, me.id, peerId);
            if (contactRequest && contactRequest.status === "APPROVED") {
                peerContactRaw = users.contactOf(peerId, task.id);
                peerContact = maskContact(peerContactRaw);
            }
        }
        const contactApproved = !!(contactRequest && contactRequest.status === "APPROVED");
        const contactPending = !!(contactRequest && contactRequest.status === "PENDING");
        const contactRejected = !!(contactRequest && contactRequest.status === "REJECTED");
        /* 收益状态 */
        const earningStatus = !acc
            ? "尚未接单"
            : acc.endType === "COMPLETED"
                ? "已计入接单人累计报酬"
                : acc.endType
                    ? "未结算（" + (config.END_TYPE_LABEL[acc.endType] || "已结束") + "）"
                    : "待双方确认后计入";
        /* 凭证阶段：取物后自动切到送达 */
        let evidenceStage = this.data.evidenceStage;
        if (pickedUp && !acceptorConfirmed)
            evidenceStage = "DELIVERY";
        else if (!pickedUp)
            evidenceStage = "PICKUP";
        if (evidenceStage !== "PICKUP" && evidenceStage !== "DELIVERY")
            evidenceStage = "PICKUP";
        this.setData({
            task: d,
            acceptance: acc,
            review: review,
            state: d.state,
            stateLabel: d.stateLabel,
            campusLabel: (d.campus || "zhongguancun") === "tongzhou" ? "通州" : "中关村",
            stateTone: d.stateTone,
            items: items,
            events: events,
            evidence: evidence,
            ended: ended,
            endedAt: acc ? acc.endedAt || "" : task.canceledAt || "",
            endedLabel: acc && acc.endType
                ? config.END_TYPE_LABEL[acc.endType] || d.stateLabel
                : d.stateLabel,
            expired: passed,
            topUp: topUp,
            totalReward: totalReward,
            publisherName: publisherName,
            peerProfile: peerProfile,
            peerName: peerName,
            acceptorState: acceptorState,
            acceptorCardTitle: activeAcc ? "履约操作" : "接单情况",
            earningStatus: earningStatus,
            reviewTone: reviewTone,
            reviewLabel: reviewLabel,
            reviewDelta: reviewDelta,
            isPublisher: isPublisher,
            isAcceptor: isAcceptor,
            me: me,
            pickedUp: pickedUp,
            acceptorConfirmed: acceptorConfirmed,
            publisherConfirmed: publisherConfirmed,
            canAccept: canAccept,
            canPickupUpload: canPickupUpload,
            canDeliveryUpload: canDeliveryUpload,
            canConfirmDelivery: canConfirmDelivery,
            canAcceptorWithdraw: canAcceptorWithdraw,
            canPublisherRelease: canPublisherRelease,
            canPublisherCancel: canPublisherCancel,
            canPublisherConfirm: canPublisherConfirm,
            waitingReceipt: waitingReceipt,
            pickupHint: pickupHint,
            evidenceStage: evidenceStage,
            contactRequest: contactRequest,
            contactApproved: contactApproved,
            contactPending: contactPending,
            contactRejected: contactRejected,
            peerContact: peerContact,
            peerContactRaw: peerContactRaw,
            inbox: me ? this.buildInbox(me) : [],
        });
    },
    /** 我收到的联系方式申请（带委托编号与标题） */
    buildInbox(me) {
        return ops.contactRequestsFor(me.id).map((r) => {
            const t = store.getTask(r.taskId);
            const p = users.publicProfile(r.requesterId);
            return {
                id: r.id,
                name: p ? p.name : r.requesterId,
                createdAt: r.createdAt,
                code: t ? store.codeOf(t.id) : "",
                taskTitle: t ? t.title : "",
            };
        });
    },
    /* ---------- 操作 ---------- */
    async onAccept() {
        const me = this.data.me;
        if (!me) {
            wx.navigateTo({ url: "/pages/login/login" });
            return;
        }
        if (!this.data.canAccept) {
            wx.showToast({ title: "这一单当前不可接单", icon: "none" });
            return;
        }
        const res = await store.acceptTask(this.data.taskId, me.id, users.allProfiles());
        if (!res.ok) {
            wx.showToast({ title: res.error, icon: "none" });
            return;
        }
        wx.showToast({ title: "接单成功", icon: "success" });
        /* 订阅订单进度与超时提醒 */
        subscribe.requestSubscribe(subscribe.SUBSCRIBE_PRESETS.accept);
        this.refresh();
    },
    async onRelease() {
        const me = this.data.me;
        if (!me)
            return;
        if (!this.data.canPublisherRelease) {
            wx.showToast({ title: "当前阶段不能取消接单", icon: "none" });
            return;
        }
        const res = await store.releaseAcceptor(this.data.taskId, me.id, users.allProfiles());
        if (!res.ok) {
            wx.showToast({ title: res.error, icon: "none" });
            return;
        }
        wx.showToast({ title: "已取消接单", icon: "success" });
        this.refresh();
    },
    onWithdraw() {
        const me = this.data.me;
        if (!me)
            return;
        if (!this.data.canAcceptorWithdraw) {
            wx.showToast({ title: "已取物，不能再退出接单", icon: "none" });
            return;
        }
        wx.showModal({
            title: "退出接单",
            content: "退出后这一单将重新放回待接单状态，你的信誉分会 −5。确定退出吗？",
            confirmColor: "#ae112a",
            success: async (r) => {
                if (!r.confirm)
                    return;
                const res = await store.withdrawAcceptance(this.data.taskId, me.id, users.allProfiles());
                if (!res.ok) {
                    wx.showToast({ title: res.error, icon: "none" });
                    return;
                }
                wx.showToast({ title: "已退出接单", icon: "success" });
                this.refresh();
            },
        });
    },
    onCancelTask() {
        const me = this.data.me;
        if (!me)
            return;
        if (!this.data.canPublisherCancel) {
            wx.showToast({ title: "已取物，不能再取消委托", icon: "none" });
            return;
        }
        wx.showModal({
            title: "取消委托",
            content: "取消后信誉分会 −5，接单人的接单也会结束。确定取消吗？",
            confirmColor: "#ae112a",
            success: async (r) => {
                if (!r.confirm)
                    return;
                const res = await store.cancelTask(this.data.taskId, me.id, users.allProfiles());
                if (!res.ok) {
                    wx.showToast({ title: res.error, icon: "none" });
                    return;
                }
                wx.showToast({ title: "已取消委托", icon: "success" });
                this.refresh();
            },
        });
    },
    /* ---------- 凭证 ---------- */
    /** 切换凭证阶段（取物 / 送达） */
    onEvidenceStageTap(e) {
        const stage = e.currentTarget.dataset.stage;
        if (stage !== "PICKUP" && stage !== "DELIVERY")
            return;
        this.setData({ evidenceStage: stage });
    },
    /** 滚动到凭证区（已结束订单看凭证与收益） */
    onGoEvidence() {
        wx.pageScrollTo({ selector: ".od-ev-section", duration: 300 });
    },
    /**
     * 打开上传弹窗。
     * 直接使用页面保存的 evidenceStage，不再从按钮的 data-stage 读取
     * （按钮本身没有该属性，之前会把它覆盖成 undefined）。
     */
    onEvidenceTap() {
        const stage = this.data.evidenceStage;
        if (stage !== "PICKUP" && stage !== "DELIVERY") {
            wx.showToast({ title: "请先选择取物或送达凭证", icon: "none" });
            return;
        }
        if (stage === "PICKUP" && !this.data.canPickupUpload) {
            wx.showToast({ title: this.data.pickupHint || "现在还不能上传取物凭证", icon: "none" });
            return;
        }
        if (stage === "DELIVERY" && !this.data.canDeliveryUpload) {
            wx.showToast({ title: "请先确认取物，再上传送达凭证", icon: "none" });
            return;
        }
        this.setData({ showEvidencePicker: true });
    },
    onEvidenceCancel() {
        this.setData({ showEvidencePicker: false });
    },
    onEvidenceConfirm() {
        const stage = this.data.evidenceStage;
        const me = this.data.me;
        if (!me) {
            wx.navigateTo({ url: "/pages/login/login" });
            return;
        }
        if (stage !== "PICKUP" && stage !== "DELIVERY") {
            wx.showToast({ title: "请先选择取物或送达凭证", icon: "none" });
            return;
        }
        if (stage === "PICKUP" && !this.data.canPickupUpload) {
            wx.showToast({ title: this.data.pickupHint || "现在还不能上传取物凭证", icon: "none" });
            return;
        }
        if (stage === "DELIVERY" && !this.data.canDeliveryUpload) {
            wx.showToast({ title: "请先确认取物，再上传送达凭证", icon: "none" });
            return;
        }
        this.setData({ showEvidencePicker: false, uploading: true });
        return media
            .pickAndUpload("evidence", 1)
            .then(async (files) => {
            if (!files.length) {
                this.setData({ uploading: false });
                return;
            }
            const res = await store.uploadEvidence(this.data.taskId, stage, files[0], users.allProfiles());
            this.setData({ uploading: false });
            if (!res.ok) {
                wx.showToast({ title: res.error, icon: "none" });
                return;
            }
            wx.showToast({ title: "凭证已上传", icon: "success" });
            subscribe.requestSubscribe(subscribe.SUBSCRIBE_PRESETS.evidence);
            this.refresh();
        })
            .catch((err) => {
            this.setData({ uploading: false });
            wx.showToast({ title: err.message || "上传失败", icon: "none" });
        });
    },
    /* ---------- 确认 ---------- */
    async onConfirm(e) {
        const by = e.currentTarget.dataset.by;
        if (by === "acceptor" && !this.data.canConfirmDelivery) {
            wx.showToast({ title: "请先确认取物，再确认送达", icon: "none" });
            return;
        }
        if (by === "publisher" && !this.data.canPublisherConfirm) {
            wx.showToast({ title: "当前不在等待收货状态", icon: "none" });
            return;
        }
        const res = await store.confirmDelivery(this.data.taskId, by, users.allProfiles());
        if (!res.ok) {
            wx.showToast({ title: res.error, icon: "none" });
            return;
        }
        wx.showToast({ title: "已确认", icon: "success" });
        subscribe.requestSubscribe(subscribe.SUBSCRIBE_PRESETS.confirm);
        this.refresh();
    },
    /* ---------- 评价 ---------- */
    onOpenReview() {
        this.setData({ showReview: true, rating: "GOOD", reviewContent: "" });
    },
    onCloseReview() {
        this.setData({ showReview: false });
    },
    onRatingTap(e) {
        this.setData({ rating: e.currentTarget.dataset.key });
    },
    onReviewContent(e) {
        this.setData({ reviewContent: e.detail.value });
    },
    async onSubmitReview() {
        const me = this.data.me;
        if (!me)
            return;
        const res = await ops.submitReview({
            taskId: this.data.taskId,
            reviewerId: me.id,
            rating: this.data.rating,
            content: this.data.reviewContent,
        }, users.allProfiles());
        if (!res.ok) {
            wx.showToast({ title: res.error, icon: "none" });
            return;
        }
        this.setData({ showReview: false });
        wx.showToast({ title: "评价已提交", icon: "success" });
        this.refresh();
    },
    /* ---------- 联系方式 ---------- */
    async onRequestContact() {
        const me = this.data.me;
        if (!me) {
            wx.navigateTo({ url: "/pages/login/login" });
            return;
        }
        const task = store.getTask(this.data.taskId);
        const acc = store.acceptanceOf(this.data.taskId);
        if (!acc)
            return;
        const peerId = me.id === task.publisherId ? acc.acceptorId : task.publisherId;
        const res = await ops.requestContact(this.data.taskId, me.id, peerId, "", users.allProfiles());
        if (!res.ok) {
            wx.showToast({ title: res.error, icon: "none" });
            return;
        }
        wx.showToast({ title: "申请已发送", icon: "success" });
        subscribe.requestSubscribe(["CONTACT_REQUEST"]);
        this.refresh();
    },
    /** 处理收到的联系方式申请（同意 / 拒绝） */
    async onResolveInbox(e) {
        const me = this.data.me;
        const id = e.currentTarget.dataset.id;
        const status = e.currentTarget.dataset.status;
        if (!me || !id)
            return;
        const res = await ops.resolveContactRequest(id, status, me.id, users.allProfiles());
        if (!res.ok) {
            wx.showToast({ title: res.error, icon: "none" });
            return;
        }
        wx.showToast({
            title: status === "APPROVED" ? "已同意交换" : "已拒绝",
            icon: "success",
        });
        this.refresh();
    },
    async onResolveContact(e) {
        const me = this.data.me;
        const status = e.currentTarget.dataset.status;
        const req = this.data.contactRequest;
        if (!req || !me)
            return;
        const res = await ops.resolveContactRequest(req.id, status, me.id, users.allProfiles());
        if (!res.ok) {
            wx.showToast({ title: res.error, icon: "none" });
            return;
        }
        wx.showToast({
            title: status === "APPROVED" ? "已同意交换" : "已拒绝",
            icon: "success",
        });
        this.refresh();
    },
    /** 复制完整联系方式（用户主动操作） */
    onCopyContact() {
        const raw = this.data.peerContactRaw;
        if (!raw) {
            wx.showToast({ title: "对方还没有填写联系方式", icon: "none" });
            return;
        }
        copyContact(raw).then((res) => {
            wx.showToast({
                title: res.ok ? "已复制，去微信粘贴给对方" : res.error || "复制失败",
                icon: res.ok ? "success" : "none",
            });
        });
    },
    /* ---------- 申诉 ---------- */
    onGoAppeal() {
        const me = users.currentUser();
        const taskId = this.data.taskId;
        const participated = me && (this.data.isPublisher || ops.acceptedOf(me.id).some((a) => a.taskId === taskId));
        wx.navigateTo({ url: "/pages/appeal/appeal" + (participated ? "?taskId=" + taskId : "") });
    },
    onPrivacyAgree() {
        onPrivacyAgreed(this);
    },
    onPrivacyReject() {
        onPrivacyRejected(this);
    },
    /** 阻止遮罩层上的滑动穿透 */
    noop() { },
    /** 回首页 */
    onGoHome() {
        wx.switchTab({ url: "/pages/index/index" });
    },
    /** 返回上一页 */
    onBack() {
        const pages = getCurrentPages();
        if (pages.length > 1) {
            wx.navigateBack();
            return;
        }
        wx.switchTab({ url: "/pages/orders/orders" });
    },
});
