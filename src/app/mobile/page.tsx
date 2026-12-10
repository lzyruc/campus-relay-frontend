"use client";

import { useBackendData } from "@/lib/backend-data";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ISearch,
  ILocationDot,
  IAdd,
  IBook,
  IPackage,
  IClock,
  IShopBag,
  IDocument,
  IUser,
  IFood,
} from "./icons";
import { NotificationCenter } from "@/components/NotificationCenter";
import { tasksOfCampus, getLocation, searchLocations, type CampusLocation, type RelayTask } from "@/lib/campus";
import { CampusSwitcher } from "@/components/CampusSwitcher";
import { CampusTag } from "@/components/CampusTag";
import { useCampus } from "@/lib/use-campus";
import { useCurrentAccount } from "@/lib/use-current-account";
import { useLiveOps } from "@/lib/live-ops";
import { useSession } from "@/lib/auth";
import { baseEarningsOf, baseScoreOf, baseStatsOf } from "@/lib/campus";
import {
  orderStateOfTask,
  orderStateMobileTone,
  ORDER_STATE_LABEL,
  type OrderState,
} from "@/lib/campus";
import { useNow } from "@/lib/use-now";
import { HOME_RULES, HOME_RULES_DOC, HOME_RULES_SUMMARY } from "@/lib/policy-content";
import {
  SERVICE_MODES,
  SERVICE_TABS,
  ERRAND_TYPES,
  type ServiceMode,
} from "@/lib/service-modes";
import { MPolicySheet } from "./policy-sheet";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";

/* ============================================================
   手机端首页 —— 微信小程序风格（人大红）
   品牌封面 → 服务切换 → 取/送地点 → 发布委托 → 快捷入口 → 附近待接任务
   业务逻辑全部复用既有数据与状态计算，仅重排信息层级。
   ============================================================ */

const FILTERS = ["全部", "书籍", "快递", "学习资料", "文具", "日用品", "食物外卖"];

/** 首页快捷入口图标 —— 键与服务模式配置里的 shortcuts 对应 */
const SHORTCUT_ICONS: Record<string, React.ReactNode> = {
  express: <IPackage size={21} />,
  book: <IBook size={21} />,
  food: <IFood size={21} />,
  other: <IAdd size={21} />,
  buy: <IShopBag size={21} />,
  print: <IDocument size={21} />,
  meal: <IShopBag size={21} />,
  queue: <IClock size={21} />,
};

