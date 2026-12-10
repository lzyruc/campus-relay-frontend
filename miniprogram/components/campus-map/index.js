/**
 * 校园地图 —— canvas 2d 渲染
 * ------------------------------------------------------------
 * Web 端用 SVG <path> + viewBox 实现，小程序无 DOM，
 * 这里用同一批几何数据 + canvas 2d 绘制，视觉与交互保持一致。
 *
 * 交互：双指捏合缩放 / 单指拖动平移 / 点击片区气泡筛选
 */
const GEO_ZHONGGUANCUN = require("../../utils/map-geo");
const GEO_TONGZHOU = require("../../utils/map-geo-tongzhou");
const { MAP_W, MAP_H, ZONES, buildingColor, zoneColor, GREEN_FILL, GREEN_STROKE, PITCH_FILL, PITCH_STROKE, WATER_FILL, WATER_STROKE, PAPER, INK } = require("../../utils/map-style");
const { projectFor } = require("../../utils/config");
const CAMPUS_ZONES = function (campus) {
    return ZONES.filter(function (z) { return (z.campus || "zhongguancun") === campus; });
};
const { LOCATIONS } = require("../../utils/map-locations");
const ZOOM_MIN = 1;
const ZOOM_MAX = 6;
const BOUND = { x0: -MAP_W * 0.3, x1: MAP_W * 1.3, y0: -MAP_H * 0.3, y1: MAP_H * 1.3 };
const GATE_IDS = [59, 60, 61];
Component({
    options: { addGlobalClass: true },
    properties: {
        pickupId: { type: Number, value: 0 },
        deliveryId: { type: Number, value: 0 },
        showRoute: { type: Boolean, value: false },
        showBubbles: { type: Boolean, value: false },
        zoneCounts: { type: Object, value: {} },
        highlightZone: { type: String, value: "" },
        plain: { type: Boolean, value: false },
        mini: { type: Boolean, value: true },
        compact: { type: Boolean, value: false },
        /** 地图高度（px）；传 0 表示按宽度 × 1000/700 自适应 */
        height: { type: Number, value: 0 },
        /** 校区：中关村 / 通州 */
        campus: { type: String, value: "zhongguancun" },
    },
    data: {
        zoomLabel: "100%",
        showZoom: false,
        gatePts: [],
        /* 容器高度：按矢量图 viewBox 1000×700 的比例算，
           和网页端 aspect-[1000/700] 一致（≈10:7，介于 4:3 与 3:2 之间） */
        boxH: 260,
    },
    lifetimes: {
        attached() {
            this.geo = this.data.campus === "tongzhou" ? GEO_TONGZHOU : GEO_ZHONGGUANCUN;
            this.view = { zoom: 1, panX: 0, panY: 0 };
            this.ready = false;
            this.cssW = 0;
            this.cssH = 0;
            this.dashOffset = 0;
            this.dashTimer = null;
        },
        ready() {
            this.initCanvas();
            this.syncDashFlow();
        },
        detached() {
            this.ready = false;
            this.stopDashFlow();
        },
        pageLifetimes: {
            /* 页面切到后台就停掉动画，避免空跑 */
            hide() {
                this.stopDashFlow();
            },
            show() {
                /* 从别的页面回来时 canvas 可能被回收 / 尺寸变化，重新保证一次 */
                this.syncDashFlow();
                if (!this.ready)
                    this.initCanvas();
                else
                    this.draw();
            },
        },
    },
    observers: {
        "campus, pickupId, deliveryId, showRoute, zoneCounts, highlightZone": function () {
            this.geo = this.data.campus === "tongzhou" ? GEO_TONGZHOU : GEO_ZHONGGUANCUN;
            this.syncDashFlow();
            if (this.ready) {
                this.computeGates();
                this.draw();
            }
        },
    },
    methods: {
        /** 只有在有路线时才启动流动动画 */
        syncDashFlow() {
            const need = !!(this.data.showRoute && this.data.pickupId && this.data.deliveryId);
            if (need)
                this.startDashFlow();
            else
                this.stopDashFlow();
        },
        /** 初始化 canvas（组件挂载瞬间布局可能还没就绪，失败时自动重试） */
        initCanvas(retry = 0) {
            /* 注意：组件内必须用 .in(this) 限定查询范围，
               否则会落到页面作用域，找不到组件内部的 canvas。
               先量 .cm-wrap 的宽度（用来按比例算高度），
               再取 #campus-map 的 canvas 节点来绘图。 */
            this.createSelectorQuery()
                .in(this)
                .select(".cm-wrap")
                .boundingClientRect()
                .exec((res) => {
                const rect = res && res[0];
                if (!rect || !rect.width) {
                    /* 父容器还没布局出来（例如刚 wx:if 显示）→ 重试 */
                    if (retry < 8)
                        setTimeout(() => this.initCanvas(retry + 1), 80);
                    return;
                }
                const w = rect.width;
                const h = this.data.height > 0
                    ? this.data.height
                    : Math.round((w * MAP_H) / MAP_W) || 260;
                /* 先把高度写进布局，等 setData 回调后再取 canvas 节点 */
                this.setData({ boxH: h }, () => this.initCanvasNode(w, h, retry));
            });
        },
        /** 取 canvas 节点并开始绘制（节点未就绪时重试） */
        initCanvasNode(w, h, retry = 0) {
            this.createSelectorQuery()
                .in(this)
                .select("#campus-map")
                .fields({ node: true, size: true })
                .exec((res) => {
                if (!res || !res[0] || !res[0].node) {
                    if (retry < 8)
                        setTimeout(() => this.initCanvasNode(w, h, retry + 1), 80);
                    return;
                }
                const canvas = res[0].node;
                const ctx = canvas.getContext("2d");
                let dpr = 2;
                try {
                    if (typeof wx.getWindowInfo === "function") {
                        dpr = wx.getWindowInfo().pixelRatio || 2;
                    }
                    else {
                        dpr = wx.getSystemInfoSync().pixelRatio || 2;
                    }
                }
                catch (e) {
                    dpr = 2;
                }
                const cw = res[0].width || w || 320;
                const ch = h || res[0].height || 260;
                canvas.width = cw * dpr;
                canvas.height = ch * dpr;
                ctx.scale(dpr, dpr);
                this.canvas = canvas;
                this.ctx = ctx;
                this.cssW = cw;
                this.cssH = ch;
                this.computeGates();
                this.ready = true;
                this.draw();
                this.measureRect();
            });
        },
        /** 计算校门坐标 */
        computeGates() {
            const gates = [];
            const gateIds = this.data.campus === "zhongguancun" ? GATE_IDS : [];
            gateIds.forEach((id) => {
                const l = LOCATIONS.find((x) => x.id === id);
                if (!l)
                    return;
                const q = projectFor(this.data.campus, l.lon, l.lat, MAP_W, MAP_H);
                gates.push({ id: id, name: l.name.replace("中国人民大学", ""), x: q.x, y: q.y });
            });
            this.setData({ gatePts: gates });
        },
        /** 测量 canvas 位置（点击坐标换算用） */
        measureRect(retry = 0) {
            this.createSelectorQuery()
                .in(this)
                .select("#campus-map")
                .boundingClientRect((rect) => {
                if (rect)
                    this.rect = rect;
                else if (retry < 5)
                    setTimeout(() => this.measureRect(retry + 1), 80);
            })
                .exec();
        },
        /** 逻辑坐标 → 屏幕坐标 */
        toScreen(x, y) {
            const v = this.view;
            const w = MAP_W / v.zoom;
            const h = MAP_H / v.zoom;
            const cx = MAP_W / 2 + v.panX;
            const cy = MAP_H / 2 + v.panY;
            return {
                x: ((x - (cx - w / 2)) / w) * this.cssW,
                y: ((y - (cy - h / 2)) / h) * this.cssH,
            };
        },
        /** 限制平移范围 */
        clampPan(px, py, zoom) {
            const halfW = MAP_W / zoom / 2;
            const halfH = MAP_H / zoom / 2;
            const minX = BOUND.x0 + halfW;
            const maxX = BOUND.x1 - halfW;
            const minY = BOUND.y0 + halfH;
            const maxY = BOUND.y1 - halfH;
            const cx = Math.max(minX, Math.min(maxX, MAP_W / 2 + px));
            const cy = Math.max(minY, Math.min(maxY, MAP_H / 2 + py));
            return { x: cx - MAP_W / 2, y: cy - MAP_H / 2 };
        },
        /* ---------- 绘制 ---------- */
        draw() {
            const ctx = this.ctx;
            if (!ctx || !this.cssW)
                return;
            const W = this.cssW;
            const H = this.cssH;
            ctx.clearRect(0, 0, W, H);
            ctx.fillStyle = PAPER;
            ctx.fillRect(0, 0, W, H);
            /* 网格 */
            ctx.strokeStyle = "rgba(32,44,42,0.06)";
            ctx.lineWidth = 0.6;
            const step = 25;
            const v = this.view;
            const vw = MAP_W / v.zoom;
            const vh = MAP_H / v.zoom;
            const ox = MAP_W / 2 + v.panX - vw / 2;
            const oy = MAP_H / 2 + v.panY - vh / 2;
            for (let gx = Math.ceil(ox / step) * step; gx < ox + vw; gx += step) {
                const p = this.toScreen(gx, 0);
                ctx.beginPath();
                ctx.moveTo(p.x, 0);
                ctx.lineTo(p.x, H);
                ctx.stroke();
            }
            for (let gy = Math.ceil(oy / step) * step; gy < oy + vh; gy += step) {
                const p = this.toScreen(0, gy);
                ctx.beginPath();
                ctx.moveTo(0, p.y);
                ctx.lineTo(W, p.y);
                ctx.stroke();
            }
            this.drawZones();
            this.drawWater();
            this.drawGreen();
            this.drawRoads();
            this.drawBuildings();
            this.drawLabels();
            this.drawGates();
            this.drawRoute();
            this.drawPins();
            this.drawBubbles();
        },
        /** 描一条逻辑路径 */
        strokePath(ctx, pts, close) {
            if (!pts.length)
                return;
            const p0 = this.toScreen(pts[0][0], pts[0][1]);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            for (let i = 1; i < pts.length; i++) {
                const p = this.toScreen(pts[i][0], pts[i][1]);
                ctx.lineTo(p.x, p.y);
            }
            if (close)
                ctx.closePath();
        },
        drawZones() {
            const ctx = this.ctx;
            const hi = this.data.highlightZone;
            this.geo.ZONE_CIRCLES.forEach((z) => {
                const zc = zoneColor(z.k);
                const dim = hi && hi !== z.k ? 0.45 : 1;
                const c = this.toScreen(z.x, z.y);
                const r = (z.r / (MAP_W / this.view.zoom)) * this.cssW;
                ctx.globalAlpha = dim;
                ctx.beginPath();
                ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
                ctx.fillStyle = zc.wash;
                ctx.fill();
                ctx.setLineDash([3, 5]);
                ctx.strokeStyle = zc.edge;
                ctx.lineWidth = 1;
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.beginPath();
                ctx.arc(c.x, c.y, r * 0.62, 0, Math.PI * 2);
                ctx.fillStyle = zc.wash;
                ctx.globalAlpha = dim * 0.85;
                ctx.fill();
                ctx.globalAlpha = 1;
            });
        },
        drawWater() {
            const ctx = this.ctx;
            this.geo.WATER.forEach((w) => {
                this.strokePath(ctx, w.d, true);
                ctx.fillStyle = WATER_FILL;
                ctx.fill();
                ctx.strokeStyle = WATER_STROKE;
                ctx.lineWidth = 1;
                ctx.stroke();
            });
        },
        drawGreen() {
            const ctx = this.ctx;
            this.geo.GREEN.forEach((g) => {
                this.strokePath(ctx, g.d, true);
                ctx.fillStyle = g.k ? PITCH_FILL : GREEN_FILL;
                ctx.fill();
                ctx.strokeStyle = g.k ? PITCH_STROKE : GREEN_STROKE;
                ctx.lineWidth = 0.8;
                ctx.stroke();
            });
        },
        drawRoads() {
            const ctx = this.ctx;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.strokeStyle = "rgba(32,44,42,0.24)";
            this.geo.ROADS.forEach((r) => {
                this.strokePath(ctx, r.d, false);
                ctx.lineWidth = Math.max(0.6, r.w);
                ctx.stroke();
            });
        },
        drawBuildings() {
            const ctx = this.ctx;
            this.geo.BUILDINGS.forEach((b) => {
                const bc = buildingColor(b.c);
                this.strokePath(ctx, b.d, true);
                ctx.fillStyle = bc.fill;
                ctx.fill();
                ctx.strokeStyle = bc.stroke;
                ctx.lineWidth = 0.9;
                ctx.lineJoin = "round";
                ctx.stroke();
            });
        },
        drawLabels() {
            const ctx = this.ctx;
            /* 字号跟着缩放走 —— 和网页端 SVG 的行为一致：
               SVG 里文字和图形在同一个 viewBox 里缩放，字号不变但视觉上一起变大；
               canvas 里没有 viewBox，必须自己把字号乘上缩放倍数，
               这样「字跟着地图一起放大缩小」才对得上。
               设一个上限，避免放到最大时字糊成一团盖住地图。 */
            /* 基准字号比旧版小：初始视图不再互相重叠；
               字号随 zoom 线性放大，放大时和地图一起变大 */
            const base = this.data.compact ? 5 : 6;
            const scale = this.view.zoom;
            const size = Math.min(base * scale, base * 3.2);
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.lineJoin = "round";
            this.geo.LABELS.forEach((l, labelIndex) => {
                /* 初始视图只画一半注记，避免字叠在一起；
                   放大到 1.4 倍后全部显示。 */
                if (scale < 1.4 && labelIndex % 2 === 1)
                    return;
                /* 字号小到看不清时跳过 */
                if (size < 5)
                    return;
                const p = this.toScreen(l.x, l.y);
                ctx.font = "500 " + size + "px sans-serif";
                ctx.strokeStyle = PAPER;
                ctx.lineWidth = Math.max(1.6, size * 0.16);
                ctx.strokeText(l.n, p.x, p.y);
                ctx.fillStyle = buildingColor(l.c).text;
                ctx.fillText(l.n, p.x, p.y);
            });
            ctx.textAlign = "left";
            ctx.textBaseline = "alphabetic";
        },
        drawGates() {
            const ctx = this.ctx;
            const base = this.data.compact ? 5 : 6;
            const scale = this.view.zoom;
            const size = Math.min(base * scale, base * 3.2);
            this.data.gatePts.forEach((g) => {
                const p = this.toScreen(g.x, g.y);
                ctx.beginPath();
                ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
                ctx.fillStyle = INK;
                ctx.fill();
                ctx.beginPath();
                ctx.arc(p.x, p.y, 1.7, 0, Math.PI * 2);
                ctx.fillStyle = PAPER;
                ctx.fill();
                /* 校门名称始终保留（和网页端一致） */
                ctx.font = "600 " + size + "px sans-serif";
                ctx.textAlign = "left";
                ctx.fillStyle = INK;
                ctx.fillText(g.name, p.x + 8, p.y + 3);
            });
        },
        /** 取送路线（贝塞尔近似，与 Web 端一致） */
        drawRoute() {
            if (!this.data.showRoute || !this.data.pickupId || !this.data.deliveryId)
                return;
            const pk = LOCATIONS.find((l) => l.id === this.data.pickupId);
            const dl = LOCATIONS.find((l) => l.id === this.data.deliveryId);
            if (!pk || !dl)
                return;
            const a = projectFor(this.data.campus, pk.lon, pk.lat, MAP_W, MAP_H);
            const b = projectFor(this.data.campus, dl.lon, dl.lat, MAP_W, MAP_H);
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.sqrt(dx * dx + dy * dy) || 1;
            const off = Math.min(110, len * 0.2);
            const cx = a.x - (dy / len) * off;
            const cy = a.y + (dx / len) * off;
            const ctx = this.ctx;
            const p0 = this.toScreen(a.x, a.y);
            const pc = this.toScreen(cx, cy);
            const p1 = this.toScreen(b.x, b.y);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.quadraticCurveTo(pc.x, pc.y, p1.x, p1.y);
            ctx.strokeStyle = "rgba(200,111,88,0.2)";
            ctx.lineWidth = 8;
            ctx.lineCap = "round";
            ctx.stroke();
            /* 虚线偏移随时间推进，形成「路线流动」的动态效果
               （对应网页端 dash-flow + offsetDistance 动画） */
            ctx.strokeStyle = "#c86f58";
            ctx.lineWidth = 2.8;
            ctx.setLineDash([7, 9]);
            ctx.lineDashOffset = -this.dashOffset;
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.lineDashOffset = 0;
        },
        /** 路线流动动画：定时推进虚线偏移 */
        startDashFlow() {
            if (this.dashTimer)
                return;
            this.dashOffset = 0;
            this.dashTimer = setInterval(() => {
                this.dashOffset = (this.dashOffset || 0) + 0.6;
                if (this.ready)
                    this.draw();
            }, 33);
        },
        stopDashFlow() {
            if (this.dashTimer) {
                clearInterval(this.dashTimer);
                this.dashTimer = null;
            }
        },
        drawPins() {
            const ctx = this.ctx;
            if (this.data.pickupId) {
                const l = LOCATIONS.find((x) => x.id === this.data.pickupId);
                if (l) {
                    const q = projectFor(this.data.campus, l.lon, l.lat, MAP_W, MAP_H);
                    const p = this.toScreen(q.x, q.y);
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
                    ctx.fillStyle = "rgba(174,17,42,0.16)";
                    ctx.fill();
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
                    ctx.fillStyle = "#ae112a";
                    ctx.fill();
                    ctx.strokeStyle = PAPER;
                    ctx.lineWidth = 2.2;
                    ctx.stroke();
                    ctx.font = "700 10px sans-serif";
                    ctx.textAlign = "center";
                    ctx.fillStyle = "#ae112a";
                    ctx.fillText("取", p.x, p.y - 15);
                }
            }
            if (this.data.deliveryId) {
                const l = LOCATIONS.find((x) => x.id === this.data.deliveryId);
                if (l) {
                    const q = projectFor(this.data.campus, l.lon, l.lat, MAP_W, MAP_H);
                    const p = this.toScreen(q.x, q.y);
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
                    ctx.fillStyle = "rgba(38,155,104,0.16)";
                    ctx.fill();
                    ctx.fillStyle = "#269b68";
                    ctx.fillRect(p.x - 6, p.y - 6, 12, 12);
                    ctx.strokeStyle = PAPER;
                    ctx.lineWidth = 2;
                    ctx.strokeRect(p.x - 6, p.y - 6, 12, 12);
                    ctx.font = "700 10px sans-serif";
                    ctx.textAlign = "center";
                    ctx.fillStyle = "#269b68";
                    ctx.fillText("送", p.x, p.y - 14);
                }
            }
            ctx.textAlign = "left";
        },
        drawBubbles() {
            if (!this.data.showBubbles)
                return;
            const ctx = this.ctx;
            const counts = this.data.zoneCounts || {};
            const hi = this.data.highlightZone;
            CAMPUS_ZONES(this.data.campus).forEach((z) => {
                const pos = projectFor(this.data.campus, z.lon, z.lat, MAP_W, MAP_H);
                const count = counts[z.key] || 0;
                const r = count > 0 ? 12 + Math.min(count, 6) * 2.4 : 9;
                const zc = zoneColor(z.key);
                const p = this.toScreen(pos.x, pos.y);
                const isActive = hi === z.key;
                const dim = hi && hi !== z.key;
                ctx.globalAlpha = dim ? 0.4 : 1;
                ctx.beginPath();
                ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
                ctx.fillStyle = zc.dot;
                ctx.fill();
                ctx.strokeStyle = PAPER;
                ctx.lineWidth = 2;
                ctx.stroke();
                if (isActive) {
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
                    ctx.strokeStyle = zc.dot;
                    ctx.lineWidth = 1.5;
                    ctx.stroke();
                }
                if (count > 0) {
                    ctx.font = "700 10px sans-serif";
                    ctx.textAlign = "center";
                    ctx.textBaseline = "middle";
                    ctx.fillStyle = "#ffffff";
                    ctx.fillText(String(count), p.x, p.y);
                }
                ctx.globalAlpha = 1;
                ctx.textAlign = "left";
                ctx.textBaseline = "alphabetic";
            });
        },
        /* ---------- 缩放 / 平移 ---------- */
        onZoomTap() {
            this.applyZoom(this.view.zoom * 1.4);
        },
        onZoomOutTap() {
            this.applyZoom(this.view.zoom / 1.4);
        },
        onResetTap() {
            this.view.zoom = 1;
            this.view.panX = 0;
            this.view.panY = 0;
            this.syncZoomLabel();
            this.draw();
        },
        applyZoom(z) {
            const next = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
            this.view.zoom = next;
            const c = this.clampPan(this.view.panX, this.view.panY, next);
            this.view.panX = c.x;
            this.view.panY = c.y;
            this.syncZoomLabel();
            this.draw();
        },
        syncZoomLabel() {
            /* 百分比一直显示，用户才知道当前缩放状态 */
            this.setData({
                zoomLabel: Math.round(this.view.zoom * 100) + "%",
            });
        },
        /* ---------- 触摸手势 ---------- */
        onTouchStart(e) {
            const touches = e.touches;
            if (touches.length === 1) {
                this.drag = { mode: "pan", x: touches[0].clientX, y: touches[0].clientY, moved: false };
            }
            else if (touches.length === 2) {
                this.drag = {
                    mode: "pinch",
                    startDist: this.touchDist(touches),
                    startZoom: this.view.zoom,
                    startPanX: this.view.panX,
                    startPanY: this.view.panY,
                };
            }
        },
        onTouchMove(e) {
            const d = this.drag;
            if (!d)
                return;
            const touches = e.touches;
            if (d.mode === "pan" && touches.length === 1) {
                const dx = touches[0].clientX - d.x;
                const dy = touches[0].clientY - d.y;
                if (!d.moved && Math.hypot(dx, dy) < 3)
                    return;
                d.moved = true;
                const v = this.view;
                const w = MAP_W / v.zoom;
                const h = MAP_H / v.zoom;
                const mx = (dx / this.cssW) * w;
                const my = (dy / this.cssH) * h;
                const c = this.clampPan(v.panX - mx, v.panY - my, v.zoom);
                v.panX = c.x;
                v.panY = c.y;
                this.draw();
            }
            else if (d.mode === "pinch" && touches.length === 2) {
                const dist = this.touchDist(touches);
                if (!dist || !d.startDist)
                    return;
                const scale = dist / d.startDist;
                const next = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, d.startZoom * scale));
                this.view.zoom = next;
                const c = this.clampPan(d.startPanX, d.startPanY, next);
                this.view.panX = c.x;
                this.view.panY = c.y;
                this.syncZoomLabel();
                this.draw();
            }
        },
        onTouchEnd(e) {
            const d = this.drag;
            this.drag = null;
            if (!d)
                return;
            /* 单击（未拖动）→ 命中片区气泡则派发事件 */
            if (d.mode === "pan" && !d.moved && e.changedTouches && e.changedTouches.length) {
                const t = e.changedTouches[0];
                const hit = this.hitZone(t.clientX, t.clientY);
                if (hit) {
                    this.triggerEvent("zoneTap", { zone: hit });
                }
            }
        },
        touchDist(touches) {
            const dx = touches[0].clientX - touches[1].clientX;
            const dy = touches[0].clientY - touches[1].clientY;
            return Math.sqrt(dx * dx + dy * dy);
        },
        /** 判断点击是否落在片区气泡上 */
        hitZone(clientX, clientY) {
            if (!this.data.showBubbles || !this.rect)
                return null;
            const x = clientX - this.rect.left;
            const y = clientY - this.rect.top;
            const counts = this.data.zoneCounts || {};
            const zones = CAMPUS_ZONES(this.data.campus);
            for (let i = 0; i < zones.length; i++) {
                const z = zones[i];
                const pos = projectFor(this.data.campus, z.lon, z.lat, MAP_W, MAP_H);
                const count = counts[z.key] || 0;
                const r = count > 0 ? 12 + Math.min(count, 6) * 2.4 : 9;
                const p = this.toScreen(pos.x, pos.y);
                if (Math.hypot(x - p.x, y - p.y) <= r + 6) {
                    return z.key;
                }
            }
            return null;
        },
    },
});
