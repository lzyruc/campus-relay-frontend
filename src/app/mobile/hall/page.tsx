"use client";

import { useBackendData } from "@/lib/backend-data";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CampusMap } from "@/components/CampusMap";
import { CampusSwitcher } from "@/components/CampusSwitcher";
import { CampusTag } from "@/components/CampusTag";
import { LoadMore } from "@/components/LoadMore";
import { useLoadMore } from "@/lib/use-load-more";
import { useNow } from "@/lib/use-now";
import {
  tasksOfCampus,
  zonesOfCampus,
  getLocation,
  orderStateOfTask,
  orderStateMobileTone,
  matchesStateFilter,
  ORDER_STATE_FILTERS,
  ORDER_STATE_LABEL,
  type OrderStateFilter,
  type OrderState,
  type RelayTask,
} from "@/lib/campus";
import { ISearch, IMapPin, IClock, IFilter } from "../icons";
import { useCampus } from "@/lib/use-campus";

/* ============================================================
   手机端接单大厅（接任务 Tab）
   白底搜索栏 + 红色选中态筛选 + 地图/列表切换
   地图完全复用桌面端矢量地图，仅在纯净模式下隐藏图注与图例。
   ============================================================ */

const FILTERS = ["全部", "书籍", "快递", "学习资料", "文具", "日用品", "食物外卖"];
const REWARD_STEPS = [0, 8, 12, 16];

