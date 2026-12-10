/**
 * 大厅 —— 接任务
 * ------------------------------------------------------------
 * 与 Web 端 /mobile/hall 一致：
 *   · 顶部搜索栏 + 筛选按钮 + 地图/列表切换
 *   · 状态筛选 chips（全部 / 未接单 / 进行中 / 已完成 / 超时 / 已取消）
 *   · 筛选面板（物品分类 / 报酬 / 区域）
 *   · 结果计数 + 清除筛选
 *   · 地图视图（气泡可点选片区）与列表视图
 */
const config = require("../../utils/config");
const store = require("../../utils/store");
const view = require("../../utils/view");
const { LOCATIONS } = require("../../utils/map-locations");
const { ZONE_DATA } = require("../../utils/map-zones");
const { onPrivacyAgreed, onPrivacyRejected } = require("../../utils/privacy-gate");
const { applyNav, syncTabBar, refreshData } = require("../../utils/page-mixin");
/** 每页加载条数（与 Web 端 useLoadMore 默认一致） */
const PAGE_SIZE = 20;
Page({
    data: {
        /* 导航栏尺寸 */
        nav: {},
        statusBarHeight: 20,
        navContentHeight: 44,
        navTotalHeight: 64,
        capsuleWidth: 87,
        capsuleRight: 7,
        /* 筛选条件 */
        categories: config.CATEGORIES,
        category: "全部",
        rewardSteps: config.REWARD_STEPS,
        minReward: 0,
        zones: [],
        selectedZone: "",
        stateFilters: config.ORDER_STATE_FILTERS,
        stateFilter: "ALL",
        q: "",
        /* 校区 */
        campus: "zhongguancun",
        campusLabel: "中关村校区",
        /* 视图 */
        view: "list",
        showPanel: false,
        /* 数据 */
        tasks: [],
        allTasks: [],
        filteredCount: 0,
        hasMore: false,
        remainCount: 0,
        hasFilter: false,
        zoneCounts: {},
        showPrivacy: false,
    },
    async onShow() {
        const campus = wx.getStorageSync("campus-relay.campus") || "zhongguancun";
        this.setData({
            campus: campus,
            campusLabel: campus === "tongzhou" ? "通州校区" : "中关村校区",
        });
        await refreshData();
        this.refresh();
        applyNav(this);
        /* 让底部 tabBar 的高亮与当前页保持一致 */
        syncTabBar(this);
    },
    /** 重新计算筛选结果 */
    refresh() {
        const all = store.listTasks().filter((t) => (t.campus || "zhongguancun") === this.data.campus);
        const q = (this.data.q || "").trim().toLowerCase();
        const cat = this.data.category;
        const minReward = this.data.minReward;
        const zone = this.data.selectedZone;
        const stateFilter = this.data.stateFilter;
        const rows = all
            .map((t) => this.toRow(t))
            .filter((r) => {
            if (!config.matchesStateFilter(r.state, stateFilter))
                return false;
            if (zone && r.zone !== zone)
                return false;
            if (minReward > 0 && r.reward < minReward)
                return false;
            if (cat !== "全部" && !r.itemCategories.includes(cat))
                return false;
            if (q) {
                const hit = r.title.toLowerCase().indexOf(q) >= 0 ||
                    r.itemNames.join(" ").toLowerCase().indexOf(q) >= 0 ||
                    r.fromName.toLowerCase().indexOf(q) >= 0 ||
                    r.toName.toLowerCase().indexOf(q) >= 0;
                if (!hit)
                    return false;
            }
            return true;
        })
            .sort((a, b) => b.reward - a.reward);
        /* 片区待接单量（地图气泡） */
        const counts = {};
        all.forEach((t) => {
            if (!view.canAcceptTask(t, store.acceptanceOf(t.id)))
                return;
            const z = this.zoneOf(t.pickupId);
            if (z)
                counts[z] = (counts[z] || 0) + 1;
        });
        /* 片区列表 + 计数 */
        const zones = ZONE_DATA.filter((z) => (z.campus || "zhongguancun") === this.data.campus).map((z) => ({
            key: z.key,
            name: z.name,
            count: counts[z.key] || 0,
        }));
        const hasFilter = !!zone || cat !== "全部" || minReward > 0 || !!q || stateFilter !== "ALL";
        this.setData({
            allTasks: rows,
            tasks: rows.slice(0, PAGE_SIZE),
            filteredCount: rows.length,
            hasMore: rows.length > PAGE_SIZE,
            remainCount: Math.max(0, rows.length - PAGE_SIZE),
            hasFilter: hasFilter,
            zones: zones,
            zoneCounts: counts,
        });
    },
    /** 委托 → 展示行数据 */
    toRow(t) {
        const from = LOCATIONS.find((l) => l.id === t.pickupId);
        const to = LOCATIONS.find((l) => l.id === t.deliveryId);
        const rawItems = t.items || [];
        const items = rawItems.map((i) => (typeof i === "string" ? { name: i, category: t.category || "" } : i));
        const state = this.stateOf(t);
        return {
            id: t.id,
            title: t.title,
            reward: t.reward,
            deadline: t.deadline,
            fromName: from ? from.name : "—",
            toName: to ? to.name : "—",
            zone: this.zoneOf(t.pickupId),
            itemNames: items.map((i) => i.name),
            itemCategories: items.map((i) => i.category).filter(Boolean),
            tags: (t.tags || []).slice(0, 2),
            state: state,
            stateLabel: config.ORDER_STATE_LABEL[state] || state,
            campusLabel: (t.campus || "zhongguancun") === "tongzhou" ? "通州" : "中关村",
            tone: config.orderStateMobileTone(state),
        };
    },
    /**
     * 订单状态判定 —— 与首页共用 view.orderStateOf。
     * 服务端 status 已是 ACCEPTED/PICKED_UP/CONFIRMING 时，
     * 即使列表里没有接单明细，也不能当成「待接」。
     */
    stateOf(t) {
        return view.orderStateOf(t, store.acceptanceOf(t.id));
    },
    /** 地点所属片区 */
    zoneOf(locationId) {
        const loc = LOCATIONS.find((l) => l.id === locationId);
        if (!loc)
            return "";
        if (loc.zone)
            return loc.zone;
        let best = "";
        let bestDist = Infinity;
        const campus = loc.campus || "zhongguancun";
        ZONE_DATA.filter((z) => (z.campus || "zhongguancun") === campus).forEach((z) => {
            const dx = (loc.lon - z.lon) * Math.cos((z.lat * Math.PI) / 180);
            const dy = loc.lat - z.lat;
            const d = dx * dx + dy * dy;
            if (d < bestDist) {
                bestDist = d;
                best = z.key;
            }
        });
        return best;
    },
    /* ---------- 交互 ---------- */
    onSearchInput(e) {
        this.setData({ q: e.detail.value || "" }, () => this.refresh());
    },
    onCategoryTap(e) {
        this.setData({ category: e.currentTarget.dataset.cat }, () => this.refresh());
    },
    onRewardTap(e) {
        this.setData({ minReward: Number(e.currentTarget.dataset.value) }, () => this.refresh());
    },
    onStateFilterTap(e) {
        this.setData({ stateFilter: e.currentTarget.dataset.key }, () => this.refresh());
    },
    onZoneChipTap(e) {
        const zone = e.currentTarget.dataset.zone || "";
        this.setData({ selectedZone: this.data.selectedZone === zone ? "" : zone }, () => this.refresh());
    },
    /** 地图气泡点选 */
    onZoneTap(e) {
        const zone = e.detail.zone;
        this.setData({ selectedZone: this.data.selectedZone === zone ? "" : zone }, () => this.refresh());
    },
    onClearFilters() {
        this.setData({
            selectedZone: "",
            category: "全部",
            minReward: 0,
            q: "",
            stateFilter: "ALL",
        }, () => this.refresh());
    },
    onTogglePanel() {
        this.setData({ showPanel: !this.data.showPanel });
    },
    onClosePanel() {
        this.setData({ showPanel: false });
    },
    /** 校区切换 */
    onCampusTap() {
        const that = this;
        wx.showActionSheet({
            itemList: ["中关村校区", "通州校区"],
            success(res) {
                const campus = res.tapIndex === 1 ? "tongzhou" : "zhongguancun";
                try {
                    wx.setStorageSync("campus-relay.campus", campus);
                }
                catch (e) { }
                that.setData({
                    campus: campus,
                    campusLabel: campus === "tongzhou" ? "通州校区" : "中关村校区",
                    selectedZone: "",
                }, () => that.refresh());
            },
        });
    },
    onToggleView() {
        this.setData({ view: this.data.view === "list" ? "map" : "list" });
    },
    onLoadMore() {
        const shown = this.data.tasks.length;
        const rows = this.data.allTasks;
        this.setData({
            tasks: rows.slice(0, Math.min(rows.length, shown + PAGE_SIZE)),
            hasMore: shown + PAGE_SIZE < rows.length,
            remainCount: Math.max(0, rows.length - shown - PAGE_SIZE),
        });
    },
    onLoadAll() {
        this.setData({
            tasks: this.data.allTasks,
            hasMore: false,
            remainCount: 0,
        });
    },
    onTaskTap(e) {
        const id = Number(e.currentTarget.dataset.id);
        wx.navigateTo({ url: "/pages/order-detail/order-detail?id=" + id });
    },
    onPrivacyAgree() {
        onPrivacyAgreed(this);
    },
    onPrivacyReject() {
        onPrivacyRejected(this);
    },
    /** 阻止遮罩层上的滑动穿透 */
    noop() { },
});
