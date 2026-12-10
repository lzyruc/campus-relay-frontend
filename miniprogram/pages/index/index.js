/**
 * 首页 —— 发任务
 * ------------------------------------------------------------
 * 与 Web 端 /mobile 完全一致：
 *   · 品牌红头 + 封面插画 + 顶行（品牌 / 校区 / 铃铛 / 消息）
 *   · 服务模式切换（物品代取 / 校园帮办）+ 模式说明条
 *   · 帮办类型 chips（仅校园帮办）
 *   · 取 / 送 地点（可搜索、可带入发布页）
 *   · 快捷入口 4 宫格
 *   · 附近待接任务（最多 6 条 + 查看全部）
 *   · 平台规则抽屉 / 登录引导 / 我的接力统计
 */
const config = require("../../utils/config");
const store = require("../../utils/store");
const ops = require("../../utils/store-ops");
const users = require("../../utils/users");
const notify = require("../../utils/notifications");
const policy = require("../../utils/policy");
const modes = require("../../utils/service-modes");
const view = require("../../utils/view");
const { LOCATIONS, searchLocations } = require("../../utils/map-locations");
const { onPrivacyAgreed, onPrivacyRejected } = require("../../utils/privacy-gate");
const { applyNav, syncTabBar, refreshData } = require("../../utils/page-mixin");
/** 首页最多展示的任务条数（与 Web 端 PREVIEW = 6 一致） */
const PREVIEW = 6;
Page({
    data: {
        /* 顶部 */
        unread: 0,
        campus: "zhongguancun",
        campusLabel: "人大 · 中关村校区",
        pickupPlaceholder: "例如：明德楼、品园宿舍",
        deliveryPlaceholder: "选择校内目的地",
        showPrivacy: false,
        /* 导航栏尺寸（状态栏 / 胶囊按钮） */
        nav: {},
        statusBarHeight: 20,
        navContentHeight: 44,
        navTotalHeight: 64,
        capsuleWidth: 87,
        capsuleRight: 7,
        /* 服务模式 */
        service: "pickup",
        serviceTabs: modes.SERVICE_TABS,
        cfg: modes.SERVICE_MODES.pickup,
        errandTypes: modes.ERRAND_TYPES,
        errandType: "",
        /* 地点 */
        picker: "",
        q: "",
        searchResults: [],
        searchFocus: false,
        pickup: null,
        delivery: null,
        /* 任务列表 */
        filters: modes.HOME_FILTERS,
        category: "全部",
        tasks: [],
        totalCount: 0,
        hasMore: false,
        /* 登录与统计 */
        loggedIn: false,
        acceptedCount: 0,
        completedCount: 0,
        score: config.CREDIT_BASE_SCORE,
        earnings: 0,
        /* 平台规则抽屉 */
        showRules: false,
        rulesExpanded: false,
        rulesUpdated: "",
        homeRules: policy.HOME_RULES,
        rulesSummary: policy.HOME_RULES_SUMMARY,
        rulesSections: [],
    },
    onLoad() {
        const doc = policy.POLICY_DOCS.HOME_RULES_DOC;
        this.setData({
            rulesUpdated: doc.updated,
            rulesSections: doc.sections || [],
        });
        applyNav(this);
    },
    async onShow() {
        const campus = wx.getStorageSync("campus-relay.campus") || "zhongguancun";
        this.setData({
            campus: campus,
            campusLabel: campus === "tongzhou" ? "人大 · 通州校区" : "人大 · 中关村校区",
            pickupPlaceholder: campus === "tongzhou" ? "例如：远见公寓、公共教学区" : "例如：明德楼、品园宿舍",
            deliveryPlaceholder: campus === "tongzhou" ? "例如：综合服务中心、图书馆" : "选择校内目的地",
        });
        await refreshData();
        this.refresh();
        applyNav(this);
        /* 让底部 tabBar 的高亮与当前页保持一致 */
        syncTabBar(this);
    },
    async onPullDownRefresh() {
        await refreshData();
        this.refresh();
        wx.stopPullDownRefresh();
    },
    /** 刷新数据 */
    refresh() {
        const user = users.currentUser();
        const all = store.listTasks().filter((task) => (task.campus || "zhongguancun") === this.data.campus);
        /* 按分类筛选 */
        const filtered = all.filter((t) => {
            if (!view.canAcceptTask(t, store.acceptanceOf(t.id)))
                return false;
            if (this.data.category === "全部")
                return true;
            const names = (t.items || []).join(",");
            return names.indexOf(this.data.category) >= 0 || (t.category || "") === this.data.category;
        });
        /* 按报酬倒序 */
        filtered.sort((a, b) => (b.reward || 0) - (a.reward || 0));
        const preview = filtered.slice(0, PREVIEW).map((t) => this.toRow(t));
        this.setData({
            tasks: preview,
            totalCount: filtered.length,
            hasMore: filtered.length > PREVIEW,
            unread: user ? notify.unreadCount(user.id) : 0,
            loggedIn: !!user,
            acceptedCount: user ? ops.acceptedOf(user.id).length : 0,
            completedCount: user ? ops.acceptedOf(user.id).filter((a) => a.endType === "COMPLETED").length : 0,
            score: user ? config.CREDIT_BASE_SCORE + ops.creditDeltaOf(user.id) : config.CREDIT_BASE_SCORE,
            earnings: user ? ops.earningsOf(user.id) : 0,
        });
    },
    /** 任务 → 展示行数据 */
    toRow(t) {
        const from = LOCATIONS.find((l) => l.id === t.pickupId);
        const to = LOCATIONS.find((l) => l.id === t.deliveryId);
        const items = (t.items || []).map((i) => (typeof i === "string" ? i : i.name));
        const state = this.stateOf(t);
        return {
            id: t.id,
            title: t.title,
            reward: t.reward,
            deadline: t.deadline,
            fromName: from ? from.name : "—",
            toName: to ? to.name : "—",
            itemNames: items.length ? items.join("、") : "物品待定",
            tags: (t.tags || []).slice(0, 2),
            stateLabel: config.ORDER_STATE_LABEL[state] || state,
            tone: config.orderStateMobileTone(state),
        };
    },
    /**
     * 订单状态判定 —— 与大厅共用 view.orderStateOf。
     * 服务端 status 已是 ACCEPTED/PICKED_UP/CONFIRMING 时，
     * 即使列表里没有接单明细，也不能当成「待接」。
     */
    stateOf(t) {
        return view.orderStateOf(t, store.acceptanceOf(t.id));
    },
    /* ---------- 服务模式 ---------- */
    onServiceTap(e) {
        const key = e.currentTarget.dataset.key;
        if (!key || key === this.data.service)
            return;
        this.setData({
            service: key,
            cfg: modes.SERVICE_MODES[key],
            errandType: key === "errand" ? this.data.errandType : "",
        });
    },
    onErrandTypeTap(e) {
        const value = e.currentTarget.dataset.value;
        this.setData({ errandType: this.data.errandType === value ? "" : value });
    },
    /* ---------- 地点选择 ---------- */
    onPickFieldTap(e) {
        const which = e.currentTarget.dataset.which;
        const picker = this.data.picker === which ? "" : which;
        /* 打开搜索面板时自动聚焦输入框，
           用户点「取」/「送」就能直接打字，不用再点一下搜索框 */
        this.setData({
            picker: picker,
            q: "",
            searchResults: [],
            searchFocus: !!picker,
        });
    },
    onSearchInput(e) {
        const q = e.detail.value || "";
        /* 用统一的地点评分搜索（大小写不敏感，名称 / 别名 / 类型 / 描述） */
        const results = searchLocations(q, this.data.campus).slice(0, 8);
        this.setData({ q: q, searchResults: results });
    },
    onSearchPick(e) {
        const id = Number(e.currentTarget.dataset.id);
        const loc = LOCATIONS.find((l) => l.id === id);
        if (!loc)
            return;
        const which = this.data.picker;
        const patch = {};
        patch[which] = {
            id: loc.id,
            name: loc.name,
            type: loc.type,
            desc: loc.desc || "",
        };
        patch.picker = "";
        patch.q = "";
        patch.searchResults = [];
        patch.searchFocus = false;
        this.setData(patch);
    },
    /* ---------- 分类筛选 ---------- */
    onCategoryTap(e) {
        this.setData({ category: e.currentTarget.dataset.cat }, () => this.refresh());
    },
    /* ---------- 发布 ---------- */
    onShortcutTap(e) {
        const key = e.currentTarget.dataset.key;
        const cfg = modes.SERVICE_MODES[this.data.service];
        const s = cfg.shortcuts.find((x) => x.key === key);
        if (!s)
            return;
        const url = this.publishUrl({
            category: s.category,
            errandType: s.errandType || "",
            service: this.data.service,
        });
        wx.navigateTo({ url: url });
    },
    onGoPublish() {
        wx.navigateTo({ url: this.publishUrl({ service: this.data.service, errandType: this.data.errandType }) });
    },
    /** 组装发布页 URL（带上首页已选的地点） */
    publishUrl(extra) {
        const p = [];
        if (this.data.pickup)
            p.push("pickup=" + this.data.pickup.id);
        if (this.data.delivery)
            p.push("delivery=" + this.data.delivery.id);
        if (extra.category)
            p.push("category=" + encodeURIComponent(extra.category));
        if (extra.errandType)
            p.push("errandType=" + encodeURIComponent(extra.errandType));
        p.push("service=" + (extra.service || this.data.service));
        p.push("campus=" + this.data.campus);
        /* URL 之外再存一份，防止“未登录 → 去登录 → 返回发布页”时
           onLoad 不再执行、参数丢失，导致发布页看起来是空的 */
        try {
            wx.setStorageSync("campus-relay.publishPrefill", {
                campus: this.data.campus,
                pickupId: this.data.pickup ? this.data.pickup.id : 0,
                deliveryId: this.data.delivery ? this.data.delivery.id : 0,
                service: extra.service || this.data.service,
                errandType: extra.errandType || "",
                category: extra.category || "",
            });
        }
        catch (e) {
            /* ignore */
        }
        return "/pages/publish/publish?" + p.join("&");
    },
    /* ---------- 跳转 ---------- */
    onTaskTap(e) {
        const id = Number(e.currentTarget.dataset.id);
        wx.navigateTo({ url: "/pages/order-detail/order-detail?id=" + id });
    },
    onGoHall() {
        wx.switchTab({ url: "/pages/hall/hall" });
    },
    /** 校区切换 —— 中关村 / 通州 */
    onCampusTap() {
        const that = this;
        wx.showActionSheet({
            itemList: ["人大 · 中关村校区", "人大 · 通州校区"],
            success(res) {
                const campus = res.tapIndex === 1 ? "tongzhou" : "zhongguancun";
                try {
                    wx.setStorageSync("campus-relay.campus", campus);
                }
                catch (e) { }
                that.setData({
                    campus: campus,
                    campusLabel: campus === "tongzhou" ? "人大 · 通州校区" : "人大 · 中关村校区",
                    pickupPlaceholder: campus === "tongzhou" ? "例如：远见公寓、公共教学区" : "例如：明德楼、品园宿舍",
                    deliveryPlaceholder: campus === "tongzhou" ? "例如：综合服务中心、图书馆" : "选择校内目的地",
                    pickup: null,
                    delivery: null,
                }, () => that.refresh());
            },
        });
    },
    onGoMessages() {
        wx.navigateTo({ url: "/pages/messages/messages" });
    },
    onGoLogin() {
        wx.navigateTo({ url: "/pages/login/login" });
    },
    /* ---------- 平台规则抽屉 ---------- */
    onOpenRules() {
        this.setData({ showRules: true, rulesExpanded: false });
    },
    onCloseRules() {
        this.setData({ showRules: false });
    },
    onExpandRules() {
        this.setData({ rulesExpanded: true });
    },
    onCollapseRules() {
        this.setData({ rulesExpanded: false });
    },
    /** 跳到完整的规则中心（平台规则 / 计分标准 / 申诉流程 / 信誉分说明 / 使用条款 / 隐私政策） */
    onGoRulesPage() {
        wx.navigateTo({ url: "/pages/rules/rules" });
    },
    /* ---------- 隐私 ---------- */
    onPrivacyAgree() {
        onPrivacyAgreed(this);
    },
    onPrivacyReject() {
        onPrivacyRejected(this);
    },
    /** 阻止遮罩层上的滑动穿透 */
    noop() { },
});
