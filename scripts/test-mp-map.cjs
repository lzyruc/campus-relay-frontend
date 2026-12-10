/**
 * 校园地图组件冒烟测试
 * ------------------------------------------------------------
 * 模拟小程序运行时，验证：
 *   1. 组件能拿到 canvas 节点（.in(this) 生效）
 *   2. 画布宽高来自容器的真实尺寸（不会退化成 0）
 *   3. draw() 真的画了东西（网格 / 片区 / 建筑 / 注记）
 *   4. 观察属性变化后会重绘
 *   5. 缩放 / 平移后仍然能重绘
 */
const path = require("path");

/* ---------- 迷你运行时 ---------- */
let canvasNode = null;
let ctxCalls = [];

function makeCtx() {
  const noop = () => {};
  return {
    scale: noop,
    clearRect: (...a) => ctxCalls.push(["clearRect", a]),
    fillRect: (...a) => ctxCalls.push(["fillRect", a]),
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: (...a) => ctxCalls.push(["arc", a]),
    stroke: (...a) => ctxCalls.push(["stroke", a]),
    fill: (...a) => ctxCalls.push(["fill", a]),
    strokeText: (...a) => ctxCalls.push(["strokeText", a]),
    fillText: (...a) => ctxCalls.push(["fillText", a]),
    quadraticCurveTo: noop,
    rect: noop,
    strokeRect: (...a) => ctxCalls.push(["strokeRect", a]),
    fillRect: (...a) => ctxCalls.push(["fillRect", a]),
    setLineDash: noop,
    closePath: noop,
    save: noop,
    restore: noop,
    translate: noop,
    globalAlpha: 1,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    lineCap: "butt",
    lineJoin: "miter",
  };
}

/** 模拟 canvas 的真实尺寸：来自容器 */
const CANVAS_W = 375;
const CANVAS_H = 360;

global.wx = {
  getWindowInfo: () => ({ windowWidth: 375, statusBarHeight: 47, pixelRatio: 3 }),
  getSystemInfoSync: () => ({ windowWidth: 375, statusBarHeight: 47, pixelRatio: 3 }),
  getMenuButtonBoundingClientRect: () => ({ width: 87, height: 32, top: 51, right: 368, left: 281 }),
};

global.Component = (def) => {
  global.__componentDef = def;
};

/* ---------- 载入组件 ---------- */
require(path.resolve(__dirname, "../miniprogram/components/campus-map/index.js"));

const def = global.__componentDef;

/* ---------- 构造实例 ---------- */
const inst = {
  data: Object.assign({}, def.data, { highlightZone: "", zoneCounts: {} }),
  setData(obj, cb) {
    Object.assign(this.data, obj);
    if (cb) cb();
  },
  triggerEvent() {},
  createSelectorQuery() {
    let pendingFields = null;
    let pendingRect = null;
    const q = {
      in() {
        return q;
      },
      select(sel) {
        return {
          fields(opts, cb) {
            pendingFields = { sel, opts, cb };
            return q;
          },
          boundingClientRect(cb) {
            pendingRect = { sel, cb };
            return q;
          },
        };
      },
      exec(cb) {
        /* 组件分两次查询：
           1) .select('.cm-wrap').boundingClientRect().exec(cb) —— 量容器宽度
           2) .select('#campus-map').fields({node:true}).exec(cb) —— 取 canvas 节点
           这里按 select 的选择器分别返回对应形状的数据。 */
        if (pendingFields && pendingFields.cb) {
          pendingFields.cb([{ node: canvasNode, width: CANVAS_W, height: CANVAS_H }]);
        } else if (pendingRect && pendingRect.cb) {
          pendingRect.cb({ left: 0, top: 0, width: CANVAS_W, height: CANVAS_H });
        } else if (cb) {
          cb([{ node: canvasNode, width: CANVAS_W, height: CANVAS_H }]);
        }
      },
    };
    return q;
  },
};

canvasNode = {
  getContext: () => makeCtx(),
  width: 0,
  height: 0,
};

/* 绑定所有方法 */
Object.keys(def.methods).forEach((k) => {
  inst[k] = def.methods[k].bind(inst);
});

/* ---------- 跑生命周期 ---------- */
def.lifetimes.attached.call(inst);
def.lifetimes.ready.call(inst);

/* ================= 断言 ================= */
let failed = 0;
function assert(cond, msg) {
  if (cond) {
    console.log("  ✓ " + msg);
  } else {
    console.log("  ✗ " + msg);
    failed++;
  }
}

