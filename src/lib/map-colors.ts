/* ============================================================
   地图配色 —— 参照官方校园地图「按功能着色」的惯例
   建筑按 OSM tag 分类上色，片区按各自主色晕染
   ============================================================ */

/** 建筑功能分类 → 填色 / 描边 / 地名色（低饱和，保持纸感） */
export const BUILDING_COLORS: Record<
  string,
  { fill: string; stroke: string; text: string; label: string }
> = {
  edu: {
    fill: "rgba(77,110,134,0.20)",
    stroke: "rgba(77,110,134,0.52)",
    text: "rgba(45,72,92,0.95)",
    label: "教学科研",
  },
  dorm: {
    fill: "rgba(201,138,109,0.20)",
    stroke: "rgba(183,120,90,0.50)",
    text: "rgba(143,83,55,0.95)",
    label: "宿舍公寓",
  },
  commercial: {
    fill: "rgba(137,132,164,0.19)",
    stroke: "rgba(109,105,134,0.48)",
    text: "rgba(79,74,104,0.95)",
    label: "商业办公",
  },
  food: {
    fill: "rgba(211,168,95,0.24)",
    stroke: "rgba(178,139,69,0.55)",
    text: "rgba(133,98,36,0.95)",
    label: "餐饮",
  },
  sport: {
    fill: "rgba(126,139,78,0.22)",
    stroke: "rgba(97,108,58,0.50)",
    text: "rgba(68,79,36,0.95)",
    label: "体育场馆",
  },
  med: {
    fill: "rgba(200,111,88,0.22)",
    stroke: "rgba(168,86,63,0.52)",
    text: "rgba(133,58,36,0.95)",
    label: "医疗",
  },
  civic: {
    fill: "rgba(76,127,124,0.20)",
    stroke: "rgba(53,96,94,0.50)",
    text: "rgba(30,72,70,0.95)",
    label: "公共服务",
  },
  service: {
    fill: "rgba(107,122,120,0.14)",
    stroke: "rgba(107,122,120,0.38)",
    text: "rgba(66,78,77,0.9)",
    label: "附属设施",
  },
  other: {
    fill: "rgba(32,44,42,0.075)",
    stroke: "rgba(32,44,42,0.42)",
    text: "rgba(32,44,42,0.88)",
    label: "其他",
  },
};

/** 6 个片区主色 —— 覆盖建筑色之上，形成区域基调 */
export const ZONE_COLORS: Record<
  string,
  { wash: string; edge: string; dot: string; name: string }
> = {
  z0: {
    wash: "rgba(201,138,109,0.11)",
    edge: "rgba(183,120,90,0.26)",
    dot: "#b9785a",
    name: "西区宿舍片区",
  },
  z1: {
    wash: "rgba(77,110,134,0.12)",
    edge: "rgba(77,110,134,0.28)",
    dot: "#4d6e86",
    name: "明德教学片区",
  },
  z2: {
    wash: "rgba(126,139,78,0.11)",
    edge: "rgba(97,108,58,0.26)",
    dot: "#616c3a",
    name: "静园生活片区",
  },
  z3: {
    wash: "rgba(76,127,124,0.11)",
    edge: "rgba(53,96,94,0.26)",
    dot: "#35605e",
    name: "中北教学片区",
  },
  z4: {
    wash: "rgba(155,100,128,0.10)",
    edge: "rgba(124,74,99,0.25)",
    dot: "#7c4a63",
    name: "东区生活片区",
  },
  z5: {
    wash: "rgba(211,168,95,0.11)",
    edge: "rgba(178,139,69,0.26)",
    dot: "#b28b45",
    name: "东门商务片区",
  },
  /* 通州校区片区 */
  tz0: {
    wash: "rgba(201,138,109,0.11)",
    edge: "rgba(183,120,90,0.26)",
    dot: "#b9785a",
    name: "北部生活片区",
  },
  tz1: {
    wash: "rgba(77,110,134,0.12)",
    edge: "rgba(77,110,134,0.28)",
    dot: "#4d6e86",
    name: "中部教学片区",
  },
  tz2: {
    wash: "rgba(126,139,78,0.11)",
    edge: "rgba(97,108,58,0.26)",
    dot: "#616c3a",
    name: "南部学院片区",
  },
  tz3: {
    wash: "rgba(76,127,124,0.11)",
    edge: "rgba(53,96,94,0.26)",
    dot: "#35605e",
    name: "东部综合片区",
  },
};

/** 绿地 / 操场 / 水域 */
export const GREEN_FILL = "rgba(126,139,78,0.15)";
export const GREEN_STROKE = "rgba(97,108,58,0.34)";
export const PITCH_FILL = "rgba(200,111,88,0.16)";
export const PITCH_STROKE = "rgba(168,86,63,0.34)";
export const WATER_FILL = "rgba(76,127,124,0.24)";
export const WATER_STROKE = "rgba(53,96,94,0.42)";

export function buildingColor(cat?: string) {
  return BUILDING_COLORS[cat ?? "other"] ?? BUILDING_COLORS.other;
}

export function zoneColor(key?: string) {
  return ZONE_COLORS[key ?? ""] ?? ZONE_COLORS.z0;
}

/** 片区 → 标签色调（与地图色标呼应） */
const ZONE_TONES = ["brick", "mustard", "forest", "lilac"] as const;
export type ZoneTone = (typeof ZONE_TONES)[number];

export function zoneTone(key?: string): ZoneTone {
  const order = ["z0", "z1", "z2", "z3", "z4", "z5"];
  const i = order.indexOf(key ?? "");
  return ZONE_TONES[(i < 0 ? 0 : i) % ZONE_TONES.length];
}

/** 任务状态 → 标签色调 */
export function statusTone(
  status?: string,
): "brick" | "mustard" | "forest" | "lilac" | "default" {
  switch (status) {
    case "OPEN": return "brick";
    case "ACCEPTED": return "mustard";
    case "PICKED_UP":
    case "IN_TRANSIT":
    case "CONFIRMING": return "lilac";
    case "COMPLETED": return "forest";
    default: return "default";
  }
}
