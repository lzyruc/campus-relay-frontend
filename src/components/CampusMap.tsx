"use client";

import { useBackendData } from "@/lib/backend-data";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useInView } from "motion/react";
import {
  getLocation, projectFor, zonesOfCampus, tasksOfCampus,
  CAMPUS_INFO, CAMPUS_BOUNDS_BY_KEY, type CampusKey, type Zone,
} from "@/lib/campus";
import GEO from "@/lib/campus-geo.json";
import GEO_TONGZHOU from "@/lib/campus-geo-tongzhou.json";
import {
  buildingColor, zoneColor, GREEN_FILL, GREEN_STROKE,
  PITCH_FILL, PITCH_STROKE, WATER_FILL, WATER_STROKE,
} from "@/lib/map-colors";

/* ============================================================
   CampusMap —— 人大中关村 / 通州校区矢量地图
   建筑轮廓 / 道路 / 绿地来自 OpenStreetMap（ODbL）
   两套几何分别使用各自的经纬度范围与等距投影，互不混用
   ============================================================ */

interface Props {
  pickupId?: number;
  deliveryId?: number;
  showRoute?: boolean;
  showBubbles?: boolean;
  compact?: boolean;
  interactive?: boolean;
  /** 开启缩放 / 平移（主页封面等纯展示场景关闭） */
  panZoom?: boolean;
  onBubbleClick?: (zoneKey: string) => void;
  /** 外部高亮的片区（与列表 hover 联动） */
  highlightZone?: string | null;
  /**
   * 小程序模式：只隐藏右上角的图例（Legend），
   * 建筑名、校门名、经纬度、悬浮图注等地图信息全部保留。
   */
  plain?: boolean;
  /**
   * 触屏模式：手机上用双指捏合缩放 + 单指拖动，
   * 触摸地图时不会带动页面上下滚动。
   */
  touch?: boolean;
  /**
   * 小程序配色：控件改用红白配色，和手机端界面统一。
   */
  mini?: boolean;
  /** 校区：中关村 / 通州 */
  campus?: CampusKey;
  className?: string;
}

const W = 1000;
const H = 700;
const GATE_IDS = [59, 60, 61];

/** 缩放范围 */
const ZOOM_MIN = 1;
const ZOOM_MAX = 6;

/** 允许视野移动到的范围（留余量，避免拖到完全空白） */
const BOUND = { x0: -W * 0.3, x1: W * 1.3, y0: -H * 0.3, y1: H * 1.3 };

/** 图例项：建筑功能分类 */
const LEGEND = [
  { key: "edu", label: "教学科研" },
  { key: "dorm", label: "宿舍公寓" },
  { key: "food", label: "餐饮" },
  { key: "commercial", label: "商业办公" },
  { key: "sport", label: "体育场馆" },
  { key: "med", label: "医疗" },
].map((it) => ({ ...buildingColor(it.key), label: it.label }));