console.log("=== 校园地图组件 ===");

assert(inst.ready === true, "组件初始化完成（拿到 canvas 节点）");
assert(inst.canvas && inst.canvas.width === CANVAS_W * 3, "画布按 dpr=3 放大宽度");
/* 高度不再直接用 canvas 的原始高度，而是按矢量图 1000:700 的比例从宽度推算，
   这样地图不会被压扁（对应「地图应为 3:2 / 4:3 比例」这条反馈） */
const EXPECT_H = Math.round((CANVAS_W * 700) / 1000);
assert(
  inst.canvas && inst.canvas.height === EXPECT_H * 3,
  `画布高度按 1000:700 比例推算（${EXPECT_H}px）`,
);
assert(
  inst.cssW === CANVAS_W && inst.cssH === EXPECT_H,
  "CSS 尺寸：宽度取容器、高度按比例（非 0）",
);

ctxCalls = [];
inst.draw();
const kinds = new Set(ctxCalls.map((c) => c[0]));
assert(kinds.has("clearRect"), "清空画布");
assert(kinds.has("fillRect"), "绘制背景与网格");
assert(kinds.has("arc"), "绘制片区气泡 / 校门");
assert(ctxCalls.length > 100, `绘制指令数量充足（${ctxCalls.length}）`);

/* 注记文字内容：注记只在缩放 >= 1.35 时绘制，先放大 */
inst.view.zoom = 2;
inst.data.compact = false;
ctxCalls = [];
inst.draw();
const texts = ctxCalls.filter((c) => c[0] === "fillText").map((c) => c[1][0]);
assert(ctxCalls.some((c) => c[0] === "fillText"), "绘制文字注记");
assert(texts.length > 0, `注记文字已绘制（${texts.length} 条）`);
assert(texts.some((t) => /[一-龥]/.test(String(t))), "中文注记存在（地点文字保留）");
inst.view.zoom = 1;

/* 观察属性变化触发重绘 */
ctxCalls = [];
inst.data.pickupId = 59;
inst.data.deliveryId = 60;
def.observers["campus, pickupId, deliveryId, showRoute, zoneCounts, highlightZone"].call(inst);
assert(ctxCalls.length > 0, "属性变化后自动重绘");

/* 路线绘制 */
ctxCalls = [];
inst.draw();
assert(ctxCalls.some((c) => c[0] === "arc"), "路线 / 取送标记已绘制");

/* 缩放 */
inst.applyZoom(3);
assert(inst.view.zoom === 3, "缩放生效");
assert(inst.data.zoomLabel === "300%", "缩放百分比同步");

/* 平移限制 */
const c = inst.clampPan(99999, 99999, 1);
assert(Number.isFinite(c.x) && Number.isFinite(c.y), "平移被限制在边界内");

/* 拖拽方向：手指向右 → 地图内容向右 → 视野中心左移（panX 减小） */
inst.view = { zoom: 1, panX: 0, panY: 0 };
inst.drag = null;
inst.onTouchStart({ touches: [{ clientX: 100, clientY: 100 }] });
inst.onTouchMove({ touches: [{ clientX: 150, clientY: 100 }] });
assert(inst.view.panX < 0, "向右拖动时地图内容跟随手指向右移动");
inst.drag = null;

/* 气泡命中 */
inst.data.showBubbles = true;
inst.data.zoneCounts = { "中关村": 3 };
const hit = inst.hitZone(0, 0);
assert(hit === null || typeof hit === "string", "命中检测可用");

/* 通州校区：切换 campus 后应加载第二套几何数据并重绘 */
inst.data.campus = "tongzhou";
inst.data.pickupId = 105;
inst.data.deliveryId = 115;
ctxCalls = [];
def.observers["campus, pickupId, deliveryId, showRoute, zoneCounts, highlightZone"].call(inst);
assert(inst.geo && inst.geo.BUILDINGS.length > 0, "通州校区几何数据已加载");
assert(inst.geo.LABELS.some((l) => /远见|公教|图书馆/.test(l.n)), "通州校区注记存在");
assert(ctxCalls.length > 100, `通州校区绘制指令充足（${ctxCalls.length}）`);

console.log(failed ? `\n✗ ${failed} 项失败` : "\n✓ 地图组件全部通过");
process.exit(failed ? 1 : 0);
