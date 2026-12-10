/**
 * 校园地图数据 —— 与 Web 端 campus-geo.json 同源
 * ------------------------------------------------------------
 * 数据版权：OpenStreetMap 贡献者（ODbL）
 *
 * 为适配小程序包体积（主包 ≤2M），这里只保留绘制必需的字段，
 * 且把 buildings / roads / green / water 的 path 精简为
 * 「绝对坐标数组」——小程序 canvas 用 lineTo 绘制更快。
 *
 * 说明：Web 端用 SVG <path> 渲染，小程序无 DOM，改用 canvas 2d 绘制同一批轮廓，
 * 视觉与交互保持一致。
 */
/* 画布逻辑尺寸（与 Web 端 viewBox 一致） */
const MAP_W = 1000;
const MAP_H = 700;
/* ---------- 片区 ---------- */
const ZONES = [
    { key: "z0", name: "西区宿舍片区", en: "Zone 1", side: "西", lon: 116.3023907, lat: 39.9686822 },
    { key: "z1", name: "明德教学片区", en: "Zone 2", side: "中", lon: 116.3038837, lat: 39.9703412 },
    { key: "z2", name: "静园生活片区", en: "Zone 3", side: "北", lon: 116.3060112, lat: 39.9699245 },
    { key: "z3", name: "中北教学片区", en: "Zone 4", side: "中", lon: 116.3099426, lat: 39.9694127 },
    { key: "z4", name: "东区生活片区", en: "Zone 5", side: "东", lon: 116.3120138, lat: 39.9687421 },
    { key: "z5", name: "东门商务片区", en: "Zone 6", side: "东", lon: 116.3127754, lat: 39.9671543 },
    /* 通州校区 */
    { key: "tz0", name: "北部学生社区生活片区", en: "TZ North", side: "北", lon: 116.7370, lat: 39.9078, campus: "tongzhou" },
    { key: "tz1", name: "西部教学与文体片区", en: "TZ West", side: "西", lon: 116.7338, lat: 39.9048, campus: "tongzhou" },
    { key: "tz2", name: "中部公共服务与文化活动片区", en: "TZ Central", side: "中", lon: 116.7402, lat: 39.9068, campus: "tongzhou" },
    { key: "tz3", name: "南部学部教学与餐饮生活片区", en: "TZ South", side: "南", lon: 116.7402, lat: 39.9038, campus: "tongzhou" },
];
/* ---------- 配色（与 Web 端 map-colors.ts 一致） ---------- */
const BUILDING_COLORS = {
    edu: { fill: "rgba(77,110,134,0.20)", stroke: "rgba(77,110,134,0.52)", text: "rgba(45,72,92,0.95)" },
    dorm: { fill: "rgba(201,138,109,0.20)", stroke: "rgba(183,120,90,0.50)", text: "rgba(143,83,55,0.95)" },
    commercial: { fill: "rgba(137,132,164,0.19)", stroke: "rgba(109,105,134,0.48)", text: "rgba(79,74,104,0.95)" },
    food: { fill: "rgba(211,168,95,0.24)", stroke: "rgba(178,139,69,0.55)", text: "rgba(133,98,36,0.95)" },
    sport: { fill: "rgba(126,139,78,0.22)", stroke: "rgba(97,108,58,0.50)", text: "rgba(68,79,36,0.95)" },
    med: { fill: "rgba(200,111,88,0.22)", stroke: "rgba(168,86,63,0.52)", text: "rgba(133,58,36,0.95)" },
    civic: { fill: "rgba(76,127,124,0.20)", stroke: "rgba(53,96,94,0.50)", text: "rgba(30,72,70,0.95)" },
    service: { fill: "rgba(107,122,120,0.14)", stroke: "rgba(107,122,120,0.38)", text: "rgba(66,78,77,0.9)" },
    other: { fill: "rgba(32,44,42,0.075)", stroke: "rgba(32,44,42,0.42)", text: "rgba(32,44,42,0.88)" },
};
const ZONE_COLORS = {
    z0: { wash: "rgba(201,138,109,0.11)", edge: "rgba(183,120,90,0.26)", dot: "#b9785a" },
    z1: { wash: "rgba(77,110,134,0.12)", edge: "rgba(77,110,134,0.28)", dot: "#4d6e86" },
    z2: { wash: "rgba(126,139,78,0.11)", edge: "rgba(97,108,58,0.26)", dot: "#616c3a" },
    z3: { wash: "rgba(76,127,124,0.11)", edge: "rgba(53,96,94,0.26)", dot: "#35605e" },
    z4: { wash: "rgba(155,100,128,0.10)", edge: "rgba(124,74,99,0.25)", dot: "#7c4a63" },
    z5: { wash: "rgba(211,168,95,0.11)", edge: "rgba(178,139,69,0.26)", dot: "#b28b45" },
    tz0: { wash: "rgba(201,138,109,0.11)", edge: "rgba(183,120,90,0.26)", dot: "#b9785a" },
    tz1: { wash: "rgba(77,110,134,0.12)", edge: "rgba(77,110,134,0.28)", dot: "#4d6e86" },
    tz2: { wash: "rgba(126,139,78,0.11)", edge: "rgba(97,108,58,0.26)", dot: "#616c3a" },
    tz3: { wash: "rgba(76,127,124,0.11)", edge: "rgba(53,96,94,0.26)", dot: "#35605e" },
};
const GREEN_FILL = "rgba(126,139,78,0.15)";
const GREEN_STROKE = "rgba(97,108,58,0.34)";
const PITCH_FILL = "rgba(200,111,88,0.16)";
const PITCH_STROKE = "rgba(168,86,63,0.34)";
const WATER_FILL = "rgba(76,127,124,0.24)";
const WATER_STROKE = "rgba(53,96,94,0.42)";
const PAPER = "#f0eee6";
const INK = "#202c2a";
function buildingColor(cat) {
    return BUILDING_COLORS[cat || "other"] || BUILDING_COLORS.other;
}
function zoneColor(key) {
    return ZONE_COLORS[key || ""] || ZONE_COLORS.z0;
}
module.exports = {
    MAP_W,
    MAP_H,
    ZONES,
    BUILDING_COLORS,
    ZONE_COLORS,
    GREEN_FILL,
    GREEN_STROKE,
    PITCH_FILL,
    PITCH_STROKE,
    WATER_FILL,
    WATER_STROKE,
    PAPER,
    INK,
    buildingColor,
    zoneColor,
};