export default function MobileHome() {
  const router = useRouter();
  const [campus] = useCampus();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("全部");
  const [service, setService] = useState<ServiceMode>("pickup");
  const [errandType, setErrandType] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [pickup, setPickup] = useState<CampusLocation | null>(null);
  const [delivery, setDelivery] = useState<CampusLocation | null>(null);
  const [picker, setPicker] = useState<"pickup" | "delivery" | null>(null);
  const { user } = useSession();
  const now = useNow();

  /* 当前服务模式的配置 —— 字段叫法、快捷入口、说明语都从这里取 */
  const cfg = SERVICE_MODES[service];

  /* 首页取/送地点 —— 选择后直接带进发布页 */
  const pickupQuery = picker === "pickup" ? q : "";
  const pickupResults = useMemo(
    () => (picker === "pickup" && pickupQuery ? searchLocations(pickupQuery, campus).slice(0, 8) : []),
    [picker, pickupQuery],
  );
  const deliveryQuery = picker === "delivery" ? q : "";
  const deliveryResults = useMemo(
    () => (picker === "delivery" && deliveryQuery ? searchLocations(deliveryQuery, campus).slice(0, 8) : []),
    [picker, deliveryQuery],
  );

  const goPublish = (category?: string, errand?: string) => {
    const params = new URLSearchParams();
    if (pickup) params.set("pickup", String(pickup.id));
    if (delivery) params.set("delivery", String(delivery.id));
    if (category) params.set("category", category);
    if (errand) params.set("errandType", errand);
    params.set("service", service);
    params.set("campus", campus);
    router.push(`/mobile/publish${params.toString() ? `?${params}` : ""}`);
  };

  return (
    <>
      <PwaInstallPrompt />
      {/* ============ 品牌封面（人大红） ============ */}
      <header className="m-hero">
        <div className="mx-auto max-w-[520px] px-4 pt-3">
          {/* 顶行：品牌 + 消息入口 */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-white text-[#ae112a]">
                <svg viewBox="0 0 96 96" width="20" height="20" fill="none" aria-hidden="true">
                  <path
                    d="M25 63.5C34 63.5 34 31 48 31C62 31 62 63.5 71 63.5"
                    stroke="currentColor"
                    strokeWidth="8"
                    strokeLinecap="round"
                  />
                  <circle cx="25" cy="64" r="8" fill="currentColor" />
                  <circle cx="48" cy="31" r="8" fill="currentColor" />
                  <circle cx="71" cy="64" r="7" fill="currentColor" />
                </svg>
              </span>
              <span className="text-[16px] font-semibold tracking-tight">校园接力</span>
            </div>

            <div className="flex items-center gap-1">
              {/* 校区选择 —— 中关村 / 通州 */}
              <CampusSwitcher variant="mobile" dark onChange={() => { setPickup(null); setDelivery(null); }} />
              {/* 消息入口 —— 不占底部 Tab，从这里进；带未读角标。
                  点铃铛直接弹出提醒面板；点「消息」文字进入消息页。 */}
              <div className="flex items-center gap-1">
                <NotificationCenter mini bellClassName="h-[36px] w-[36px] text-white/95" />
                <Link
                  href="/mobile/messages"
                  className="rounded-full px-1 py-1 text-[12px] text-white/90"
                  aria-label="消息"
                >
                  消息
                </Link>
              </div>
            </div>
          </div>

          {/* 封面插画 + 主文案 */}
          <div className="relative mt-3 overflow-hidden rounded-[14px] bg-[#f7e7df]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/illustrations/campus-relay-home-cover.jpg"
              alt="人大中关村校区校园接力概念封面"
              className="h-[150px] w-full object-cover object-[64%_56%]"
            />
            {/* 插画本身是浅米色，文字直接压在上面，加一层极轻的柔化保证可读 */}
            <div className="pointer-events-none absolute inset-y-0 left-0 w-[58%] bg-gradient-to-r from-[#fdf7f3]/75 via-[#fdf7f3]/35 to-transparent" />
            <div className="pointer-events-none absolute left-4 top-4 text-[#6b1c30]">
              <div className="text-[21px] font-extrabold leading-[1.34] tracking-tight">
                校园有事，
                <br />
                顺路帮一把。
              </div>
              <div className="mt-1.5 text-[11.5px] font-medium text-[#8a4a56]">
                一段校园路，让彼此的事情更简单
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ============ 主体内容 ============ */}
      <div className="mx-auto max-w-[520px] px-3">
        {/* ---- 发布委托卡片 ---- */}
        <section className="m-card m-card-pad relative -mt-5">
          {/* 服务类型切换 —— 物品代取 / 校园帮办 */}
          <div className="m-switch">
            {SERVICE_TABS.map((s) => (
              <button
                key={s.key}
                type="button"
                data-on={service === s.key ? "1" : "0"}
                onClick={() => {
                  setService(s.key);
                  if (s.key !== "errand") setErrandType(null);
                }}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* 当前模式说明条 —— 切换后立刻说明这个模式要做什么 */}
          <div className="mt-2.5 flex items-center gap-1.5 rounded-[8px] bg-[#f9eaed]/70 px-2.5 py-1.5">
            <span className="flex h-[15px] w-[15px] flex-shrink-0 items-center justify-center rounded-full bg-[#ae112a] text-[9px] font-bold leading-none text-white">
              {cfg.pickupMark}
            </span>
            <span className="min-w-0 truncate text-[11.5px] text-[#8a4a56]">{cfg.hint}</span>
          </div>

          {/* 帮办类型 —— 仅「校园帮办」显示 */}
          {service === "errand" && (
            <div className="mt-3">
              <div className="m-label !mb-1.5">帮办类型</div>
              <div className="flex flex-wrap gap-2">
                {ERRAND_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    data-on={errandType === t ? "1" : "0"}
                    className="m-chip"
                    onClick={() => setErrandType(errandType === t ? null : t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 取 / 送 地点 */}
          <div className="mt-3.5 space-y-2.5">
            <PickField
              mark={cfg.pickupMark}
              label={pickup ? pickup.name : `选择${cfg.pickupLabel}`}
              hint={
                pickup
                  ? `${pickup.type} · ${pickup.desc || "校内地点"}`
                  : campus === "tongzhou"
                    ? "例如：远见公寓、公共教学区"
                    : cfg.pickupPlaceholder
              }
              active={picker === "pickup"}
              onClick={() => {
                setPicker(picker === "pickup" ? null : "pickup");
                setQ("");
              }}
            />
            <PickField
              mark={cfg.deliveryMark}
              label={delivery ? delivery.name : `选择${cfg.deliveryLabel}`}
              hint={
                delivery
                  ? `${delivery.type} · ${delivery.desc || "校内目的地"}`
                  : campus === "tongzhou"
                    ? "例如：综合服务中心、图书馆"
                    : cfg.deliveryPlaceholder
              }
              active={picker === "delivery"}
              onClick={() => {
                setPicker(picker === "delivery" ? null : "delivery");
                setQ("");
              }}
            />
          </div>

          {/* 地点搜索面板 */}
          {picker && (
            <div className="mt-3 rounded-[12px] border border-[#eee] bg-[#fafafa] p-2.5">
              <label className="m-search !bg-white">
                <ISearch />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={
                    picker === "pickup"
                      ? `搜索${cfg.pickupLabel}`
                      : `搜索${cfg.deliveryLabel}`
                  }
                  aria-label="搜索地点"
                  autoFocus
                />
              </label>
              <div className="mt-2 max-h-[220px] overflow-y-auto">
                {(picker === "pickup" ? pickupResults : deliveryResults).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    data-loc-option={l.id}
                    onClick={() => {
                      if (picker === "pickup") setPickup(l);
                      else setDelivery(l);
                      setPicker(null);
                      setQ("");
                    }}
                    className="flex w-full items-center gap-2 rounded-[8px] px-2 py-2 text-left active:bg-white"
                  >
                    <ILocationDot size={12} className="flex-shrink-0 text-[#ae112a]" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] text-[#242424]">{l.name}</span>
                      <span className="block truncate text-[11px] text-[#999]">{l.type}</span>
                    </span>
                  </button>
                ))}
                {(picker === "pickup" ? pickupResults : deliveryResults).length === 0 && (
                  <div className="px-2 py-6 text-center text-[12px] text-[#aaa]">
                    {q ? "没有匹配的地点，试试换个关键词" : "输入关键词搜索校内地点"}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 主按钮 */}
          <button
            type="button"
            onClick={() => goPublish()}
            className="m-btn m-btn-red m-btn-block mt-3.5 !text-[16px] !font-semibold"
          >
            {cfg.actionLabel}
          </button>

          {/* 快捷入口 —— 随服务模式切换 */}
          <div
            className={
              cfg.shortcuts.length === 4
                ? "mt-3.5 grid grid-cols-4 gap-y-3"
                : "mt-3.5 grid grid-cols-3 gap-y-3"
            }
          >
            {cfg.shortcuts.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => {
                  setCat(s.category);
                  goPublish(s.category, s.errandType);
                }}
                className="flex flex-col items-center gap-1.5"
              >
                <span className="flex h-[40px] w-[40px] items-center justify-center rounded-[13px] bg-[#f9eaed] text-[#ae112a]">
                  {SHORTCUT_ICONS[s.key] ?? <IAdd size={21} />}
                </span>
                <span className="text-[11.5px] text-[#242424]">{s.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* ---- 附近待接任务 ---- */}
        <div className="flex items-baseline justify-between px-1 pb-1 pt-4">
          <div className="m-title">附近待接任务</div>
          <Link
            href="/mobile/hall"
            className="inline-flex min-h-[40px] items-center text-[12.5px] text-[#ae112a]"
          >
            查看全部 ›
          </Link>
        </div>

        {/* 分类筛选条 —— 独立卡片，四边都有边框（不要用 m-chips，它只有 border-bottom） */}
        <div className="mb-[10px] overflow-hidden rounded-[14px] border border-[#eee] bg-white">
          <div className="flex gap-2 overflow-x-auto px-3 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                data-on={cat === f ? "1" : "0"}
                className="m-chip"
                onClick={() => setCat(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <FeaturedList cat={cat} now={now} campus={campus} />

        {/* ---- 规则入口 ---- */}
        <div className="mx-auto max-w-[520px]">
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="m-card m-card-pad mt-3 flex w-full flex-col items-stretch text-left"
          >
            <span className="flex w-full items-start gap-2.5">
              <span className="mt-[3px] flex h-[18px] w-[18px] flex-shrink-0 items-center justify-center rounded-[5px] bg-[#f9eaed] text-[#ae112a]">
                <IBook size={12} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-medium text-[#242424]">平台规则</span>
                <span className="mt-1 block text-[11.5px] leading-[1.75] text-[#888]">{HOME_RULES}</span>
              </span>
            </span>
            <span className="mt-2 block w-full text-center text-[11.5px] text-[#ae112a]">
              查看完整规则 ›
            </span>
          </button>
        </div>

        {/* ---- 未登录提示 / 已登录统计 ---- */}
        {!user ? (
          <div className="mx-auto max-w-[520px]">
            <Link href="/mobile/login" className="m-card m-card-pad mt-3 flex items-center gap-3">
              <span className="flex h-[44px] w-[44px] flex-shrink-0 items-center justify-center rounded-full bg-[#f9eaed] text-[#ae112a]">
                <IUser size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold text-[#242424]">登录 / 注册</span>
                <span className="mt-0.5 block text-[11.5px] text-[#999]">
                  登录后可发布委托、接单并查看信誉与累计接单报酬
                </span>
              </span>
              <span className="m-btn m-btn-red !min-h-[34px] !px-4 !text-[13px]">立即登录</span>
            </Link>
          </div>
        ) : (
          <HomeStats />
        )}

        <div className="h-4" />
      </div>

      {/* 平台规则抽屉 */}
      <MPolicySheet
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        doc={HOME_RULES_DOC}
        summary={HOME_RULES_SUMMARY}
      />
    </>
  );
}

/* ---------- 取 / 送 地点输入块 ---------- */

function PickField({
  mark,
  label,
  hint,
  active,
  onClick,
}: {
  mark: string;
  label: string;
  hint: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-[10px] border px-3 py-2.5 text-left transition-colors ${
        active ? "border-[#ae112a] bg-[#fff5f6]" : "border-[#e9e9e9] bg-white"
      }`}
    >
      <span
        className={`flex h-[26px] w-[26px] flex-shrink-0 items-center justify-center rounded-[7px] text-[13px] font-semibold text-white ${
          mark === "送" ? "bg-[#ae112a]" : "bg-[#242424]"
        }`}
      >
        {mark}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block truncate text-[14px] ${label.startsWith("选择") ? "text-[#999]" : "text-[#242424]"}`}
        >
          {label}
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-[#aaa]">{hint}</span>
      </span>
    </button>
  );
}

/* ---------- 首页统计（已登录） ---------- */

function HomeStats() {
  const account = useCurrentAccount();
  const { earningsDeltaOf, creditDeltaOf, liveStatsOf } = useLiveOps();
  const sid = account?.studentId ?? "";
  const baseStats = sid ? baseStatsOf(sid) : { acceptedCount: 0, completedCount: 0, earnings: 0 };
  const liveStats = sid ? liveStatsOf(sid) : { acceptedCount: 0, completedCount: 0, earnings: 0 };
  const earnings = baseEarningsOf(sid) + earningsDeltaOf(sid);
  const score = sid ? baseScoreOf(sid) + creditDeltaOf(sid) : 100;

  return (
    <div className="mx-auto max-w-[520px]">
      <div className="m-card m-card-pad mt-3">
        <div className="flex items-baseline justify-between">
          <span className="text-[13px] font-medium text-[#242424]">我的接力统计</span>
          <span className="text-[11px] text-[#aaa]">平台不代收报酬</span>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-y-3">
          <Stat label="接过单数" value={String(baseStats.acceptedCount + liveStats.acceptedCount)} />
          <Stat label="成功完成" value={String(baseStats.completedCount + liveStats.completedCount)} />
          <Stat label="信誉分" value={String(score)} />
          <Stat label="累计接单报酬" value={`¥${earnings}`} accent />
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="text-center">
      <div
        className={`m-num text-[20px] font-bold leading-none ${accent ? "text-[#ae112a]" : "text-[#242424]"}`}
      >
        {value}
      </div>
      <div className="mt-1.5 text-[11px] text-[#999]">{label}</div>
    </div>
  );
}

/* ---------- 附近待接任务列表 ---------- */

function FeaturedList({ cat, now, campus }: { cat: string; now: Date | null; campus: "zhongguancun" | "tongzhou" }) {
  const backendVersion = useBackendData();
  const list = useMemo(() => {
    return tasksOfCampus(campus).filter((t) => {
      if (orderStateOfTask(t, now) !== "UNACCEPTED") return false;
      if (cat !== "全部" && !t.items.some((i) => i.category === cat)) return false;
      return true;
    }).sort((a, b) => b.reward - a.reward);
  }, [backendVersion, cat, now, campus]);

  /* 首页只做「预览」—— 固定显示前 6 条，其余去「接任务」看，
     避免首页被几百条委托拉得过长。 */
  const PREVIEW = 6;
  const preview = list.slice(0, PREVIEW);

  if (list.length === 0) {
    return (
      <div className="m-empty">
        <div className="m-empty-title">
          {campus === "tongzhou" ? "通州校区暂时还没有委托" : "暂时没有匹配的任务"}
        </div>
        <div className="m-empty-sub">
          {campus === "tongzhou" ? "通州校区已接入地图，可以先发布第一单" : "换个分类试试，或先发一单自己的委托"}
        </div>
      </div>
    );
  }

  return (
    <div>
      {preview.map((t) => (
        <TaskRow key={t.id} task={t} state={orderStateOfTask(t, now)} />
      ))}
      {list.length > PREVIEW && (
        <Link
          href="/mobile/hall"
          className="m-btn m-btn-red-soft m-btn-block !min-h-[42px] !text-[13.5px]"
        >
          查看全部 {list.length} 单 ›
        </Link>
      )}
    </div>
  );
}

/* ---------- 单条任务 ---------- */

function TaskRow({ task, state }: { task: RelayTask; state: OrderState }) {
  const from = getLocation(task.pickupId);
  const to = getLocation(task.deliveryId);
  const itemNames = task.items.map((i) => i.name).join("、");

  return (
    <Link href={`/mobile/order/${task.id}`} className="m-task">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[14.5px] font-medium leading-snug">{task.title}</span>
            <span className={`m-tag !px-1.5 !py-0 ${orderStateMobileTone(state)}`}>
              {ORDER_STATE_LABEL[state]}
            </span>
            <CampusTag mini campus={task.campus} />
          </div>
          <div className="m-task-route">
            <span className="truncate">{from?.name ?? "—"}</span>
            <span className="flex-shrink-0 text-[#c9c9c9]">→</span>
            <span className="truncate">{to?.name ?? "—"}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="m-tag m-tag-gray">{itemNames || "物品待定"}</span>
            {task.items.flatMap((i) => i.tags).slice(0, 2).map((tg, ti) => (
              <span key={`${tg}-${ti}`} className="m-tag m-tag-red">
                {tg}
              </span>
            ))}
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-[11.5px] text-[#aaa]">
            <IClock size={12} />
            截止 {task.deadline}
          </div>
        </div>
        <div className="flex-shrink-0 text-right">
          <div className="m-task-price">
            <small>¥</small>
            {task.reward}
          </div>
          <div className="mt-1 text-[11px] text-[#aaa]">线下结算</div>
        </div>
      </div>
    </Link>
  );
}
