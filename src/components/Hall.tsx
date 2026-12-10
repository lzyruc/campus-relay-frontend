"use client";

import { useBackendData } from "@/lib/backend-data";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { CampusMap } from "@/components/CampusMap";
import { CampusSwitcher } from "@/components/CampusSwitcher";
import { CampusTag } from "@/components/CampusTag";
import { Tag, Stamp } from "@/components/ui";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { LoadMore } from "@/components/LoadMore";
import { useLoadMore } from "@/lib/use-load-more";
import { useNow } from "@/lib/use-now";
import { getLocation, tasksOfCampus, zonesOfCampus, CAMPUS_INFO, orderStateOfTask, matchesStateFilter, ORDER_STATE_FILTERS, ORDER_STATE_LABEL, orderStateTone, type RelayTask, type OrderStateFilter, type OrderState } from "@/lib/campus";
import { zoneColor } from "@/lib/map-colors";
import { useCampus } from "@/lib/use-campus";

/* ============================================================
   委托大厅 —— 地图 + 票据双栏工作台
   ============================================================ */

const FILTERS = ["全部", "书籍", "快递", "学习资料", "文具", "日用品", "食物外卖"];

export function Hall() {
  const backendVersion = useBackendData();
  const [campus] = useCampus();
  const campusTasks = useMemo(() => tasksOfCampus(campus), [campus]);
  const campusZones = useMemo(() => zonesOfCampus(campus), [campus]);
  const [cat, setCat] = useState("全部");
  const [zone, setZone] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [minReward, setMinReward] = useState(0);
  const [stateFilter, setStateFilter] = useState<OrderStateFilter>("ALL");
  const now = useNow();

  const filtered = useMemo(() => {
    return campusTasks.filter((t) => {
      /* 状态筛选 —— 已完成 / 进行中 / 未接单 / 超时 */
      if (!matchesStateFilter(orderStateOfTask(t, now), stateFilter)) return false;
      if (zone && t.zone !== zone) return false;
      if (minReward > 0 && t.reward < minReward) return false;
      if (cat !== "全部" && !t.items.some((i) => i.category === cat)) return false;
      return true;
    }).sort((a, b) => b.reward - a.reward);
  }, [backendVersion, campusTasks, cat, zone, minReward, stateFilter, now]);

  const activeZone = hover ?? zone;

  /* 分页加载：筛选条件变化时自动回到第一页 */
  const paged = useLoadMore(filtered, `${campus}|${cat}|${zone}|${minReward}|${stateFilter}`);

  return (
    <main className="min-h-svh bg-paper pt-16">
      <Nav />
      <div className="mx-auto max-w-[1700px] px-4 py-6 sm:px-6">
        {/* 顶部工具条 */}
        <div className="flex flex-wrap items-center gap-3 border-b border-line pb-5">
          <div>
            <h1 className="font-display text-[22px] leading-none sm:text-[26px]">委托大厅</h1>
            <div className="mt-1.5 font-mono-ui text-[10.5px] uppercase tracking-[0.14em] text-ink-3 sm:text-[10px] sm:tracking-[0.2em]">
              {CAMPUS_INFO[campus].short} · {filtered.length} 单
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
            <CampusSwitcher compact onChange={() => setZone(null)} />
            {/* 品类 */}
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  onClick={() => setCat(f)}
                  className={`min-h-[44px] rounded-full border px-3.5 py-2 font-sans text-[12.5px] transition-all duration-300 sm:min-h-0 sm:py-1.5 sm:text-[12px] ${
                    cat === f
                      ? "border-ink bg-ink text-paper"
                      : "border-line text-ink-3 hover:border-ink/50 hover:text-ink"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            {/* 报酬筛选 */}
            <div className="flex items-center gap-1 border-t border-line pt-3 sm:gap-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
              <span className="font-mono-ui text-[11px] uppercase tracking-[0.1em] text-ink-3 sm:text-[10px] sm:tracking-[0.16em]">
                报酬 ≥
              </span>
              {[0, 8, 12, 16].map((v) => (
                <button
                  key={v}
                  onClick={() => setMinReward(v)}
                  className={`min-h-[44px] min-w-[44px] px-2 font-mono-ui text-[12px] transition-colors sm:min-h-0 sm:min-w-0 sm:px-0 ${
                    minReward === v ? "text-brick" : "text-ink-3 hover:text-ink"
                  }`}
                >
                  {v === 0 ? "0" : `¥${v}`}
                </button>
              ))}
            </div>
          </div>

          {/* 订单状态筛选 —— 已完成 / 进行中 / 未接单 / 超时 */}
          <div className="mt-3 flex w-full flex-wrap items-center gap-1.5 border-t border-line pt-3">
            <span className="font-mono-ui text-[10px] uppercase tracking-[0.16em] text-ink-3">
              状态
            </span>
            {ORDER_STATE_FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setStateFilter(f.key)}
                className={`min-h-[40px] rounded-full border px-3.5 py-2 font-sans text-[12.5px] transition-all duration-300 sm:min-h-0 sm:py-1.5 sm:text-[12px] ${
                  stateFilter === f.key
                    ? "border-ink bg-ink text-paper"
                    : "border-line text-ink-3 hover:border-ink/50 hover:text-ink"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* 主体 */}
        <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[1.5fr_1fr]">
          {/* 地图 */}
          <div id="map" className="relative h-[280px] overflow-hidden border border-ink/15 bg-paper sm:h-[380px] lg:h-[calc(100svh-11rem)] lg:sticky lg:top-20">
            <CampusMap
              campus={campus}
              showBubbles
              interactive
              onBubbleClick={(z) => setZone(zone === z ? null : z)}
              highlightZone={hover ?? zone}
            />
            <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5 sm:left-4 sm:top-4">
              <div className="bg-ink/90 px-3 py-1.5 font-mono-ui text-[10px] uppercase tracking-[0.14em] text-paper sm:text-[9.5px] sm:tracking-[0.2em]">
                Campus / 待接委托
              </div>
              <div className="bg-paper/90 px-3 py-1 font-mono-ui text-[9.5px] text-ink-3 backdrop-blur-sm">
                彩色气泡 = 该区域单量
              </div>
            </div>
            <div className="absolute left-3 top-[86px] z-20 sm:left-4">
              <CampusSwitcher compact buttonLabel="切换校区" onChange={() => setZone(null)} />
            </div>
            {zone && (
              <motion.button
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => setZone(null)}
                className="absolute right-4 top-4 bg-brick px-3 py-1.5 font-mono-ui text-[9.5px] uppercase tracking-[0.16em] text-paper"
              >
                {campusZones.find((z) => z.key === zone)?.name} ×
              </motion.button>
            )}
            <div className="pointer-events-none absolute bottom-4 right-4">
              <Stamp text="LIVE" color="var(--color-brick)" rot={8} />
            </div>
          </div>

          {/* 票据列表 —— 高度受控，内部滚动，页面不会被拉长 */}
          <div className="flex max-h-[600px] flex-col border border-ink/15 bg-paper xl:h-[calc(100svh-11rem)] xl:max-h-none">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <span className="font-display text-[15px]">按报酬排序</span>
              <span className="font-mono-ui text-[9.5px] uppercase tracking-[0.18em] text-ink-3">
                {filtered.length} results
              </span>
            </div>

            <div className="flex-1 divide-y divide-line overflow-y-auto">
              <AnimatePresence mode="popLayout">
                {paged.visible.map((t, i) => (
                  <TaskTicket
                    key={t.id}
                    task={t}
                    index={i}
                    state={orderStateOfTask(t, now)}
                    onHover={setHover}
                  />
                ))}
              </AnimatePresence>

              <LoadMore
                shown={paged.shown}
                total={paged.total}
                onMore={paged.loadMore}
                onAll={paged.loadAll}
                variant="desktop"
              />

              {filtered.length === 0 && (
                <div className="flex flex-col items-center gap-3 px-6 py-20 text-center">
                  <div className="font-display text-[19px] text-ink-3">这一片暂时没有单子</div>
                  <p className="max-w-[24rem] text-[12.5px] leading-[1.9] text-ink-3">
                    {campus === "tongzhou"
                      ? "通州校区已经接入地图，暂时还没有委托。可以从发布页发布第一单。"
                      : "换个区域或者放宽报酬条件试试。气泡越大，说明那一带现在越缺人手。"}
                  </p>
                  <button
                    onClick={() => {
                      setZone(null);
                      setCat("全部");
                      setMinReward(0);
                      setStateFilter("ALL");
                    }}
                    className="mt-2 border border-ink/25 px-4 py-2 font-sans text-[12.5px] transition-colors hover:border-ink hover:bg-ink hover:text-paper"
                  >
                    清除筛选
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 区域速览 */}
        <div className="mt-8 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3 lg:grid-cols-5">
          {campusZones.map((z) => {
            const count = campusTasks.filter((t) => t.zone === z.key && t.status !== "COMPLETED").length;
            const isOn = activeZone === z.key;
            return (
              <button
                key={z.key}
                onClick={() => setZone(zone === z.key ? null : z.key)}
                onMouseEnter={() => setHover(z.key)}
                onMouseLeave={() => setHover(null)}
                className={`group relative flex items-center justify-between px-4 py-3.5 text-left transition-colors ${
                  isOn ? "bg-ink text-paper" : "bg-paper hover:bg-paper-2"
                }`}
              >
                <span
                  className="absolute left-0 top-0 h-full w-[3px] origin-top transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-y-100"
                  style={{ background: zoneColor(z.key).dot }}
                />
                <span>
                  <span className="block font-sans text-[12.5px]">{z.name}</span>
                  <span className={`font-mono-ui text-[9px] uppercase tracking-[0.14em] ${isOn ? "opacity-55" : "text-ink-3"}`}>
                    {z.en}
                  </span>
                </span>
                <span
                  className={`font-display text-[19px] ${count > 0 ? (isOn ? "text-mustard" : "") : "text-ink-3/40"}`}
                  style={count > 0 && !isOn ? { color: zoneColor(z.key).dot } : undefined}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <Footer />
    </main>
  );
}

/* ---------- 单张任务票据 ---------- */

function TaskTicket({
  task,
  index,
  state,
  onHover,
}: {
  task: RelayTask;
  index: number;
  state: OrderState;
  onHover: (z: string | null) => void;
}) {
  return (
    <motion.a
      href={`/order/${task.id}`}
      layout
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.45, delay: Math.min(index * 0.04, 0.3) }}
      onMouseEnter={() => onHover(task.zone)}
      onMouseLeave={() => onHover(null)}
      className="group relative block px-5 py-4 transition-colors hover:bg-paper-2/70"
    >
      {/* 左侧强调条 */}
      <span
        className="absolute left-0 top-0 h-full w-[3px] origin-top scale-y-0 bg-brick transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-y-100"
      />

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono-ui text-[9px] tracking-[0.16em] text-ink-3">{task.code}</span>
            <Tag tone={orderStateTone(state)}>{ORDER_STATE_LABEL[state]}</Tag>
            <CampusTag campus={task.campus} />
          </div>
          <div className="mt-1.5 font-sans text-[14.5px] leading-snug transition-colors group-hover:text-brick">
            {task.title}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-ui text-[10.5px] text-ink-3">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 text-brick">取</span>
              <span className="truncate">{getLocation(task.pickupId)?.name}</span>
            </span>
            <span className="shrink-0 text-ink-3/40">→</span>
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 text-forest">送</span>
              <span className="truncate">{getLocation(task.deliveryId)?.name}</span>
            </span>
          </div>
        </div>

        <div className="shrink-0 text-right">
          <div className="font-display text-[22px] leading-none text-brick sm:text-[26px]">¥{task.reward}</div>
          <div className="mt-1.5 font-mono-ui text-[10px] text-ink-3">{task.deadline}</div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {task.items.map((it) => (
          <span
            key={it.id}
            className="inline-flex items-center gap-1.5 border border-line px-2 py-[3px] font-mono-ui text-[10px] text-ink-3"
          >
            {it.name}
            {it.count > 1 && <span className="text-ink-3/60">×{it.count}</span>}
          </span>
        ))}
        {task.items.flatMap((i) => i.tags).map((tg, ti) => (
          <Tag key={`${tg}-${ti}`} tone="brick">{tg}</Tag>
        ))}
      </div>
    </motion.a>
  );
}
