/**
 * 订单 Tab —— 与 Web 端 /mobile/orders 一致
 * ------------------------------------------------------------
 *   · 分段切换：我发布的 / 我接到的
 *   · 状态筛选：全部 / 未接单 / 进行中 / 已完成 / 超时 / 已取消
 *   · 顶部红色头部显示当前范围与总数
 *
 * 注意：订单页是 tabBar 页面，不能用 navigateTo 带参数，
 *      所以「我的」页跳转过来时用 pendingScope 传递一次范围。
 */
const config = require("../../utils/config");
const store = require("../../utils/store");
const view = require("../../utils/view");
const users = require("../../utils/users");
const scope = require("../../utils/orders-scope");
const { applyNav, syncTabBar, refreshData } = require("../../utils/page-mixin");
/** 分页大小（与网页手机版一致） */
const PAGE_SIZE = 12;
Page({
    data: {
        /* 导航栏尺寸 */
        nav: {},
        statusBarHeight: 20,
        navContentHeight: 44,
        navTotalHeight: 64,
        capsuleWidth: 87,
        capsuleRight: 7,
        scope: "PUBLISHED", // PUBLISHED / ACCEPTED
        tabs: [
            { key: "PUBLISHED", label: "我发布的" },
            { key: "ACCEPTED", label: "我接到的" },
        ],
        filters: config.ORDER_STATE_FILTERS,
        filter: "ALL",
        list: [],
        shown: 0,
        total: 0,
        publishedCount: 0,
        acceptedCount: 0,
        scopeTitle: "我发布的委托",
        scopeSub: "我发布的委托 · 共 0 单",
        loggedIn: false,
    },
    /** 内部缓存：完整过滤结果 */
    _all: [],
    onLoad(query) {
        /* 从「我的」页跳进来时带上 scope（兼容 query 与待生效范围） */
        let s = scope.takeScope();
        if (query && query.scope)
            s = query.scope;
        this.setData({ scope: s === "ACCEPTED" ? "ACCEPTED" : "PUBLISHED" });
        applyNav(this);
    },
    async onShow() {
        await refreshData();
        this.refresh();
        applyNav(this);
        /* 让底部 tabBar 的高亮与当前页保持一致 */
        syncTabBar(this);
    },
    refresh() {
        const user = users.currentUser();
        if (!user) {
            this._all = [];
            this.setData({ loggedIn: false, list: [], shown: 0, total: 0 });
            return;
        }
        const scope = this.data.scope;
        const filter = this.data.filter;
        const all = store.listTasks();
        /* 我发布的：委托里有我发的 */
        const published = all
            .filter((t) => t.publisherId === user.id)
            .map((t) => {
            const acc = store.acceptanceOf(t.id);
            const d = view.decorateTask(t, acc);
            d.code = store.codeOf(t.id);
            d.campusLabel = (t.campus || 'zhongguancun') === 'tongzhou' ? '通州' : '中关村';
            d.fromName = d.pickupName || "—";
            d.toName = d.deliveryName || "—";
            d.acceptedAt = "";
            d.isAccepted = false;
            return d;
        });
        /* 我接到的：接单记录里 acceptor 是我 */
        const state = store.readState();
        const acceptedAll = Object.keys(state.acceptances)
            .map((k) => state.acceptances[k])
            .filter((a) => a.acceptorId === user.id)
            .map((a) => {
            const task = store.getTask(a.taskId);
            const fallback = {
                id: a.taskId,
                title: "委托 #" + a.taskId,
                reward: 0,
                status: "OPEN",
                deadline: "",
                pickupId: "",
                deliveryId: "",
            };
            const d = view.decorateTask(task || fallback, a);
            d.id = a.taskId;
            d.code = store.codeOf(a.taskId);
            d.campusLabel = (task && task.campus === 'tongzhou') ? '通州' : '中关村';
            d.fromName = d.pickupName || "—";
            d.toName = d.deliveryName || "—";
            d.acceptedAt = a.acceptedAt;
            d.isAccepted = true;
            return d;
        });
        acceptedAll.sort((x, y) => ((y.acceptedAt || "") < (x.acceptedAt || "") ? -1 : 1));
        /* 状态筛选 */
        const scoped = scope === "PUBLISHED" ? published : acceptedAll;
        const filtered = filter === "ALL" ? scoped : scoped.filter((t) => t.filterKey === filter);
        this._all = filtered;
        this.setData({
            loggedIn: true,
            list: filtered.slice(0, PAGE_SIZE),
            shown: Math.min(PAGE_SIZE, filtered.length),
            total: filtered.length,
            publishedCount: published.length,
            acceptedCount: acceptedAll.length,
            scopeTitle: scope === "PUBLISHED" ? "我发布的委托" : "我接到的单子",
            scopeSub: scope === "PUBLISHED"
                ? "我发布的委托 · 共 " + published.length + " 单"
                : "我接到的单子 · 共 " + acceptedAll.length + " 单",
        });
    },
    onScopeTap(e) {
        const scope = e.currentTarget.dataset.scope;
        if (scope === this.data.scope)
            return;
        this.setData({ scope: scope, filter: "ALL" });
        this.refresh();
    },
    onFilterTap(e) {
        const key = e.currentTarget.dataset.key;
        this.setData({ filter: key });
        this.refresh();
    },
    /** 再加载一批 */
    onLoadMore() {
        const all = this._all || [];
        const shown = this.data.shown;
        if (shown >= all.length)
            return;
        this.setData({
            list: all.slice(0, shown + PAGE_SIZE),
            shown: Math.min(shown + PAGE_SIZE, all.length),
        });
    },
    /** 全部展开 */
    onLoadAll() {
        const all = this._all || [];
        this.setData({ list: all, shown: all.length });
    },
    onTaskTap(e) {
        const id = Number(e.currentTarget.dataset.id);
        wx.navigateTo({ url: "/pages/order-detail/order-detail?id=" + id });
    },
    onGoLogin() {
        wx.navigateTo({ url: "/pages/login/login" });
    },
    /** 空列表时的引导按钮 */
    onGoPublishOrHall() {
        if (this.data.scope === "PUBLISHED") {
            wx.switchTab({ url: "/pages/index/index" });
            return;
        }
        wx.switchTab({ url: "/pages/hall/hall" });
    },
});