export function CampusMap({
  pickupId, deliveryId, showRoute = false, showBubbles = false,
  compact = false, interactive = false, panZoom = true,
  onBubbleClick, highlightZone, plain = false, touch = false, mini = false,
  campus = "zhongguancun", className = "",
}: Props) {
  const geo = campus === "tongzhou" ? GEO_TONGZHOU : GEO;
  const campusZones = useMemo(() => zonesOfCampus(campus), [campus]);
  const campusTasks = useMemo(() => tasksOfCampus(campus), [campus]);
  const [hovered, setHovered] = useState<number | null>(null);
  const [activeZone, setActiveZone] = useState<string | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });

  /* ---------- 缩放 / 平移 ---------- */
  /**
   * 实现要点：
   * 1. 视图状态放在 ref 里，通过直接改 svg 的 viewBox 属性更新，
   *    避免每帧触发 React 重渲染（缩放卡顿的根因）。
   * 2. pan 的符号：viewBox 的 x/y 是"视野左上角"，地图往右移 = 视野要往左看，
   *    所以 pan.x 要减小。即 screenDx > 0（鼠标右移）→ pan.x 减小。
   * 3. wheel 用原生 addEventListener 且 passive:false，
   *    React 的 onWheel 是被动监听器，preventDefault 无效，页面会跟着滚。
   */
  const viewRef = useRef({ zoom: 1, panX: 0, panY: 0 });
  const zoomLabelRef = useRef<HTMLSpanElement>(null);
  const resetBtnRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0, moved: false });

  /* ---------- 触屏：双指捏合缩放 ---------- */
  /**
   * 手机端的缩放手势：
   * - 两根手指按住 → 记录初始间距与初始缩放
   * - 移动 → 按间距比例缩放（以两指中点为锚点）
   * - 抬起 → 复位手势状态
   *
   * 关键点：捏合期间必须 preventDefault，否则浏览器会当成页面缩放。
   * 用原生 touch 监听 + passive:false 才能拦住。
   */
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    startPanX: number;
    startPanY: number;
    midX: number;
    midY: number;
  }>({
    active: false,
    startDist: 0,
    startZoom: 1,
    startPanX: 0,
    startPanY: 0,
    midX: 0,
    midY: 0,
  });

  /** 把当前视图状态写进 svg 的 viewBox（不经过 React） */
  const applyView = useCallback(() => {
    const svg = ref.current;
    if (!svg) return;
    const { zoom, panX, panY } = viewRef.current;
    const w = W / zoom;
    const h = H / zoom;
    const cx = W / 2 + panX;
    const cy = H / 2 + panY;
    svg.setAttribute(
      "viewBox",
      `${(cx - w / 2).toFixed(2)} ${(cy - h / 2).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`,
    );
    // 同步百分比显示
    if (zoomLabelRef.current) {
      zoomLabelRef.current.textContent = `${Math.round(zoom * 100)}%`;
    }
    if (resetBtnRef.current) {
      resetBtnRef.current.hidden = zoom <= ZOOM_MIN + 0.01;
    }
  }, []);

  /** 限制平移范围（防止拖到完全空白） */
  const clampPan = useCallback((px: number, py: number, zoom: number) => {
    const halfW = W / zoom / 2;
    const halfH = H / zoom / 2;
    const minX = BOUND.x0 + halfW;
    const maxX = BOUND.x1 - halfW;
    const minY = BOUND.y0 + halfH;
    const maxY = BOUND.y1 - halfH;
    const cx = Math.max(minX, Math.min(maxX, W / 2 + px));
    const cy = Math.max(minY, Math.min(maxY, H / 2 + py));
    return { x: cx - W / 2, y: cy - H / 2 };
  }, []);

  /** 屏幕坐标 → SVG 坐标（基于当前 viewBox） */
  const toSvgPoint = useCallback((clientX: number, clientY: number) => {
    const svg = ref.current;
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    const { zoom, panX, panY } = viewRef.current;
    const w = W / zoom;
    const h = H / zoom;
    const cx = W / 2 + panX;
    const cy = H / 2 + panY;
    return {
      x: cx - w / 2 + ((clientX - r.left) / r.width) * w,
      y: cy - h / 2 + ((clientY - r.top) / r.height) * h,
    };
  }, []);

  /** 以某个 SVG 点为锚点缩放 */
  const zoomAt = useCallback(
    (factor: number, anchorX?: number, anchorY?: number) => {
      const v = viewRef.current;
      const prev = v.zoom;
      const next = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, prev * factor));
      if (next === prev) return;

      if (anchorX === undefined || anchorY === undefined) {
        v.zoom = next;
      } else {
        // 锚点下的图形保持不动：锚点相对视野中心的偏移要按比例缩放
        const ratio = next / prev;
        const curCx = W / 2 + v.panX;
        const curCy = H / 2 + v.panY;
        const nx = anchorX - (anchorX - curCx) * ratio;
        const ny = anchorY - (anchorY - curCy) * ratio;
        v.panX = nx - W / 2;
        v.panY = ny - H / 2;
      }
      v.zoom = next;
      const c = clampPan(v.panX, v.panY, next);
      v.panX = c.x;
      v.panY = c.y;
      applyView();
    },
    [clampPan, applyView],
  );

  const resetView = useCallback(() => {
    const v = viewRef.current;
    v.zoom = ZOOM_MIN;
    v.panX = 0;
    v.panY = 0;
    applyView();
  }, [applyView]);

  /* ---------- 原生事件绑定：wheel 必须非被动才能阻止页面滚动 ---------- */
  useEffect(() => {
    const svg = ref.current;
    if (!svg || !panZoom) return;

    /** 滚轮 / 触控板缩放 */
    const onWheelNative = (e: WheelEvent) => {
      // 阻止页面滚动与浏览器缩放，这是 React onWheel 做不到的
      e.preventDefault();
      e.stopPropagation();

      // 触控板双指捏合会带上 ctrlKey；两种情况统一按缩放处理
      // deltaMode: 0=像素 1=行 2=页
      let delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 16;
      else if (e.deltaMode === 2) delta *= 100;

      // 归一化，避免触控板微小增量导致缩放过于敏感
      const factor = Math.exp(-delta * 0.0015);

      const pt = toSvgPoint(e.clientX, e.clientY);
      if (!pt) {
        zoomAt(factor);
        return;
      }
      zoomAt(factor, pt.x, pt.y);
    };

    svg.addEventListener("wheel", onWheelNative, { passive: false });
    return () => svg.removeEventListener("wheel", onWheelNative);
  }, [panZoom, toSvgPoint, zoomAt]);

  /* ---------- 拖拽平移（鼠标端） ---------- */
  /**
   * 触屏模式下（touch=true）平移交给 touch 事件处理，
   * 这里直接跳过，避免同一次滑动被 pointer 与 touch 各算一遍。
   */
  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!panZoom || touch) return;
      if (e.pointerType === "touch") return;
      if (e.button !== 0) return;
      // 气泡本身可点击时不要抢走点击
      if ((e.target as HTMLElement).closest("[data-bubble]")) return;
      const v = viewRef.current;
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        originX: v.panX,
        originY: v.panY,
        moved: false,
      };
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    [panZoom, touch],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (touch) return;
      const d = dragRef.current;
      if (!d.active) return;
      const svg = ref.current;
      if (!svg) return;
      const r = svg.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;

      // 鼠标位移（屏幕像素）
      const sdx = e.clientX - d.startX;
      const sdy = e.clientY - d.startY;
      if (!d.moved && Math.hypot(sdx, sdy) < 3) return; // 阈值：区分点击与拖动
      d.moved = true;

      const v = viewRef.current;
      // 屏幕位移 → viewBox 单位
      const dx = (sdx / r.width) * (W / v.zoom);
      const dy = (sdy / r.height) * (H / v.zoom);
      // 方向修正：鼠标右移 → 地图跟着右移 → 视野要左移 → panX 减小
      const c = clampPan(d.originX - dx, d.originY - dy, v.zoom);
      v.panX = c.x;
      v.panY = c.y;
      applyView();
    },
    [clampPan, applyView, touch],
  );

  const endDrag = useCallback(() => {
    dragRef.current.active = false;
  }, []);

  /* ---------- 触屏手势：单指拖动 + 双指捏合 ---------- */
  /**
   * 手机端要点：
   * 1. touch-action: none（见 svg 的 style）—— 让浏览器不要把触摸当成页面滚动，
   *    这样在地图上滑动只会移动地图，不会带动上下翻页。
   * 2. 双指捏合时 preventDefault —— 否则会触发浏览器的整页缩放。
   * 3. 触屏模式下 pointer 事件不再参与平移（避免与 touch 事件重复处理），
   *    鼠标端仍走 pointer 事件，两套互不干扰。
   */
  useEffect(() => {
    const svg = ref.current;
    if (!svg || !touch || !panZoom) return;

    const distOf = (t: TouchList) =>
      Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

    const midOf = (t: TouchList) => ({
      x: (t[0].clientX + t[1].clientX) / 2,
      y: (t[0].clientY + t[1].clientY) / 2,
    });

    /** 单指拖动的公共处理 */
    const dragBy = (clientX: number, clientY: number) => {
      const d = dragRef.current;
      if (!d.active) return;
      const svgEl = ref.current;
      if (!svgEl) return;
      const r = svgEl.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;

      const sdx = clientX - d.startX;
      const sdy = clientY - d.startY;
      if (!d.moved && Math.hypot(sdx, sdy) < 3) return; // 阈值：区分点击与拖动
      d.moved = true;

      const v = viewRef.current;
      const dx = (sdx / r.width) * (W / v.zoom);
      const dy = (sdy / r.height) * (H / v.zoom);
      // 手指右移 → 地图跟着右移 → 视野要左移 → panX 减小
      const c = clampPan(d.originX - dx, d.originY - dy, v.zoom);
      v.panX = c.x;
      v.panY = c.y;
      applyView();
    };

    /** 以单指起点重新建立拖动基准 */
    const beginDrag = (clientX: number, clientY: number) => {
      const v = viewRef.current;
      dragRef.current = {
        active: true,
        startX: clientX,
        startY: clientY,
        originX: v.panX,
        originY: v.panY,
        moved: false,
      };
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
        const v = viewRef.current;
        const mid = midOf(e.touches);
        pinchRef.current = {
          active: true,
          startDist: distOf(e.touches),
          startZoom: v.zoom,
          startPanX: v.panX,
          startPanY: v.panY,
          midX: mid.x,
          midY: mid.y,
        };
        dragRef.current.active = false;
      } else if (e.touches.length === 1) {
        const t = e.touches[0];
        beginDrag(t.clientX, t.clientY);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        /* 捏合：阻止浏览器整页缩放 */
        e.preventDefault();
        const p = pinchRef.current;

        /* 自愈：有些浏览器在第二根手指按下时只发 touchmove，
           此时手势还没初始化 —— 就地补一次初始化再继续。 */
        if (!p.active) {
          const v0 = viewRef.current;
          const mid0 = midOf(e.touches);
          pinchRef.current = {
            active: true,
            startDist: distOf(e.touches),
            startZoom: v0.zoom,
            startPanX: v0.panX,
            startPanY: v0.panY,
            midX: mid0.x,
            midY: mid0.y,
          };
          dragRef.current.active = false;
          return;
        }

        const dist = distOf(e.touches);
        if (p.startDist <= 0) return;

        const v = viewRef.current;
        const next = Math.max(
          ZOOM_MIN,
          Math.min(ZOOM_MAX, p.startZoom * (dist / p.startDist)),
        );

        /* 以两指中点为锚点缩放：中点下的图形保持不动 */
        const mid = midOf(e.touches);
        const anchor = toSvgPoint(mid.x, mid.y);
        const ratio = next / p.startZoom;
        const curCx = W / 2 + p.startPanX;
        const curCy = H / 2 + p.startPanY;

        if (anchor) {
          v.panX = anchor.x - (anchor.x - curCx) * ratio - W / 2;
          v.panY = anchor.y - (anchor.y - curCy) * ratio - H / 2;
        } else {
          v.panX = p.startPanX;
          v.panY = p.startPanY;
        }

        v.zoom = next;
        const c = clampPan(v.panX, v.panY, next);
        v.panX = c.x;
        v.panY = c.y;
        applyView();
      } else if (e.touches.length === 1 && dragRef.current.active) {
        dragBy(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchRef.current.active = false;
        /* 一指抬起后另一指还在 → 重新以单指起点计算拖动基准 */
        if (e.touches.length === 1) {
          const t = e.touches[0];
          beginDrag(t.clientX, t.clientY);
        }
      }
    };

    svg.addEventListener("touchstart", onTouchStart, { passive: false });
    svg.addEventListener("touchmove", onTouchMove, { passive: false });
    svg.addEventListener("touchend", onTouchEnd);
    svg.addEventListener("touchcancel", onTouchEnd);

    return () => {
      svg.removeEventListener("touchstart", onTouchStart);
      svg.removeEventListener("touchmove", onTouchMove);
      svg.removeEventListener("touchend", onTouchEnd);
      svg.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [touch, panZoom, toSvgPoint, clampPan, applyView]);

  /** 双击放大 / 再双击还原 */
  const onDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      if (!panZoom) return;
      e.preventDefault();
      const v = viewRef.current;
      if (v.zoom > ZOOM_MIN + 0.01) {
        resetView();
        return;
      }
      const pt = toSvgPoint(e.clientX, e.clientY);
      if (pt) zoomAt(2, pt.x, pt.y);
    },
    [panZoom, toSvgPoint, zoomAt, resetView],
  );

  /** 键盘：+ / - 缩放，方向键平移，0 复位 */
  useEffect(() => {
    if (!panZoom) return;
    const el = ref.current?.parentElement;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      const v = viewRef.current;
      const nudge = (nx: number, ny: number) => {
        const c = clampPan(nx, ny, v.zoom);
        v.panX = c.x;
        v.panY = c.y;
        applyView();
      };
      if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomAt(1.3); }
      else if (e.key === "-" || e.key === "_") { e.preventDefault(); zoomAt(1 / 1.3); }
      else if (e.key === "0") { e.preventDefault(); resetView(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); nudge(v.panX - 60, v.panY); }
      else if (e.key === "ArrowRight") { e.preventDefault(); nudge(v.panX + 60, v.panY); }
      else if (e.key === "ArrowUp") { e.preventDefault(); nudge(v.panX, v.panY - 60); }
      else if (e.key === "ArrowDown") { e.preventDefault(); nudge(v.panX, v.panY + 60); }
    };
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
  }, [panZoom, zoomAt, clampPan, resetView, applyView]);

  const p = useMemo(() => {
    const pk = pickupId ? getLocation(pickupId) : undefined;
    const dl = deliveryId ? getLocation(deliveryId) : undefined;
    return {
      pickup: pk ? projectFor(campus, pk.lon, pk.lat, W, H) : null,
      delivery: dl ? projectFor(campus, dl.lon, dl.lat, W, H) : null,
    };
  }, [pickupId, deliveryId, campus]);

  const backendVersion = useBackendData();
  const zoneCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const task of campusTasks) {
      if (task.status !== "COMPLETED") counts[task.zone] = (counts[task.zone] || 0) + 1;
    }
    return counts;
  }, [backendVersion, campusTasks]);

  const routePath = useMemo(() => {
    if (!p.pickup || !p.delivery) return null;
    const mx = (p.pickup.x + p.delivery.x) / 2;
    const my = (p.pickup.y + p.delivery.y) / 2;
    const dx = p.delivery.x - p.pickup.x;
    const dy = p.delivery.y - p.pickup.y;
    const len = Math.hypot(dx, dy) || 1;
    const off = Math.min(110, len * 0.2);
    const cx = mx - (dy / len) * off;
    const cy = my + (dx / len) * off;
    return `M ${p.pickup.x.toFixed(1)} ${p.pickup.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${p.delivery.x.toFixed(1)} ${p.delivery.y.toFixed(1)}`;
  }, [p]);

  const gatePts = useMemo(
    () =>
      (campus === "zhongguancun" ? GATE_IDS : []).map((id) => {
        const l = getLocation(id)!;
        const q = projectFor(campus, l.lon, l.lat, W, H);
        return { id, name: l.name.replace("中国人民大学", ""), x: q.x, y: q.y };
      }),
    [campus],
  );

  const labelSize = compact ? 8.5 : 10.5;

  return (
    <div className={`relative h-full w-full overflow-hidden ${className}`}>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        className={`absolute inset-0 h-full w-full ${panZoom ? "cursor-grab active:cursor-grabbing" : ""}`}
        style={{
          opacity: inView ? 1 : 0,
          transition: "opacity 900ms var(--ease-paper)",
          /* 触屏：不让浏览器把地图上的手势当成页面滚动 */
          touchAction: touch ? "none" : undefined,
        }}
        role="img"
        aria-label={`${CAMPUS_INFO[campus].label}地图`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
        onDoubleClick={onDoubleClick}
      >
        <defs>
          <pattern id="cgrid" width="25" height="25" patternUnits="userSpaceOnUse">
            <path d="M25 0 L0 0 0 25" fill="none" stroke="rgba(32,44,42,0.06)" strokeWidth="0.6" />
          </pattern>
          <radialGradient id="vignette" cx="50%" cy="45%" r="72%">
            <stop offset="55%" stopColor="rgba(240,238,230,0)" />
            <stop offset="100%" stopColor="rgba(32,44,42,0.13)" />
          </radialGradient>
        </defs>

        {/* 背景铺满整块画布（含 meet 留边区），网格按 userSpaceOnUse 连续延伸 */}
        <rect x={-W} y={-H} width={W * 3} height={H * 3} fill="var(--color-paper)" />
        <rect x={-W} y={-H} width={W * 3} height={H * 3} fill="url(#cgrid)" />

        {/* 片区底色晕染 —— 六个片区各有一层主色，营造区域基调 */}
        <g>
          {geo.zones.map((z, i) => {
            const zc = zoneColor(z.key);
            const dim = highlightZone && highlightZone !== z.key ? 0.45 : 1;
            return (
              <g key={z.key} opacity={dim}>
                <motion.circle
                  cx={z.x}
                  cy={z.y}
                  r={z.r}
                  fill={zc.wash}
                  stroke={zc.edge}
                  strokeWidth="0.9"
                  strokeDasharray="3 5"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={inView ? { opacity: 1, scale: 1 } : {}}
                  transition={{ duration: 0.9, delay: 0.05 + i * 0.05, ease: [0.22, 1, 0.36, 1] }}
                  style={{ transformOrigin: `${z.x}px ${z.y}px` }}
                />
                <motion.circle
                  cx={z.x}
                  cy={z.y}
                  r={z.r * 0.62}
                  fill={zc.wash}
                  initial={{ opacity: 0 }}
                  animate={inView ? { opacity: 0.85 } : {}}
                  transition={{ duration: 0.9, delay: 0.12 + i * 0.05 }}
                />
              </g>
            );
          })}
        </g>

        <g>
          {geo.water.map((w, i) => (
            <motion.path
              key={i}
              d={w.d}
              fill={WATER_FILL}
              stroke={WATER_STROKE}
              strokeWidth="0.8"
              initial={{ opacity: 0 }}
              animate={inView ? { opacity: 1 } : {}}
              transition={{ duration: 0.6, delay: 0.12 }}
            />
          ))}
        </g>

        <g>
          {geo.green.map((g, i) => {
            const pitch = g.k === "pitch";
            return (
              <motion.path
                key={i}
                d={g.d}
                fill={pitch ? PITCH_FILL : GREEN_FILL}
                stroke={pitch ? PITCH_STROKE : GREEN_STROKE}
                strokeWidth="0.7"
                initial={{ opacity: 0 }}
                animate={inView ? { opacity: 1 } : {}}
                transition={{ duration: 0.6, delay: 0.15 + (i % 12) * 0.03 }}
              />
            );
          })}
        </g>

        <g>
          {geo.roads.map((r, i) => (
            <motion.path
              key={i}
              d={r.d}
              fill="none"
              stroke="rgba(32,44,42,0.24)"
              strokeWidth={r.w}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={inView ? { pathLength: 1 } : {}}
              transition={{ duration: 1.6, delay: 0.1 + (i % 16) * 0.05, ease: [0.22, 1, 0.36, 1] }}
            />
          ))}
        </g>

        {/* 建筑：按 OSM 功能分类着色（教学/宿舍/商业/餐饮/体育/医疗…） */}
        <g>
          {geo.buildings.map((b, i) => {
            const bc = buildingColor(b.cat);
            return (
              <motion.path
                key={i}
                d={b.d}
                fill={bc.fill}
                stroke={bc.stroke}
                strokeWidth="0.85"
                strokeLinejoin="round"
                initial={{ opacity: 0 }}
                animate={inView ? { opacity: 1 } : {}}
                transition={{ duration: 0.5, delay: 0.25 + (i % 18) * 0.025 }}
              />
            );
          })}
        </g>

        {/* 建筑名注记 */}
        {
          <g>
            {geo.labels.map((l, i) => (
              <motion.text
                key={i}
                x={l.x}
                y={l.y}
                textAnchor="middle"
                fontSize={labelSize}
                fill={buildingColor(l.cat).text}
                fontFamily="var(--font-sans)"
                fontWeight="500"
                stroke="var(--color-paper)"
                strokeWidth="1.6"
                paintOrder="stroke"
                strokeLinejoin="round"
                initial={{ opacity: 0 }}
                animate={inView ? { opacity: 1 } : {}}
                transition={{ duration: 0.5, delay: 0.5 + (i % 12) * 0.04 }}
              >
                {l.name}
              </motion.text>
            ))}
          </g>
        }

        <g>
          {gatePts.map((g) => (
            <g key={g.id}>
              <circle cx={g.x} cy={g.y} r="4.5" fill="var(--color-ink)" />
              <circle cx={g.x} cy={g.y} r="1.7" fill="var(--color-paper)" />
              <text
                x={g.x + 8} y={g.y + 3}
                fontSize={labelSize}
                fill="var(--color-ink)"
                fontFamily="var(--font-sans)"
                fontWeight="600"
              >
                {g.name}
              </text>
            </g>
          ))}
        </g>

        {/* 经纬度注记 */}
        <g opacity="0.5">
          <text x="12" y="22" fontSize="11" fill="rgba(32,44,42,0.6)" fontFamily="var(--font-mono)">
            {CAMPUS_BOUNDS_BY_KEY[campus].minLon.toFixed(4)}°E — {CAMPUS_BOUNDS_BY_KEY[campus].maxLon.toFixed(4)}°E
          </text>
          <text x="12" y="37" fontSize="11" fill="rgba(32,44,42,0.6)" fontFamily="var(--font-mono)">
            {CAMPUS_BOUNDS_BY_KEY[campus].minLat.toFixed(4)}°N — {CAMPUS_BOUNDS_BY_KEY[campus].maxLat.toFixed(4)}°N
          </text>
        </g>

        {showRoute && routePath && (
          <>
            <path d={routePath} fill="none" stroke="rgba(200,111,88,0.2)" strokeWidth="8" strokeLinecap="round" />
            <path
              d={routePath}
              fill="none"
              stroke="var(--color-brick)"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeDasharray="7 9"
              className="dash-flow"
            />
            <motion.g
              initial={{ offsetDistance: "0%" }}
              animate={inView ? { offsetDistance: "100%" } : {}}
              transition={{ duration: 4.4, repeat: Infinity, ease: "linear" }}
              style={{ offsetPath: `path("${routePath}")` }}
            >
              <circle r="6.5" fill="var(--color-brick)" opacity="0.95" />
              <circle r="6.5" fill="none" stroke="var(--color-paper)" strokeWidth="1.5" />
              <path d="M -2.6 -1.8 L 2.6 -1.8 L 2.6 2.6 L -2.6 2.6 Z" fill="var(--color-paper)" opacity="0.92" />
            </motion.g>
          </>
        )}

        {p.pickup && (
          <g>
            <circle cx={p.pickup.x} cy={p.pickup.y} r="15" fill="var(--color-brick)" opacity="0.16" className="pulse-ring" />
            <circle cx={p.pickup.x} cy={p.pickup.y} r="7" fill="var(--color-brick)" stroke="var(--color-paper)" strokeWidth="2.2" />
            <text x={p.pickup.x} y={p.pickup.y - 15} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--color-brick)" fontFamily="var(--font-sans)">
              取
            </text>
          </g>
        )}

        {p.delivery && (
          <g>
            <circle cx={p.delivery.x} cy={p.delivery.y} r="12" fill="var(--color-forest)" opacity="0.16" className="pulse-ring" />
            <rect
              x={p.delivery.x - 6} y={p.delivery.y - 6} width="12" height="12"
              fill="var(--color-forest)" stroke="var(--color-paper)" strokeWidth="2"
            />
            <text x={p.delivery.x} y={p.delivery.y - 14} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--color-forest)" fontFamily="var(--font-sans)">
              送
            </text>
          </g>
        )}

        {showBubbles &&
          campusZones.map((z: Zone, i) => {
            const pos = projectFor(campus, z.lon, z.lat, W, H);
            const count = zoneCounts[z.key] || 0;
            const r = count > 0 ? 12 + Math.min(count, 6) * 2.4 : 9;
            const isActive = activeZone === z.key || highlightZone === z.key;
            const isDim = highlightZone != null && highlightZone !== z.key;
            const zc = zoneColor(z.key);
            return (
              <motion.g
                key={z.key}
                data-bubble="1"
                initial={{ opacity: 0, scale: 0.3 }}
                animate={inView ? { opacity: 1, scale: 1 } : {}}
                transition={{ duration: 0.5, delay: 0.55 + i * 0.055, type: "spring", stiffness: 260, damping: 16 }}
                style={{
                  transformOrigin: `${pos.x}px ${pos.y}px`,
                  cursor: interactive ? "pointer" : "default",
                  opacity: isDim ? 0.35 : 1,
                  transition: "opacity 0.4s ease",
                }}
                onClick={() => {
                  if (!interactive) return;
                  setActiveZone(isActive ? null : z.key);
                  onBubbleClick?.(z.key);
                }}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
              >
                {count > 0 && (
                  <circle cx={pos.x} cy={pos.y} r={r + 6} fill={zc.dot} opacity="0.14" />
                )}
                <circle
                  cx={pos.x} cy={pos.y} r={r}
                  fill={count > 0 ? zc.dot : "rgba(32,44,42,0.3)"}
                  stroke="var(--color-paper)"
                  strokeWidth="2.4"
                />
                <circle
                  cx={pos.x} cy={pos.y} r={r - 4}
                  fill="none"
                  stroke="rgba(240,238,230,0.55)"
                  strokeWidth="0.8"
                />
                <text
                  x={pos.x} y={pos.y + (count > 0 ? 4.2 : 3.2)}
                  textAnchor="middle"
                  fontSize={count > 0 ? 12.5 : 8.5}
                  fontWeight="700"
                  fill="var(--color-paper)"
                  fontFamily="var(--font-mono)"
                >
                  {count > 0 ? count : "·"}
                </text>
                {(hovered === i || isActive) && (
                  <g>
                    <rect x={pos.x - 56} y={pos.y - r - 33} width="112" height="21" rx="2" fill="var(--color-ink)" opacity="0.95" />
                    <text
                      x={pos.x} y={pos.y - r - 19}
                      textAnchor="middle" fontSize="9.5" fill="var(--color-paper)"
                      fontFamily="var(--font-sans)" fontWeight="500"
                    >
                      {z.name}
                    </text>
                  </g>
                )}
              </motion.g>
            );
          })}

        <rect x={-W} y={-H} width={W * 3} height={H * 3} fill="url(#vignette)" pointerEvents="none" />
      </svg>

      {/* 缩放 / 平移控件 */}
      {panZoom && (
        <>
          <div className="absolute bottom-3 right-3 z-10 flex flex-col items-end gap-1.5">
            {/* 小程序配色：红白，和手机端界面统一 */}
            <div
              className={`flex flex-col overflow-hidden backdrop-blur-sm ${
                mini
                  ? "border border-[#e8e8e8] bg-white/95"
                  : "border border-ink/25 bg-paper/92"
              }`}
            >
              <button
                type="button"
                aria-label="放大"
                onClick={() => zoomAt(1.4)}
                className={`flex items-center justify-center leading-none transition-colors ${
                  mini
                    ? "h-11 w-11 text-[19px] text-[#242424] active:bg-[#f9eaed] active:text-[#ae112a]"
                    : "h-10 w-10 font-mono-ui text-[16px] text-ink hover:bg-ink hover:text-paper"
                }`}
              >
                +
              </button>
              <div className={`h-px w-full ${mini ? "bg-[#eee]" : "bg-line"}`} />
              <button
                type="button"
                aria-label="缩小"
                onClick={() => zoomAt(1 / 1.4)}
                className={`flex items-center justify-center leading-none transition-colors ${
                  mini
                    ? "h-11 w-11 text-[19px] text-[#242424] active:bg-[#f9eaed] active:text-[#ae112a]"
                    : "h-10 w-10 font-mono-ui text-[16px] text-ink hover:bg-ink hover:text-paper"
                }`}
              >
                −
              </button>
            </div>
            <button
              ref={resetBtnRef}
              type="button"
              aria-label="复位"
              hidden
              onClick={resetView}
              className={
                mini
                  ? "border border-[#e8e8e8] bg-white/95 px-2 py-1.5 text-[11px] text-[#666] backdrop-blur-sm"
                  : "border border-ink/25 bg-paper/92 px-2 py-1.5 font-mono-ui text-[9.5px] uppercase tracking-[0.12em] text-ink-2 backdrop-blur-sm transition-colors hover:bg-ink hover:text-paper"
              }
            >
              复位
            </button>
            <span
              ref={zoomLabelRef}
              className={
                mini
                  ? "text-[10px] text-[#999]"
                  : "font-mono-ui text-[9.5px] tracking-[0.12em] text-ink-3"
              }
            >
              100%
            </span>
          </div>

          {/* 操作提示 —— 触屏用捏合说明，桌面用滚轮说明 */}
          {!compact && (
            <div
              className={`pointer-events-none absolute bottom-3 left-3 z-10 hidden backdrop-blur-sm sm:block ${
                mini
                  ? "border border-[#e8e8e8] bg-white/90 px-2.5 py-1 text-[8.5px] text-[#999]"
                  : "border border-line bg-paper/88 px-2.5 py-1 font-mono-ui text-[8.5px] tracking-[0.1em] text-ink-3"
              }`}
            >
              {touch ? "双指捏合缩放 · 单指拖动平移" : "滚轮缩放 · 拖动平移 · 双击放大"}
            </div>
          )}
        </>
      )}

      {/* 图例：说明建筑按功能着色 —— 放在右上角；小程序模式下不显示 */}
      {!compact && !plain && (
        <div className="pointer-events-none absolute right-3 top-3 z-10 flex max-w-[62%] flex-wrap items-center justify-end gap-x-3 gap-y-1 border border-line bg-paper/88 px-3 py-2 backdrop-blur-sm">
          <span className="font-mono-ui text-[8.5px] uppercase tracking-[0.18em] text-ink-3">
            Legend
          </span>
          {LEGEND.map((it) => (
            <span key={it.label} className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[1px] border"
                style={{ background: it.fill, borderColor: it.stroke }}
              />
              <span className="font-sans text-[10px] text-ink-2">{it.label}</span>
            </span>
          ))}
        </div>
      )}

    </div>
  );
}

