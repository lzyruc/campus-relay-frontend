/**
 * 申诉与处理
 * ------------------------------------------------------------
 * 与 Web 端 /mobile/appeal 一致：
 *   · 普通用户与管理员都可以提交申诉
 *   · 管理员看全部申诉，普通用户只看自己的
 *   · 管理员可以写一句话回复（REPLIED）/ 判成立 / 判不成立
 *   · 管理员可以调整信誉分（留痕 + 推「信誉分变动」提醒）
 */
const ops = require("../../utils/store-ops");
const users = require("../../utils/users");
const store = require("../../utils/store");
const { APPEAL_STATUS_TEXT, APPEAL_STATUS_TONE, APPEAL_FILTERS, CREDIT_BASE_SCORE } = require("../../utils/config");
const { applyNav, refreshData } = require("../../utils/page-mixin");
Page({
    data: {
        /* 导航栏尺寸（状态栏 / 胶囊按钮） */
        nav: {},
        statusBarHeight: 20,
        navContentHeight: 44,
        navTotalHeight: 64,
        capsuleWidth: 87,
        capsuleRight: 7,
        /* 申诉 */
        filters: APPEAL_FILTERS,
        filter: "ALL",
        filterCounts: {},
        list: [],
        current: null,
        selectedId: null,
        /* 提交表单 */
        taskId: null,
        taskCode: "",
        taskTitle: "",
        taskLocked: false,
        taskOptions: [],
        taskIndex: -1,
        reason: "",
        evidence: "",
        /* 管理员 */
        isAdmin: false,
        loggedIn: false,
        reply: "",
        notice: null,
        /* 信誉分管理 */
        creditQuery: "",
        creditUsers: [],
        creditTarget: "",
        creditTargetName: "",
        creditDelta: 1,
        creditReason: "",
        creditNotice: null,
        creditQuick: [1, 2, 5, 10],
    },
    onLoad(query) {
        applyNav(this);
        const taskId = query && query.taskId ? Number(query.taskId) : null;
        const task = taskId ? store.getTask(taskId) : null;
        this.setData({
            taskId: taskId,
            /*
             * 从订单详情进入时自动关联当前订单（taskLocked = true）；
             * 从申诉中心进入时 taskId 为空，由用户在选择框里选。
             */
            taskLocked: !!taskId,
            taskCode: task ? store.codeOf(task.id) : taskId ? "该订单已不存在" : "",
            taskTitle: task ? task.title : "",
        });
    },
    async onShow() {
        await refreshData();
        applyNav(this);
        this.reload();
    },
    /** 重新载入全部数据（申诉列表 / 详情 / 信誉分管理） */
    reload() {
        var _a;
        const user = users.currentUser();
        const isAdmin = user ? users.isAdmin(user.id) : false;
        const profiles = users.allProfiles();
        const all = ops.allAppeals().map((a) => {
            const p = profiles[a.appellantId];
            return Object.assign({}, a, {
                appellantName: (p && p.name) || a.appellantId,
                statusText: APPEAL_STATUS_TEXT[a.status] || a.status || "待处理",
                tone: APPEAL_STATUS_TONE[a.status] || "m-tag-gray",
            });
        });
        /* 管理员看全部，普通用户只看自己的 */
        const scoped = !user ? [] : isAdmin ? all : all.filter((a) => a.appellantId === user.id);
        const counts = { ALL: scoped.length };
        APPEAL_FILTERS.forEach((f) => {
            if (f.key === "ALL")
                return;
            counts[f.key] = scoped.filter((a) => a.status === f.key).length;
        });
        const taskOptions = user ? this.buildTaskOptions(user.id) : [];
        const selected = taskOptions.find((t) => t.id === this.data.taskId);
        const linked = this.data.taskLocked ? store.getTask(this.data.taskId) : selected;
        const filter = this.data.filter;
        const list = filter === "ALL" ? scoped : scoped.filter((a) => a.status === filter);
        /* 详情：优先选中的那条，否则选列表第一条 */
        const picked = list.find((a) => a.id === this.data.selectedId) || list[0] || null;
        this.setData({
            loggedIn: !!user,
            isAdmin: isAdmin,
            filterCounts: counts,
            list: list,
            current: picked,
            selectedId: picked ? picked.id : null,
            taskOptions,
            taskIndex: selected ? taskOptions.indexOf(selected) : -1,
            taskId: this.data.taskLocked ? this.data.taskId : (_a = selected === null || selected === void 0 ? void 0 : selected.id) !== null && _a !== void 0 ? _a : null,
            taskCode: linked ? store.codeOf(linked.id) : this.data.taskLocked ? store.codeOf(this.data.taskId) : "",
            taskTitle: (linked === null || linked === void 0 ? void 0 : linked.title) || "",
        });
        if (isAdmin)
            this.refreshCreditUsers();
    },
    /** 本人发布过或接过的订单（含历史订单），供申诉选择 */
    buildTaskOptions(studentId) {
        const acceptedTasks = new Set(ops.acceptedOf(studentId).map((row) => row.taskId));
        return store.listTasks()
            .filter((task) => task.publisherId === studentId || acceptedTasks.has(task.id))
            .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
            .map((t) => ({
            id: t.id,
            code: store.codeOf(t.id),
            title: t.title,
            label: store.codeOf(t.id) + " · " + t.title,
        }));
    },
    /** 从申诉中心选择关联订单 */
    onPickTask(e) {
        const idx = Number(e.detail.value);
        const t = this.data.taskOptions[idx];
        if (!t)
            return;
        this.setData({
            taskId: t.id,
            taskIndex: idx,
            taskCode: t.code,
            taskTitle: t.title,
        });
    },
    /* ---------- 筛选 ---------- */
    onFilterTap(e) {
        this.setData({ filter: e.currentTarget.dataset.key });
        this.reload();
    },
    onSelectAppeal(e) {
        this.setData({ selectedId: e.currentTarget.dataset.id });
        this.reload();
    },
    /* ---------- 提交申诉 ---------- */
    onReasonInput(e) {
        this.setData({ reason: e.detail.value });
    },
    onEvidenceInput(e) {
        this.setData({ evidence: e.detail.value });
    },
    async onSubmit() {
        const user = users.currentUser();
        if (!user) {
            wx.navigateTo({ url: "/pages/login/login" });
            return;
        }
        if (!this.data.taskId) {
            wx.showToast({ title: "请选择要关联的订单", icon: "none" });
            return;
        }
        if (!this.data.reason.trim()) {
            wx.showToast({ title: "请填写申诉理由", icon: "none" });
            return;
        }
        const result = await ops.submitAppeal({
            appellantId: user.id,
            reason: this.data.reason,
            evidence: this.data.evidence,
            taskId: this.data.taskId,
        });
        if (!result.ok) {
            wx.showToast({ title: result.error, icon: "none" });
            return;
        }
        wx.showToast({ title: "已提交，等待处理", icon: "success" });
        this.setData({ reason: "", evidence: "" });
        this.reload();
    },
    /* ---------- 管理员：回复 ---------- */
    onReplyInput(e) {
        this.setData({ reply: e.detail.value });
    },
    async onSendReply() {
        const user = users.currentUser();
        if (!this.data.reply.trim()) {
            this.setData({ notice: { kind: "err", text: "请先写下回复内容" } });
            return;
        }
        const res = await ops.decideAppeal(this.data.current.id, "REPLIED", this.data.reply.trim(), user ? user.id : "", users.allProfiles());
        if (!res.ok) {
            this.setData({ notice: { kind: "err", text: res.error } });
            return;
        }
        this.setData({ reply: "", notice: { kind: "ok", text: "回复已发送给申诉人" } });
        this.reload();
    },
    async onApprove() {
        const user = users.currentUser();
        const res = await ops.decideAppeal(this.data.current.id, "APPROVED", "申诉成立：恢复被扣信誉分。", user ? user.id : "", users.allProfiles());
        if (!res.ok) {
            this.setData({ notice: { kind: "err", text: res.error } });
            return;
        }
        this.setData({ notice: { kind: "ok", text: "已记录处理结论：申诉成立" } });
        this.reload();
    },
    async onReject() {
        const user = users.currentUser();
        const res = await ops.decideAppeal(this.data.current.id, "REJECTED", "申诉不成立：维持原判定，申诉结束。", user ? user.id : "", users.allProfiles());
        if (!res.ok) {
            this.setData({ notice: { kind: "err", text: res.error } });
            return;
        }
        this.setData({ notice: { kind: "ok", text: "已记录处理结论：申诉不成立" } });
        this.reload();
    },
    /* ---------- 管理员：信誉分管理 ---------- */
    refreshCreditUsers() {
        const profiles = users.allProfiles();
        const q = (this.data.creditQuery || "").trim().toLowerCase();
        const list = Object.keys(profiles)
            .map((k) => {
            const p = profiles[k];
            const delta = ops.creditDeltaOf(p.id);
            return {
                id: p.id,
                name: p.name,
                score: CREDIT_BASE_SCORE + delta,
            };
        })
            .filter((x) => {
            if (!q)
                return true;
            return x.id.toLowerCase().indexOf(q) >= 0 || x.name.toLowerCase().indexOf(q) >= 0;
        });
        this.setData({ creditUsers: list });
    },
    onCreditQueryInput(e) {
        this.setData({ creditQuery: e.detail.value });
        this.refreshCreditUsers();
    },
    onCreditPick(e) {
        const id = e.currentTarget.dataset.id;
        const profiles = users.allProfiles();
        const key = Object.keys(profiles).find((k) => profiles[k].id === id);
        this.setData({
            creditTarget: id,
            creditTargetName: key ? profiles[key].name : id,
            creditNotice: null,
        });
    },
    onCreditDeltaInput(e) {
        this.setData({ creditDelta: e.detail.value });
    },
    onCreditQuickTap(e) {
        this.setData({ creditDelta: e.currentTarget.dataset.value });
    },
    onCreditReasonInput(e) {
        this.setData({ creditReason: e.detail.value });
    },
    async onAdjustCredit() {
        const user = users.currentUser();
        if (!this.data.creditTarget) {
            this.setData({ creditNotice: { kind: "err", text: "请先选择要调整的用户" } });
            return;
        }
        const res = await ops.adjustCredit(this.data.creditTarget, Number(this.data.creditDelta), this.data.creditReason, user ? user.id : "", users.allProfiles());
        if (!res.ok) {
            this.setData({ creditNotice: { kind: "err", text: res.error } });
            return;
        }
        this.setData({
            creditReason: "",
            creditNotice: {
                kind: "ok",
                text: "已给 " + this.data.creditTargetName + " 调整 " + (res.adjustment.delta > 0 ? "+" : "") + res.adjustment.delta + " 分",
            },
        });
        this.refreshCreditUsers();
    },
    /* ---------- 导航 ---------- */
    onGoLogin() {
        wx.navigateTo({ url: "/pages/login/login" });
    },
    onBack() {
        const pages = getCurrentPages();
        if (pages.length > 1) {
            wx.navigateBack();
            return;
        }
        wx.switchTab({ url: "/pages/mine/mine" });
    },
});
