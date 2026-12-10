/**
 * 把 Web 端的 campus-geo.json 转换为小程序用的紧凑模块。
 * 只做格式转换，不改动任何几何数据。
 *
 * 用法：node scripts/build-mp-geo.js
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, "src/lib/campus-geo.json"), "utf8"));
const locationsRaw = JSON.parse(fs.readFileSync(path.join(ROOT, "src/lib/data/locations.json"), "utf8"));
const zonesRaw = JSON.parse(fs.readFileSync(path.join(ROOT, "src/lib/data/zones.json"), "utf8"));
const tzLocationsRaw = JSON.parse(fs.readFileSync(path.join(ROOT, "src/lib/data/locations-tongzhou.json"), "utf8"));
const tzZonesRaw = JSON.parse(fs.readFileSync(path.join(ROOT, "src/lib/data/zones-tongzhou.json"), "utf8"));
const locations = [
  ...locationsRaw.map((l) => ({ ...l, campus: "zhongguancun" })),
  ...tzLocationsRaw.map((l) => ({ ...l, campus: "tongzhou" })),
];
const zones = [
  ...zonesRaw.map((z) => ({ ...z, campus: "zhongguancun" })),
  ...tzZonesRaw.map((z) => ({ ...z, campus: "tongzhou" })),
];

/**
 * 解析 SVG path 为坐标数组。
 * 支持 M / L / Z 以及它们的相对形式 m / l / z（本项目数据中只用到 M/L/Z）。
 */
