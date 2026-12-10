/**
 * 消息 —— 与 Web 端 src/app/mobile/messages/page.tsx 完全一致
 * ------------------------------------------------------------
 *   · 分段切换：「订单沟通」（由接单记录派生）/「提醒」（通知中心）
 *   · 右上角铃铛 → 居中可翻动的「消息提醒」面板（全部 / 未读）
 *   · 点某条提醒 → 弹出该单相关的提醒弹窗（可滚动）
 *   · 有未读提醒时默认打开「提醒」标签（用户多半从铃铛过来）
 */
const notify = require("../../utils/notifications");
const users = require("../../utils/users");
const store = require("../../utils/store");
const config = require("../../utils/config");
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
        /* 分段 */
        tab: "chat",
        touched: false,
        chats: [],
        list: [],
        unread: 0,
        loggedIn: false,
        /* 消息分类 + 提醒设置 */
        categories: notify.NOTIFY_CATEGORIES,
        category: "ALL",
        settings: {},
        settingsList: [],
        showSettings: false,
        /* 铃铛面板 */
        showPanel: false,
        panelFilter: "all",
        panelList: [],
        /* 单单提醒弹窗 */
        showPopup: false,
        popupTitle: "",
        popupList: [],
        popupTask: null,
    },
    onLoad(query) {
        /* 从「设置 → 消息提醒设置」跳过来时，自动打开设置弹层 */
        if (query && query.settings === "1") {
            const settings = notify.readSettings();
            this.setData({
                showSettings: true,
                settings: settings,
                settingsList: this.buildSettingsList(settings),
            });
        }
    },
    onHide() { clearInterval(this.noticeTimer); },
    onUnload() { clearInterval(this.noticeTimer); },
    async onShow() {
        clearInterval(this.noticeTimer);
        this.noticeTimer = setInterval(() => {
            if (users.currentUser())
                store.refresh().then(() => this.refresh()).catch(() => { });
        }, 20000);
        await refreshData();
        applyNav(this);
        this.refresh();
    },
    /** 刷新数据 */
    refresh() {
        const user = users.currentUser();
        if (!user) {
            this.setData({ loggedIn: false, chats: [], list: [], unread: 0, panelList: [] });
            return;
        }
        const all = notify.listFor(user.id);
        const unread = notify.unreadCount(user.id);
        /* 有未读提醒时默认打开「提醒」标签 */
        const tab = this.data.touched || unread === 0 ? this.data.tab : "notice";
        this.setData({
            loggedIn: true,
            tab: tab,
            list: this.filterCategory(all),
            chats: this.buildChats(user),
            unread: unread,
            panelList: this.filterPanel(all),
            settings: notify.readSettings(),
        });
    },
    /** 按消息分类过滤 */
    filterCategory(all) {
        if (this.data.category === "ALL")
            return all;
        return all.filter((n) => notify.categoryOf(n.kind) === this.data.category);
    },
    /** 切换消息分类 */
    onCategoryTap(e) {
        const key = e.currentTarget.dataset.key;
        if (!key)
            return;
        this.setData({ category: key });
        this.refresh();
    },
    /* ---------- 提醒设置 ---------- */
    buildSettingsList(settings) {
        return notify.NOTIFY_CATEGORIES.map((c) => Object.assign({}, c, { on: settings[c.key] !== false }));
    },
    onOpenSettings() {
        const settings = notify.readSettings();
        this.setData({
            showSettings: true,
            settings: settings,
            settingsList: this.buildSettingsList(settings),
        });
    },
    onCloseSettings() {
        this.setData({ showSettings: false });
    },
    onToggleSetting(e) {
        const key = e.currentTarget.dataset.key;
        const enabled = !!(e.detail && e.detail.value);
        if (!key)
            return;
        const settings = notify.setCategory(key, enabled);
        this.setData({
            settings: settings,
            settingsList: this.buildSettingsList(settings),
        });
        this.refresh();
    },
    /** 订单沟通：由接单记录派生（与 Web 端一致） */
    buildChats(user) {
        const state = store.readState ? store.readState() : null;
        const acceptances = state && state.acceptances ? state.acceptances : {};
        const tasks = state && state.tasks ? state.tasks : {};
        const myId = user.id;
        const profiles = users.allProfiles();
        return Object.keys(acceptances)
            .map((k) => acceptances[k])
            .filter((a) => a.acceptorId === myId || (tasks[String(a.taskId)] || {}).publisherId === myId)
            .map((a) => {
            const t = tasks[String(a.taskId)];
            if (!t)
                return null;
            const other = a.acceptorId === myId ? t.publisherId : a.acceptorId;
            const nameOfOther = store.nameOf(profiles, other);
            return {
                id: a.id,
                taskId: t.id,
                title: t.title,
                peer: nameOfOther,
                last: a.endedAt || a.pickedUpAt || a.acceptedAt || "",
                endLabel: a.endType ? (config.END_TYPE_LABEL[a.endType] || "") : "",
            };
        })
            .filter((x) => x !== null)
            .sort((a, b) => String(b.last || "").localeCompare(String(a.last || "")));
    },
    /** 面板过滤：全部 / 未读 */
    filterPanel(all) {
        if (this.data.panelFilter === "unread") {
            return all.filter((n) => !n.read);
        }
        return all;
    },
    /* ---------- 分段切换 ---------- */
    onTabTap(e) {
        const tab = e.currentTarget.dataset.tab;
        if (!tab)
            return;
        this.setData({ tab: tab, touched: true });
    },
    /* ---------- 铃铛面板 ---------- */
    onOpenPanel() {
        this.setData({ showPanel: true, panelFilter: "all" });
        this.refresh();
    },
    onClosePanel() {
        this.setData({ showPanel: false });
    },
    onPanelFilterTap(e) {
        const filter = e.currentTarget.dataset.filter;
        if (!filter)
            return;
        this.setData({ panelFilter: filter });
        this.refresh();
    },
    /** 点面板里的一条 → 标记已读并打开该单的相关提醒弹窗 */
    async onPanelItemTap(e) {
        const id = e.currentTarget.dataset.id;
        const user = users.currentUser();
        if (!user)
            return;
        const item = notify.listFor(user.id).find((n) => n.id === id);
        if (!item)
            return;
        await notify.markRead(id);
        this.setData({ showPanel: false });
        this.openDetail(item);
    },
    /** 打开「该单的相关提醒」弹窗 */
    openDetail(item) {
        const user = users.currentUser();
        if (!user)
            return;
        const related = item.taskId
            ? notify.listForTask(user.id, item.taskId)
            : [item];
        const task = item.taskId ? store.getTask(item.taskId) : null;
        this.setData({
            showPopup: true,
            popupTitle: task ? task.title : item.title,
            popupList: related.map((n) => Object.assign(Object.assign({}, n), {
                meta: notify.NOTIFY_META[n.kind] || { icon: "•", tag: "通知", tone: "gray" },
            })), popupTask: task,
        });
        this.refresh();
    },
    /* ---------- 单单提醒弹窗 ---------- */
    async onItemTap(e) {
        const id = e.currentTarget.dataset.id;
        const user = users.currentUser();
        if (!user)
            return;
        const item = notify.listFor(user.id).find((n) => n.id === id);
        if (!item)
            return;
        await notify.markRead(id);
        this.openDetail(item);
    },
    onClosePopup() {
        this.setData({ showPopup: false, popupList: [], popupTask: null });
    },
    /** 从弹窗跳到订单详情 */
    onGoTask() {
        const task = this.data.popupTask;
        if (!task)
            return;
        this.setData({ showPopup: false });
        wx.navigateTo({ url: "/pages/order-detail/order-detail?id=" + task.id });
    },
    /* ---------- 订单沟通 ---------- */
    onChatTap(e) {
        const id = e.currentTarget.dataset.id;
        if (!id)
            return;
        wx.navigateTo({ url: "/pages/order-detail/order-detail?id=" + id });
    },
    onGoHall() {
        wx.switchTab({ url: "/pages/hall/hall" });
    },
    /* ---------- 其他 ---------- */
    async onMarkAllRead() {
        const user = users.currentUser();
        if (!user)
            return;
        await notify.markAllRead(user.id);
        this.refresh();
    },
    onGoLogin() {
        wx.navigateTo({ url: "/pages/login/login" });
    },
    /** 阻止遮罩层上的滑动穿透 */
    noop() { },
    /** 返回上一页 */
    onBack() {
        const pages = getCurrentPages();
        if (pages.length > 1) {
            wx.navigateBack();
            return;
        }
        wx.switchTab({ url: "/pages/index/index" });
    },
});