export function MiniMap({
  pickupId, deliveryId, campus = "zhongguancun", className = "",
}: {
  pickupId?: number;
  deliveryId?: number;
  campus?: CampusKey;
  className?: string;
}) {
  const geo = campus === "tongzhou" ? GEO_TONGZHOU : GEO;
  const pickup = pickupId ? getLocation(pickupId) : undefined;
  const delivery = deliveryId ? getLocation(deliveryId) : undefined;
  const pp = pickup ? projectFor(campus, pickup.lon, pickup.lat, 100, 70, 0.16) : null;
  const dp = delivery ? projectFor(campus, delivery.lon, delivery.lat, 100, 70, 0.16) : null;

  return (
    <svg viewBox="0 0 100 70" className={className} aria-hidden>
      <rect width="100" height="70" fill="rgba(32,44,42,0.05)" />
      {geo.zones.map((z, i) => (
        <circle key={i} cx={z.x / 10} cy={z.y / 10} r={z.r / 10} fill={zoneColor(z.key).wash} />
      ))}
      {geo.water.map((w, i) => (
        <path key={i} d={w.d} fill={WATER_FILL} />
      ))}
      {geo.green.map((g, i) => (
        <path key={i} d={g.d} fill={g.k === "pitch" ? PITCH_FILL : GREEN_FILL} />
      ))}
      {geo.roads.map((r, i) => (
        <path key={i} d={r.d} fill="none" stroke="rgba(32,44,42,0.15)" strokeWidth="0.8" />
      ))}
      {geo.buildings.map((b, i) => (
        <path
          key={i}
          d={b.d}
          fill={buildingColor(b.cat).fill}
          stroke={buildingColor(b.cat).stroke}
          strokeWidth="0.25"
        />
      ))}
      {pp && dp && (
        <path
          d={`M ${pp.x} ${pp.y} Q ${(pp.x + dp.x) / 2} ${Math.min(pp.y, dp.y) - 10} ${dp.x} ${dp.y}`}
          fill="none" stroke="var(--color-brick)" strokeWidth="0.9" strokeDasharray="2 2"
        />
      )}
      {pp && <circle cx={pp.x} cy={pp.y} r="2.4" fill="var(--color-brick)" />}
      {dp && <rect x={dp.x - 2} y={dp.y - 2} width="4" height="4" fill="var(--color-forest)" />}
    </svg>
  );
}