function parsePath(d) {
  const tokens = String(d).match(/[MLZmlz]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
  const pts = [];
  let i = 0;
  let cmd = "";
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;

  const num = () => parseFloat(tokens[i++]);

  while (i < tokens.length) {
    const t = tokens[i];
    if (/[MLZmlz]/.test(t)) {
      cmd = t;
      i++;
      if (cmd === "Z" || cmd === "z") {
        cx = startX;
        cy = startY;
        continue;
      }
    }
    if (cmd === "M" || cmd === "m") {
      const x = num();
      const y = num();
      if (cmd === "m") {
        cx += x;
        cy += y;
      } else {
        cx = x;
        cy = y;
      }
      startX = cx;
      startY = cy;
      pts.push([round(cx), round(cy)]);
      cmd = cmd === "m" ? "l" : "L";
    } else if (cmd === "L" || cmd === "l") {
      const x = num();
      const y = num();
      if (cmd === "l") {
        cx += x;
        cy += y;
      } else {
        cx = x;
        cy = y;
      }
      pts.push([round(cx), round(cy)]);
    } else {
      /* 不支持的命令，跳过其参数 */
      i++;
    }
  }
  return pts;
}

function round(n) {
  return Math.round(n * 100) / 100;
}

const buildings = geo.buildings.map((b) => ({
  d: parsePath(b.d),
  c: b.cat || "other",
}));

const roads = geo.roads.map((r) => ({
  d: parsePath(r.d),
  w: r.w || 1,
}));

const green = geo.green.map((g) => ({
  d: parsePath(g.d),
  k: g.k === "pitch" ? 1 : 0,
}));

const water = geo.water.map((w) => ({ d: parsePath(w.d) }));

/* 片区晕染圆 */
const zoneCircles = geo.zones.map((z) => ({ x: z.x, y: z.y, r: z.r, k: z.key }));

/* 建筑名注记 */
const labels = geo.labels.map((l) => ({
  x: l.x,
  y: l.y,
  n: l.name,
  c: l.cat || "other",
}));

const out = `/**
 * 校园地图几何数据 —— 由 scripts/build-mp-geo.js 从 src/lib/campus-geo.json 生成
 * ------------------------------------------------------------
 * 请勿手工编辑；改动源文件后重新运行该脚本。
 * 数据版权：OpenStreetMap 贡献者（ODbL）
 *
 * 坐标为 SVG 逻辑坐标系（1000 × 700）。
 * 模块格式：CommonJS（微信小程序规范）
 */

/* 片区晕染圆 */
const ZONE_CIRCLES = ${JSON.stringify(zoneCircles)};

/* 建筑轮廓（按功能分类着色） */
const BUILDINGS = ${JSON.stringify(buildings)};

/* 道路 */
const ROADS = ${JSON.stringify(roads)};

/* 绿地与操场 */
const GREEN = ${JSON.stringify(green)};

/* 水域 */
const WATER = ${JSON.stringify(water)};

/* 建筑名注记 */
const LABELS = ${JSON.stringify(labels)};

module.exports = {
  ZONE_CIRCLES: ZONE_CIRCLES,
  BUILDINGS: BUILDINGS,
  ROADS: ROADS,
  GREEN: GREEN,
  WATER: WATER,
  LABELS: LABELS,
};
`;

const dest = path.join(ROOT, "miniprogram/utils/map-geo.js");
fs.writeFileSync(dest, out, "utf8");
console.log("生成:", dest, (out.length / 1024).toFixed(1) + "KB");
console.log(
  "  建筑",
  buildings.length,
  "道路",
  roads.length,
  "绿地",
  green.length,
  "水域",
  water.length,
  "注记",
  labels.length,
);

/* ---------- 通州校区地图几何 ---------- */
const tzGeo = JSON.parse(fs.readFileSync(path.join(ROOT, "src/lib/campus-geo-tongzhou.json"), "utf8"));
const tzBuildings = tzGeo.buildings.map((b) => ({ d: parsePath(b.d), c: b.cat || "other" }));
const tzRoads = tzGeo.roads.map((r) => ({ d: parsePath(r.d), w: r.w || 1 }));
const tzGreen = tzGeo.green.map((g) => ({ d: parsePath(g.d), k: g.k === "pitch" ? 1 : 0 }));
const tzWater = tzGeo.water.map((w) => ({ d: parsePath(w.d) }));
const tzZoneCircles = tzGeo.zones.map((z) => ({ x: z.x, y: z.y, r: z.r, k: z.key }));
const tzLabels = tzGeo.labels.map((l) => ({ x: l.x, y: l.y, n: l.name, c: l.cat || "other" }));
const tzOut = `/**
 * 通州校区地图几何数据 —— 由 scripts/build-mp-geo.js 生成
 * 数据版权：OpenStreetMap 贡献者（ODbL）
 * 坐标为 SVG 逻辑坐标系（1000 × 700）。
 */
const ZONE_CIRCLES = ${JSON.stringify(tzZoneCircles)};
const BUILDINGS = ${JSON.stringify(tzBuildings)};
const ROADS = ${JSON.stringify(tzRoads)};
const GREEN = ${JSON.stringify(tzGreen)};
const WATER = ${JSON.stringify(tzWater)};
const LABELS = ${JSON.stringify(tzLabels)};
module.exports = {
  ZONE_CIRCLES: ZONE_CIRCLES,
  BUILDINGS: BUILDINGS,
  ROADS: ROADS,
  GREEN: GREEN,
  WATER: WATER,
  LABELS: LABELS,
};
`;
fs.writeFileSync(path.join(ROOT, "miniprogram/utils/map-geo-tongzhou.js"), tzOut, "utf8");
console.log("生成: miniprogram/utils/map-geo-tongzhou.js", (tzOut.length / 1024).toFixed(1) + "KB", "建筑", tzBuildings.length, "道路", tzRoads.length, "注记", tzLabels.length);

/* 地点表 */
const locOut = `/**
 * 校内地点表 —— 由 scripts/build-mp-geo.js 从 src/lib/data/locations.json 生成
 * ------------------------------------------------------------
 * id / name / lon / lat / type / aliases
 * 与数据库 ruc_campus.Location 表（含 LocationAlias）一致。
 * 模块格式：CommonJS（微信小程序规范）
 */
const LOCATIONS = ${JSON.stringify(locations)};

/**
 * 地点搜索（名称 + 别名 + 类型 + 描述）
 * ------------------------------------------------------------
 * 与 Web 端 src/lib/campus.ts 的 searchLocations 完全一致：
 *   · 大小写不敏感（早期版本用的是区分大小写的 indexOf，
 *     导致 "7-eleven"、"KFC" 这类英文关键词搜不出结果）
 *   · 加权打分：名称命中权重最高，别名次之，类型与描述最低
 *   · 命中位置越靠前，得分越高
 */
function normalizeSearch(value) {
    return String(value == null ? "" : value)
        .toLowerCase()
        .replace(/[\\s·\\-_/]/g, "")
        .replace(/[（）()]/g, "");
}
function searchLocations(q, campus) {
    var s = normalizeSearch(q);
    if (!s)
        return [];
    var scored = [];
    for (var i = 0; i < LOCATIONS.length; i++) {
        var l = LOCATIONS[i];
        if (campus && (l.campus || "zhongguancun") !== campus)
            continue;
        var score = 0;
        var name = normalizeSearch(l.name);
        if (name.indexOf(s) >= 0)
            score += 100 - name.indexOf(s);
        var aliases = l.aliases || [];
        for (var j = 0; j < aliases.length; j++) {
            var al = normalizeSearch(aliases[j]);
            if (al.indexOf(s) >= 0)
                score += 60 - al.indexOf(s);
        }
        if (normalizeSearch(l.type).indexOf(s) >= 0)
            score += 25;
        if (l.desc && normalizeSearch(l.desc).indexOf(s) >= 0)
            score += 10;
        if (score > 0)
            scored.push({ loc: l, score: score });
    }
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.map(function (x) { return x.loc; });
}

/** 按 id 取地点 */
function locationById(id) {
    for (var i = 0; i < LOCATIONS.length; i++) {
        if (LOCATIONS[i].id === Number(id))
            return LOCATIONS[i];
    }
    return null;
}

module.exports = { LOCATIONS: LOCATIONS, searchLocations: searchLocations, locationById: locationById };
`;

const locDest = path.join(ROOT, "miniprogram/utils/map-locations.js");
fs.writeFileSync(locDest, locOut, "utf8");
console.log("生成:", locDest, (locOut.length / 1024).toFixed(1) + "KB", "地点", locations.length);

/* 片区表 */
const zoneOut = `/**
 * 校内片区表 —— 由 scripts/build-mp-geo.js 从 src/lib/data/zones.json 生成
 * 模块格式：CommonJS（微信小程序规范）
 */
const ZONE_DATA = ${JSON.stringify(zones)};

module.exports = { ZONE_DATA: ZONE_DATA };
`;
const zoneDest = path.join(ROOT, "miniprogram/utils/map-zones.js");
fs.writeFileSync(zoneDest, zoneOut, "utf8");
console.log("生成:", zoneDest, "片区", zones.length);
