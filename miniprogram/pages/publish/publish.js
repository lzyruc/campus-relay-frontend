/**
 * 发布委托（4 步表单）
 * ------------------------------------------------------------
 * 与 Web 端 /mobile/publish 一致：
 *   ① 地点 → ② 物品(需求) → ③ 时间 → ④ 报酬
 *
 * 支持从首页带参进入：pickup / delivery / category / errandType / service
 *
 * 合规：
 *   · 选图走隐私授权，见 utils/privacy-gate.js
 *   · 订阅消息在发布成功后请求，见 utils/subscribe.js
 */
const config = require("../../utils/config");
const store = require("../../utils/store");
const users = require("../../utils/users");
const media = require("../../utils/media");
const subscribe = require("../../utils/subscribe");
const modes = require("../../utils/service-modes");
const { LOCATIONS, searchLocations } = require("../../utils/map-locations");
const { onPrivacyAgreed, onPrivacyRejected } = require("../../utils/privacy-gate");
const { applyNav, refreshData } = require("../../utils/page-mixin");
/** 轮盘分钟步长（与 Web 端 MobileTimeWheel 一致） */
const MINUTE_STEP = 5;
Page({
    data: {
        /* 导航栏尺寸（状态栏 / 胶囊按钮） */
        nav: {},
        statusBarHeight: 20,
        navContentHeight: 44,
        navTotalHeight: 64,
        capsuleWidth: 87,
        capsuleRight: 7,
        /* 步骤与模式 */
        step: 0,
        service: "pickup",
        campus: "zhongguancun",
        campusLabel: "中关村校区",
        cfg: modes.SERVICE_MODES.pickup,
        itemStepName: "物品",
        errandTypes: modes.ERRAND_TYPES,
        errandType: "",
        itemCategories: modes.ITEM_CATEGORIES,
        itemTags: modes.ITEM_TAGS,
        maxReward: modes.MAX_REWARD,
        rewardPresets: modes.SERVICE_MODES.pickup.rewardPresets,
        /* 表单 */
        title: "",
        items: [],
        pickupId: 0,
        pickupDetail: "",
        pickupName: "",
        pickupMeta: "",
        pickupHelper: "选好校内地点后填写，便于接单人找到你",
        deliveryId: 0,
        deliveryDetail: "",
        deliveryName: "",
        deliveryMeta: "",
        deliveryHelper: "选好校内地点后填写，便于接单人找到你",
        errandDesc: "",
        startAt: "",
        deadline: "",
        reward: 5,
        rewardInput: "5",
        /* 地点搜索 —— 取件 / 送达各自独立，互不串输入 */
        pickupQuery: "",
        pickupResults: [],
        deliveryQuery: "",
        deliveryResults: [],
        locError: "",
        /* 时间轮盘 */
        dates: [],
        hours: [],
        minutes: [],
        /* 开始时间 */
        startDate: "",
        startHour: 13,
        startMinute: 0,
        startHourTop: 0,
        startMinTop: 0,
        /* 截止时间 */
        endDate: "",
        endHour: 18,
        endMinute: 0,
        endHourTop: 0,
        endMinTop: 0,
        startAtText: "",
        deadlineText: "",
        windowText: "",
        windowOk: true,
        /* 状态 */
        submitting: false,
        submitted: false,
        showPrivacy: false,
        loggedIn: false,
        /* 是否从首页带入了取件 / 送达地点 */
        prefilledFromHome: false,
        code: "",
    },
    async onLoad(query) {
        await refreshData();
        applyNav(this);
        const user = users.currentUser();
        /* 首页点击发布时额外存了一份预填数据 —— URL 参数在
           「未登录 → 去登录 → 返回」等情况下可能丢失，这里兜底 */
        let pref = null;
        try {
            pref = wx.getStorageSync("campus-relay.publishPrefill") || null;
            if (wx.removeStorageSync)
                wx.removeStorageSync("campus-relay.publishPrefill");
        }
        catch (e) {
            pref = null;
        }
        const q = query || {};
        const service = modes.parseServiceMode(q.service || (pref && pref.service) || "");
        const campusRaw = q.campus || (pref && pref.campus) || wx.getStorageSync("campus-relay.campus") || "zhongguancun";
        const campus = campusRaw === "tongzhou" ? "tongzhou" : "zhongguancun";
        const cfg = modes.SERVICE_MODES[service];
        const now = new Date();
        const today = this.at(now).slice(0, 10);
        /* 默认开始 = 当前时间（分钟按 5 分钟步长对齐），截止 = 开始 + 5 小时 */
        const startHour = now.getHours();
        const startMinute = Math.floor(now.getMinutes() / MINUTE_STEP) * MINUTE_STEP;
        const end = new Date(now.getTime() + 5 * 60 * 60 * 1000);
        /* 首页带过来的地点与类别：URL 优先，storage 兜底 */
        const pickupId = q.pickup
            ? Number(q.pickup)
            : (pref && pref.pickupId ? Number(pref.pickupId) : 0);
        const deliveryId = q.delivery
            ? Number(q.delivery)
            : (pref && pref.deliveryId ? Number(pref.deliveryId) : 0);
        const category = q.category || (pref && pref.category) || "";
        const errandType = q.errandType || (pref && pref.errandType) || "";
        const items = [this.newItem(service === "errand" ? "帮办事项" : "物品", cfg.defaultCategory)];
        if (category) {
            items[0] = Object.assign({}, items[0], { category: category });
        }
        const patch = {
            loggedIn: !!user,
            campus: campus,
            campusLabel: campus === "tongzhou" ? "通州校区" : "中关村校区",
            service: service,
            cfg: cfg,
            itemStepName: service === "errand" ? "需求" : "物品",
            rewardPresets: cfg.rewardPresets,
            reward: cfg.rewardPresets[0],
            rewardInput: String(cfg.rewardPresets[0]),
            startDate: today,
            endDate: today,
            startHour: String(startHour).padStart(2, "0"),
            startMinute: String(startMinute).padStart(2, "0"),
            endHour: String(end.getHours()).padStart(2, "0"),
            endMinute: String(end.getMinutes() - (end.getMinutes() % MINUTE_STEP)).padStart(2, "0"),
            items: items,
            errandType: errandType,
            pickupId: pickupId || 0,
            deliveryId: deliveryId || 0,
            prefilledFromHome: !!(pickupId || deliveryId),
        };
        this.setData(patch);
        /* 直接调用，不依赖 setData 回调 —— 保证时间轮盘的
           dates / hours / minutes 一定生成 */
        this.buildWheel();
        this.rebuildTimes();
        this.syncLocViews();
        /* 未登录先去登录；发布页留在页面栈里，登录返回后预填数据仍在 */
        if (!user) {
            wx.navigateTo({ url: "/pages/login/login" });
        }
    },
    /* ---------- 数据构造 ---------- */
    newItem(name, category) {
        return { id: Date.now() + "-" + Math.random(), name: name, category: category, tags: [], desc: "", photos: [] };
    },
    /** 生成未来 14 天的日期胶囊 */
    buildWheel() {
        const dates = [];
        const base = new Date();
        for (let i = 0; i < 14; i++) {
            const d = new Date(base.getTime() + i * 24 * 60 * 60 * 1000);
            dates.push({
                value: this.at(d).slice(0, 10),
                label: i === 0 ? "今天" : i === 1 ? "明天" : (d.getMonth() + 1) + "月" + d.getDate() + "日",
                week: "周" + "日一二三四五六"[d.getDay()],
                active: i === 0,
            });
        }
        const hours = [];
        for (let i = 0; i < 24; i++)
            hours.push(String(i).padStart(2, "0"));
        const minutes = [];
        for (let i = 0; i < 60; i += MINUTE_STEP)
            minutes.push(String(i).padStart(2, "0"));
        this.setData({ dates: dates, hours: hours, minutes: minutes });
    },
    /** 轮盘每格高度（px）—— CSS 里 .pb-wheel-item 也是 40px */
    get ITEM_H() {
        return 40;
    },
    /**
     * 轮盘滚动 → 停止后再换算选中值。
     *
     * 关键：滚动过程中不 setData、不改 scroll-top，避免和手指抢滚动
     * （之前每帧更新锚点，会把 scroll-view 卡死）。
     * 停下 160ms 后按 Math.round 吸附到最近的一格：
     *   · 一定会停在某个确定的时间上，不会停在两格中间
     *   · 选中的值变了才触发重算，没变就只做一次贴齐
     */
    onWheelScroll(e, which, unit) {
        if (this._wheelLock)
            return;
        const top = e.detail.scrollTop;
        this._pendingWheel = { which: which, unit: unit, top: top };
        clearTimeout(this._wheelTimer);
        this._wheelTimer = setTimeout(() => {
            const p = this._pendingWheel;
            if (!p)
                return;
            const idx = Math.round(p.top / 40);
            const list = p.unit === "hour" ? this.data.hours : this.data.minutes;
            if (idx < 0 || idx >= list.length)
                return;
            const val = list[idx];
            const cur = p.which === "start"
                ? (p.unit === "hour" ? this.data.startHour : this.data.startMinute)
                : (p.unit === "hour" ? this.data.endHour : this.data.endMinute);
            if (val !== cur) {
                this.applyWheel(p.which, p.unit, val);
            }
            else {
                /* 值没变也贴齐到整格，避免停在两格之间 */
                this.snapWheel(p.which, p.unit, idx);
            }
        }, 140);
    },
    /** 把某个轮盘滚到整数格位置（0.5px 交替，保证 scroll-top 一定发生变化） */
    snapWheel(which, unit, idx) {
        this._snapToggle = !this._snapToggle;
        const target = idx * 40 + (this._snapToggle ? 0.5 : 0);
        const patch = {};
        if (which === "start") {
            if (unit === "hour")
                patch.startHourTop = target;
            else
                patch.startMinTop = target;
        }
        else {
            if (unit === "hour")
                patch.endHourTop = target;
            else
                patch.endMinTop = target;
        }
        /* 程序化吸附会触发 bindscroll，短暂忽略，避免自己触发自己 */
        this._wheelLock = true;
        clearTimeout(this._wheelLockTimer);
        this._wheelLockTimer = setTimeout(() => {
            this._wheelLock = false;
        }, 120);
        this.setData(patch);
    },
    /** 统一切换某个轮盘的值并重算时间 */
    applyWheel(which, unit, val) {
        const patch = {};
        if (which === "start") {
            if (unit === "hour")
                patch.startHour = val;
            else
                patch.startMinute = val;
        }
        else {
            if (unit === "hour")
                patch.endHour = val;
            else
                patch.endMinute = val;
        }
        /* 程序化滚动期间忽略 bindscroll，避免自己触发自己 */
        this._wheelLock = true;
        clearTimeout(this._wheelLockTimer);
        this._wheelLockTimer = setTimeout(() => {
            this._wheelLock = false;
        }, 160);
        this.setData(patch, () => this.rebuildTimes());
    },
    /* ---------- 时间轮盘交互 ---------- */
    onStartHourTap(e) {
        this.applyWheel("start", "hour", e.currentTarget.dataset.value);
    },
    onStartMinTap(e) {
        this.applyWheel("start", "minute", e.currentTarget.dataset.value);
    },
    onEndHourTap(e) {
        this.applyWheel("end", "hour", e.currentTarget.dataset.value);
    },
    onEndMinTap(e) {
        this.applyWheel("end", "minute", e.currentTarget.dataset.value);
    },
    onStartHourScroll(e) {
        this.onWheelScroll(e, "start", "hour");
    },
    onStartMinScroll(e) {
        this.onWheelScroll(e, "start", "minute");
    },
    onEndHourScroll(e) {
        this.onWheelScroll(e, "end", "hour");
    },
    onEndMinScroll(e) {
        this.onWheelScroll(e, "end", "minute");
    },
    /**
     * 根据轮盘重算起止时间。
     * 开始与截止是两个独立的轮盘（各自有日期 / 时 / 分），
     * 截止默认比开始晚 5 小时；用户改开始时间时，截止跟着平移，
     * 保持「5 小时窗口」的语义不变。
     */
    rebuildTimes() {
        var _a;
        const startDate = this.data.startDate || ((_a = this.data.dates[0]) === null || _a === void 0 ? void 0 : _a.value) || this.at(new Date()).slice(0, 10);
        const endDate = this.data.endDate || startDate;
        const sh = String(this.data.startHour).padStart(2, "0");
        const sm = String(this.data.startMinute).padStart(2, "0");
        const eh = String(this.data.endHour).padStart(2, "0");
        const em = String(this.data.endMinute).padStart(2, "0");
        const start = startDate + " " + sh + ":" + sm + ":00";
        const end = endDate + " " + eh + ":" + em + ":00";
        /* 窗口时长 = 截止 − 可取（跨天按真实时间差计算） */
        const diff = new Date(end.replace(" ", "T")).getTime() - new Date(start.replace(" ", "T")).getTime();
        let windowText;
        let windowOk = true;
        if (!isFinite(diff) || diff <= 0) {
            windowText = "截止时间需晚于可取时间，请检查时间";
            windowOk = false;
        }
        else {
            const mins = Math.max(0, Math.round(diff / 60000));
            windowText = mins < 60
                ? mins + " 分钟"
                : Math.floor(mins / 60) + " 小时" + (mins % 60 ? " " + (mins % 60) + " 分" : "");
        }
        const hourIdx = Math.max(0, this.data.hours.indexOf(sh));
        const minIdx = Math.max(0, this.data.minutes.indexOf(sm));
        const endHourIdx = Math.max(0, this.data.hours.indexOf(eh));
        const endMinIdx = Math.max(0, this.data.minutes.indexOf(em));
        this.setData({
            startAt: start,
            deadline: end,
            startAtText: start.slice(0, 16),
            deadlineText: end.slice(0, 16),
            windowText: windowText,
            windowOk: windowOk,
            /* scroll-top 直接定位到整数格（40px/格），选中项正好落在中间红线上 */
            startHourTop: hourIdx * 40,
            startMinTop: minIdx * 40,
            endHourTop: endHourIdx * 40,
            endMinTop: endMinIdx * 40,
        });
    },
    /** Date → YYYY-MM-DD HH:mm:ss */
    at(d) {
        const p = (n) => String(n).padStart(2, "0");
        return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
            " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
    },
    /* ---------- 步骤 ---------- */
    onNext() {
        if (this.data.step === 0 && !this.data.pickupId) {
            this.setData({ locError: "请先选择" + this.data.cfg.pickupLabel + "与" + this.data.cfg.deliveryLabel });
            return;
        }
        if (this.data.step === 0 && !this.data.deliveryId) {
            this.setData({ locError: "请先选择" + this.data.cfg.pickupLabel + "与" + this.data.cfg.deliveryLabel });
            return;
        }
        /* 时间没填全 / 截止早于可取 → 先停在时间步骤，提示已显示在窗口时长处 */
        if (this.data.step === 2 && !this.data.windowOk) {
            wx.showToast({ title: "请检查时间", icon: "none" });
            return;
        }
        this.setData({ locError: "", step: Math.min(3, this.data.step + 1) });
        wx.pageScrollTo({ scrollTop: 0, duration: 200 });
    },
    onPrev() {
        const s = this.data.step;
        if (s <= 0) {
            this.onBack();
            return;
        }
        this.setData({ step: s - 1, locError: "" });
        wx.pageScrollTo({ scrollTop: 0, duration: 200 });
    },
    onStepTap(e) {
        const target = Number(e.currentTarget.dataset.step);
        if (target < this.data.step)
            this.setData({ step: target, locError: "" });
    },
    /* ---------- 表单 ---------- */
    onInput(e) {
        this.setData({ [e.currentTarget.dataset.field]: e.detail.value });
    },
    onItemInput(e) {
        const idx = Number(e.currentTarget.dataset.index);
        const field = e.currentTarget.dataset.field;
        const items = this.data.items.slice();
        const item = Object.assign({}, items[idx]);
        item[field] = e.detail.value;
        items[idx] = item;
        this.setData({ items: items });
    },
    onAddItem() {
        const items = this.data.items.concat([this.newItem("", this.data.cfg.defaultCategory)]);
        this.setData({ items: items });
    },
    onRemoveItem(e) {
        const idx = Number(e.currentTarget.dataset.index);
        const items = this.data.items.slice();
        items.splice(idx, 1);
        this.setData({ items: items });
    },
    onItemCategoryTap(e) {
        const idx = Number(e.currentTarget.dataset.index);
        const value = e.currentTarget.dataset.value;
        const items = this.data.items.slice();
        items[idx] = Object.assign({}, items[idx], { category: value });
        this.setData({ items: items });
    },
    onItemTagTap(e) {
        const idx = Number(e.currentTarget.dataset.index);
        const value = e.currentTarget.dataset.value;
        const items = this.data.items.slice();
        const item = items[idx];
        const tags = (item.tags || []).slice();
        const at = tags.indexOf(value);
        if (at >= 0)
            tags.splice(at, 1);
        else
            tags.push(value);
        items[idx] = Object.assign({}, item, { tags: tags });
        this.setData({ items: items });
    },
    onErrandTypeTap(e) {
        const value = e.currentTarget.dataset.value;
        this.setData({ errandType: this.data.errandType === value ? "" : value });
    },
    /* ---------- 地点 ---------- */
    /** 地点搜索（取件 / 送达共用同一套评分，但结果各自存储） */
    locSearchResults(q) {
        return searchLocations(q, this.data.campus)
            .slice(0, 8)
            .map((l) => ({
            id: l.id,
            name: l.name,
            type: l.type,
            alias: (l.aliases || [])[0] || "",
        }));
    },
    onPickupSearch(e) {
        const q = e.detail.value || "";
        this.setData({ pickupQuery: q, pickupResults: this.locSearchResults(q) });
    },
    onDeliverySearch(e) {
        const q = e.detail.value || "";
        this.setData({ deliveryQuery: q, deliveryResults: this.locSearchResults(q) });
    },
    onPickupLocPick(e) {
        const id = Number(e.currentTarget.dataset.id);
        this.setData({ pickupId: id, pickupQuery: "", pickupResults: [], locError: "" }, () => this.syncLocViews());
    },
    onDeliveryLocPick(e) {
        const id = Number(e.currentTarget.dataset.id);
        this.setData({ deliveryId: id, deliveryQuery: "", deliveryResults: [], locError: "" }, () => this.syncLocViews());
    },
    onResetPickup() {
        this.setData({ pickupId: 0, pickupQuery: "", pickupResults: [] }, () => this.syncLocViews());
    },
    onResetDelivery() {
        this.setData({ deliveryId: 0, deliveryQuery: "", deliveryResults: [] }, () => this.syncLocViews());
    },
    /**
     * 把地点 id 解析成展示用的名称 / 说明。
     * 小程序的 WXML 里不能写 `{{locName(id)}}` 这种函数调用，
     * 必须在 JS 里先算好放进 data，模板里只取值。
     */
    locInfo(id) {
        const l = LOCATIONS.find((x) => x.id === Number(id));
        if (!l)
            return { name: "", meta: "" };
        return {
            name: l.name,
            meta: l.type + (l.desc ? " · " + l.desc : ""),
        };
    },
    /** 重新计算「已选地点」与「详细地址提示」里的文案 */
    syncLocViews() {
        const pk = this.locInfo(this.data.pickupId);
        const dl = this.locInfo(this.data.deliveryId);
        this.setData({
            pickupName: pk.name,
            pickupMeta: pk.meta,
            deliveryName: dl.name,
            deliveryMeta: dl.meta,
            pickupHelper: this.data.pickupId
                ? "已选「" + pk.name + "」，请在此补充具体位置"
                : "选好校内地点后填写，便于接单人找到你",
            deliveryHelper: this.data.deliveryId
                ? "已选「" + dl.name + "」，请在此补充具体位置"
                : "选好校内地点后填写，便于接单人找到你",
        });
    },
    /* ---------- 时间轮盘 ---------- */
    onDateTap(e) {
        const value = e.currentTarget.dataset.value;
        const dates = this.data.dates.map((d) => Object.assign({}, d, { active: d.value === value }));
        this.setData({
            dates: dates,
            startDate: value,
            /* 截止日期跟着走，保持同一天 */
            endDate: value,
        }, () => this.rebuildTimes());
    },
    /** 直接输入开始 / 截止时间 */
    onTimeInput(e) {
        const field = e.currentTarget.dataset.field;
        const raw = (e.detail.value || "").trim();
        const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})/.exec(raw);
        if (!m) {
            this.setData({ [field]: raw });
            return;
        }
        const date = m[1];
        const hh = String(Number(m[2])).padStart(2, "0");
        const mm = m[3];
        const patch = {};
        if (field === "startAt") {
            patch.startDate = date;
            patch.startHour = hh;
            patch.startMinute = mm;
        }
        else {
            patch.endDate = date;
            patch.endHour = hh;
            patch.endMinute = mm;
        }
        this.setData(patch, () => this.rebuildTimes());
    },
    /* ---------- 报酬 ---------- */
    onRewardTap(e) {
        const value = Number(e.currentTarget.dataset.value);
        this.setData({ reward: value, rewardInput: String(value) });
    },
    onRewardInput(e) {
        const raw = e.detail.value || "";
        const value = Math.max(modes.MIN_REWARD, Math.min(modes.MAX_REWARD, Number(raw) || 0));
        this.setData({ rewardInput: raw, reward: value });
    },
    /* ---------- 物品图片 ---------- */
    onAddPhoto(e) {
        const idx = Number(e.currentTarget.dataset.index);
        media
            .pickAndUpload("item", 3)
            .then((files) => {
            if (!files.length)
                return;
            const items = this.data.items.slice();
            const item = Object.assign({}, items[idx]);
            item.photos = (item.photos || []).concat(files);
            items[idx] = item;
            this.setData({ items: items });
        })
            .catch((err) => {
            wx.showToast({ title: err.message || "选择图片失败", icon: "none" });
        });
    },
    onRemovePhoto(e) {
        const idx = Number(e.currentTarget.dataset.index);
        const pi = Number(e.currentTarget.dataset.pindex);
        const items = this.data.items.slice();
        const item = Object.assign({}, items[idx]);
        const photos = (item.photos || []).slice();
        photos.splice(pi, 1);
        item.photos = photos;
        items[idx] = item;
        this.setData({ items: items });
    },
    /* ---------- 提交 ---------- */
    async onSubmit() {
        if (this.data.submitting)
            return;
        const user = users.currentUser();
        if (!user) {
            wx.navigateTo({ url: "/pages/login/login" });
            return;
        }
        if (!this.data.title.trim()) {
            wx.showToast({ title: "请填写委托标题", icon: "none" });
            return;
        }
        if (!this.data.pickupId || !this.data.deliveryId) {
            this.setData({ step: 0, locError: "请先选择" + this.data.cfg.pickupLabel + "与" + this.data.cfg.deliveryLabel });
            return;
        }
        this.setData({ submitting: true });
        try {
            const task = await store.createTask({
                title: this.data.title.trim(),
                campus: this.data.campus,
                category: this.data.items.length ? this.data.items[0].category : this.data.cfg.defaultCategory,
                reward: this.data.reward,
                pickupId: this.data.pickupId,
                pickupDetail: this.data.pickupDetail,
                deliveryId: this.data.deliveryId,
                deliveryDetail: this.data.deliveryDetail,
                availableFrom: this.data.startAt,
                deadline: this.data.deadline,
                items: this.data.items.map((i) => ({
                    name: i.name || this.data.cfg.defaultCategory,
                    category: i.category || this.data.cfg.defaultCategory,
                    tags: i.tags || [],
                    desc: i.desc || "",
                    photos: i.photos || [],
                })),
                tags: this.data.items.length ? (this.data.items[0].tags || []) : [],
                publisherId: user.id,
            });
            subscribe.requestSubscribe(subscribe.SUBSCRIBE_PRESETS.publish);
            this.setData({ submitted: true, code: store.codeOf(task.id) });
            if (task.attachmentFailed)
                wx.showToast({ title: "委托已发布，部分图片上传失败", icon: "none" });
        }
        catch (error) {
            wx.showToast({ title: error.message || "发布失败", icon: "none" });
        }
        finally {
            this.setData({ submitting: false });
        }
    },
    onPublishAgain() {
        this.setData({
            submitted: false,
            step: 0,
            title: "",
            items: [this.newItem("", this.data.cfg.defaultCategory)],
            pickupId: 0,
            deliveryId: 0,
            pickupDetail: "",
            deliveryDetail: "",
        }, () => this.syncLocViews());
        wx.pageScrollTo({ scrollTop: 0, duration: 200 });
    },
    onGoHall() {
        wx.switchTab({ url: "/pages/hall/hall" });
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
                    pickupId: 0,
                    deliveryId: 0,
                    pickupDetail: "",
                    deliveryDetail: "",
                }, () => that.syncLocViews());
            },
        });
    },
    onBack() {
        const pages = getCurrentPages();
        if (pages.length > 1) {
            wx.navigateBack();
            return;
        }
        wx.switchTab({ url: "/pages/index/index" });
    },
    onPrivacyAgree() {
        onPrivacyAgreed(this);
    },
    onPrivacyReject() {
        onPrivacyRejected(this);
    },
    noop() { },
});