export default function MobileHall() {
  const backendVersion = useBackendData();
  const [campus] = useCampus();
  const campusTasks = useMemo(() => tasksOfCampus(campus), [campus]);
  const campusZones = useMemo(() => zonesOfCampus(campus), [campus]);
  const [cat, setCat] = useState("全部");
  const [zone, setZone] = useState<string | null>(null);
  const [minReward, setMinReward] = useState(0);
  const [q, setQ] = useState("");
  const [view, setView] = useState<"map" | "list">("list");
  const [stateFilter, setStateFilter] = useState<OrderStateFilter>("ALL");
  const [panel, setPanel] = useState<"none" | "filter" | "zone">("none");
  const now = useNow();

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return campusTasks.filter((t) => {
      /* 状态筛选 —— 已完成 / 进行中 / 未接单 / 超时 */
      if (!matchesStateFilter(orderStateOfTask(t, now), stateFilter)) return false;
      if (zone && t.zone !== zone) return false;
      if (minReward > 0 && t.reward < minReward) return false;
      if (cat !== "全部" && !t.items.some((i) => i.category === cat)) return false;
      if (s) {
        const from = getLocation(t.pickupId)?.name ?? "";
        const to = getLocation(t.deliveryId)?.name ?? "";
        const hit =
          t.title.toLowerCase().includes(s) ||
          t.items.some((i) => i.name.toLowerCase().includes(s)) ||
          from.toLowerCase().includes(s) ||
          to.toLowerCase().includes(s);
        if (!hit) return false;
      }
      return true;
    }).sort((a, b) => b.reward - a.reward);
  }, [backendVersion, campusTasks, cat, zone, minReward, q, stateFilter, now]);

  const clearFilters = () => {
    setZone(null);
    setCat("全部");
    setMinReward(0);
    setQ("");
    setStateFilter("ALL");
  };

  const hasFilter =
    !!zone || cat !== "全部" || minReward > 0 || !!q || stateFilter !== "ALL";

  /* 分页加载：筛选条件变化时自动回到第一页 */
  const paged = useLoadMore(filtered, `${campus}|${cat}|${zone}|${minReward}|${q}|${stateFilter}`);

  return (
    <>
      {/* ============ 顶部：搜索栏 + 视图切换 ============ */}
      <div className="sticky top-0 z-25 bg-[#f6f6f6] pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto max-w-[520px] px-3 pt-3">
          <div className="flex items-center gap-2">
            <label className="m-search flex-1">
              <ISearch />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="搜索物品或取送地点"
                aria-label="搜索委托"
                enterKeyHint="search"
              />
            </label>
            {/* 筛选面板 */}
            <button
              type="button"
              onClick={() => setPanel(panel === "filter" ? "none" : "filter")}
              className={`flex h-[40px] flex-shrink-0 items-center gap-1 rounded-full border px-3 text-[12.5px] ${
                hasFilter
                  ? "border-[#ae112a] bg-[#f9eaed] text-[#ae112a]"
                  : "border-[#e5e5e5] bg-white text-[#555]"
              }`}
            >
              <IFilter size={14} />
              筛选
            </button>
            {/* 地图 / 列表 切换 */}
            <button
              type="button"
              onClick={() => setView((v) => (v === "list" ? "map" : "list"))}
              className={`flex h-[40px] flex-shrink-0 items-center gap-1 rounded-full border px-3 text-[12.5px] ${
                view === "map"
                  ? "border-[#ae112a] bg-[#ae112a] text-white"
                  : "border-[#e5e5e5] bg-white text-[#555]"
              }`}
            >
              <IMapPin size={14} />
              {view === "list" ? "地图" : "列表"}
            </button>
          </div>

          {/* 状态筛选 chips —— 红色选中态 */}
          <div className="mt-2.5 flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {ORDER_STATE_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                data-on={stateFilter === f.key ? "1" : "0"}
                className="m-chip"
                onClick={() => setStateFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2 pb-0.5">
            <CampusSwitcher variant="mobile" compact onChange={() => setZone(null)} />
          </div>
        </div>
      </div>

      {/* ============ 筛选面板 ============ */}
      {panel === "filter" && (
        <div className="mx-auto max-w-[520px] px-3 pt-2.5">
          <div className="m-card m-card-pad">
            {/* 物品分类 */}
            <div className="m-label">物品分类</div>
            <div className="flex flex-wrap gap-2">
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

            {/* 报酬 */}
            <div className="m-label mt-3.5">报酬</div>
            <div className="flex flex-wrap gap-2">
              {REWARD_STEPS.map((v) => (
                <button
                  key={v}
                  type="button"
                  data-on={minReward === v ? "1" : "0"}
                  className="m-chip"
                  onClick={() => setMinReward(v)}
                >
                  {v === 0 ? "不限" : `¥${v}+`}
                </button>
              ))}
            </div>

            {/* 区域 */}
            <div className="m-label mt-3.5">区域</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-on={zone === null ? "1" : "0"}
                className="m-chip"
                onClick={() => setZone(null)}
              >
                全部区域
              </button>
              {campusZones.map((z) => (
                <button
                  key={z.key}
                  type="button"
                  data-on={zone === z.key ? "1" : "0"}
                  className="m-chip"
                  onClick={() => setZone(zone === z.key ? null : z.key)}
                >
                  {z.name}
                  <span className="ml-1 opacity-60">
                    {campusTasks.filter((t) => t.zone === z.key && t.status !== "COMPLETED").length}
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-4 flex gap-2 border-t border-[#eee] pt-3">
              <button
                type="button"
                onClick={clearFilters}
                className="m-btn m-btn-ghost flex-1 !min-h-[40px] !text-[13.5px]"
              >
                重置
              </button>
              <button
                type="button"
                onClick={() => setPanel("none")}
                className="m-btn m-btn-red flex-[2] !min-h-[40px] !text-[13.5px]"
              >
                查看 {filtered.length} 单
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ 结果计数 ============ */}
      <div className="mx-auto max-w-[520px] px-4 py-2.5 text-[12px] text-[#999]">
        共 {filtered.length} 单
        {hasFilter && (
          <button
            type="button"
            onClick={clearFilters}
            className="ml-2 inline-flex min-h-[28px] items-center text-[#ae112a] underline underline-offset-2"
          >
            清除筛选
          </button>
        )}
      </div>

      {/* ============ 地图视图（纯净模式：无图注无图例） ============ */}
      {view === "map" && (
        <div className="mx-auto max-w-[520px] px-3">
          <div className="overflow-hidden rounded-[14px] border border-[#eee] bg-white">
            {/* 与矢量图 viewBox 1000×700 同比例，避免留白 */}
            <div className="aspect-[1000/700] w-full">
              <CampusMap
                showBubbles
                interactive
                plain
                touch
                mini
                campus={campus}
                onBubbleClick={(z) => setZone(zone === z ? null : z)}
                highlightZone={zone}
              />
            </div>
          </div>
          <div className="px-1 py-2 text-[11.5px] text-[#aaa]">
            气泡大小表示该区域待接单量，点击气泡可筛选该区域。
          </div>
        </div>
      )}

      {/* ============ 列表 ============ */}
      <div className="mx-auto max-w-[520px]">
        {filtered.length === 0 ? (
          <div className="m-empty">
            <div className="m-empty-title">这一片暂时没有单子</div>
            <div className="m-empty-sub">
              {campus === "tongzhou"
                ? "通州校区已经接入地图，暂时还没有委托。可以从发布页发布第一单。"
                : "换个区域或者放宽报酬条件试试。气泡越大，说明那一带现在越缺人手。"}
            </div>
            <button type="button" onClick={clearFilters} className="m-btn m-btn-red-soft">
              清除筛选
            </button>
          </div>
        ) : (
          <>
            {paged.visible.map((t) => (
              <TaskRow key={t.id} task={t} state={orderStateOfTask(t, now)} />
            ))}
            <LoadMore
              shown={paged.shown}
              total={paged.total}
              onMore={paged.loadMore}
              onAll={paged.loadAll}
            />
          </>
        )}
      </div>

      <div className="h-4" />
    </>
  );
}

function TaskRow({ task, state }: { task: RelayTask; state: OrderState }) {
  const from = getLocation(task.pickupId);
  const to = getLocation(task.deliveryId);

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
            <span className="truncate">取 {from?.name ?? "—"}</span>
            <span className="flex-shrink-0 text-[#c9c9c9]">·</span>
            <span className="truncate">送 {to?.name ?? "—"}</span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {task.items.map((it) => (
              <span key={it.id} className="m-tag m-tag-gray">
                {it.name}
                {it.count > 1 ? ` ×${it.count}` : ""}
              </span>
            ))}
            {task.items
              .flatMap((i) => i.tags)
              .slice(0, 2)
              .map((tg, ti) => (
                /* 同一件物品可能带重复标签，所以 key 要带上序号 */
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
