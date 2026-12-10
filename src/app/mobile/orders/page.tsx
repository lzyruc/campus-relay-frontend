"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useSession } from "@/lib/auth";
import { useCurrentAccount } from "@/lib/use-current-account";
import { useLiveOps } from "@/lib/live-ops";
import { useNow } from "@/lib/use-now";
import { CampusTag } from "@/components/CampusTag";
import { LoadMore } from "@/components/LoadMore";
import { useLoadMore } from "@/lib/use-load-more";
import {
  getLocation,
  getTask,
  tasksOf,
  orderStateOf,
  orderStateMobileTone,
  matchesStateFilter,
  ORDER_STATE_FILTERS,
  ORDER_STATE_LABEL,
  type OrderStateFilter,
  type RelayTask,
  type Acceptance,
  type EndType,
} from "@/lib/campus";
import { IOrderList, IClock, IMapPin } from "../icons";

/* ============================================================
   手机端「订单」Tab
   上半部分段：我发布的 / 我接到的
   下半部分状态筛选：全部 / 未接单 / 进行中 / 已完成 / 超时
   数据来源与桌面端完全一致，只是重排信息层级。
   ============================================================ */

const TABS = [
  { key: "published", label: "我发布的" },
  { key: "accepted", label: "我接到的" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default function MobileOrders() {
  const { user } = useSession();
  const account = useCurrentAccount();
  const { acceptanceOf, acceptancesOfStudent, effectiveEndTypeOf } = useLiveOps();
  const now = useNow();

  const sid = account?.studentId ?? null;
  const [tab, setTab] = useState<TabKey>("published");
  const [stateFilter, setStateFilter] = useState<OrderStateFilter>("ALL");

  /* ---------- 我发布的 ---------- */
  const published = useMemo(() => (sid ? tasksOf(sid) : []), [sid]);

  const publishedFiltered = useMemo(
    () =>
      published.filter((t) => {
        const acc = acceptanceOf(t.id);
        const endType = acc ? effectiveEndTypeOf(t.id, acc.endType ?? "") : "";
        const state = orderStateOf(t, {
          accepted: !!acc && !endType,
          endedType: endType,
          pickedUp: !!acc?.pickedUpAt,
          now,
        });
        return matchesStateFilter(state, stateFilter);
      }),
    [published, stateFilter, now, acceptanceOf, effectiveEndTypeOf],
  );

  /* ---------- 我接到的 ---------- */
  const accepted = useMemo(
    () => (sid ? acceptancesOfStudent(sid) : []),
    [sid, acceptancesOfStudent],
  );

  const acceptedSorted = useMemo(
    () =>
      [...accepted].sort((a, b) =>
        (b.endedAt || b.acceptedAt).localeCompare(a.endedAt || a.acceptedAt),
      ),
    [accepted],
  );

  const acceptedFiltered = useMemo(
    () =>
      acceptedSorted.filter((a) => {
        const t = getTask(a.taskId);
        if (!t) return stateFilter === "ALL";
        const endType = effectiveEndTypeOf(a.taskId, a.endType ?? "");
        const state = orderStateOf(t, { accepted: !endType, endedType: endType, pickedUp: !!a.pickedUpAt, now });
        return matchesStateFilter(state, stateFilter);
      }),
    [acceptedSorted, stateFilter, now, effectiveEndTypeOf],
  );

  const paged = useLoadMore<RelayTask | Acceptance>(
    tab === "published" ? publishedFiltered : acceptedFiltered,
    `${tab}|${stateFilter}`,
  );

  if (!user || !sid) {
    return (
      <>
        <div className="m-hero pb-6">
          <div className="mx-auto max-w-[520px] px-4 pt-4">
            <div className="text-[17px] font-semibold text-white">订单</div>
          </div>
        </div>
        <div className="mx-auto max-w-[520px] px-3">
          <div className="m-card m-card-pad mt-3 flex flex-col items-center py-8 text-center">
            <span className="flex h-[56px] w-[56px] items-center justify-center rounded-full bg-[#f9eaed] text-[#ae112a]">
              <IOrderList size={26} />
            </span>
            <div className="mt-4 text-[15px] font-semibold text-[#242424]">登录后查看订单</div>
            <div className="mt-1.5 text-[12.5px] leading-relaxed text-[#888]">
              你发布的委托和你接到的单子都会汇总到这里。
            </div>
            <Link href="/mobile/login" className="m-btn m-btn-red mt-5 !px-8">
              去登录
            </Link>
          </div>
        </div>
      </>
    );
  }

  const list = tab === "published" ? publishedFiltered : acceptedFiltered;

  return (
    <>
      {/* ============ 顶部 ============ */}
      <div className="m-hero pb-14">
        <div className="mx-auto max-w-[520px] px-4 pt-4">
          <div className="text-[17px] font-semibold text-white">订单</div>
          <div className="mt-1 text-[11.5px] text-white/70">
            {tab === "published"
              ? `我发布的委托 · 共 ${published.length} 单`
              : `我接到的单子 · 共 ${accepted.length} 单`}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[520px]">
        {/* ---- 分段切换 ---- */}
        <div className="-mt-9 px-3">
          <div className="m-switch">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                data-on={tab === t.key ? "1" : "0"}
                onClick={() => setTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* ---- 状态筛选 ---- */}
        <div className="m-chips !mt-3 !border-b !bg-transparent">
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

        {/* ---- 列表 ---- */}
        {list.length === 0 ? (
          <div className="m-empty">
            <div className="m-empty-title">
              {tab === "published" ? "还没有发布记录" : "还没有接单记录"}
            </div>
            <div className="m-empty-sub">
              {tab === "published"
                ? "在首页选好取送地点，一键发布第一条委托。"
                : "去「接任务」看看附近有哪些顺路的单子。"}
            </div>
            <Link
              href={tab === "published" ? "/mobile" : "/mobile/hall"}
              className="m-btn m-btn-red mt-5 !px-8"
            >
              {tab === "published" ? "去发任务" : "去接任务"}
            </Link>
          </div>
        ) : (
          <>
            {tab === "published"
              ? paged.visible.map((t) => (
                  <PublishedRow
                    key={t.id}
                    task={t as RelayTask}
                    now={now}
                    acceptanceOf={acceptanceOf}
                    effectiveEndTypeOf={effectiveEndTypeOf}
                  />
                ))
              : paged.visible.map((a) => (
                  <AcceptedRow
                    key={a.id}
                    acc={a as Acceptance}
                    now={now}
                    effectiveEndTypeOf={effectiveEndTypeOf}
                  />
                ))}
            <LoadMore
              shown={paged.shown}
              total={paged.total}
              onMore={paged.loadMore}
              onAll={paged.loadAll}
            />
          </>
        )}

        <div className="h-4" />
      </div>
    </>
  );
}

/* ---------- 我发布的：单条 ---------- */

function PublishedRow({
  task,
  now,
  acceptanceOf,
  effectiveEndTypeOf,
}: {
  task: RelayTask;
  now: Date | null;
  acceptanceOf: (id: number) => { endType?: EndType | ""; pickedUpAt?: string } | null;
  effectiveEndTypeOf: (id: number, t?: EndType | "") => EndType | "";
}) {
  const acc = acceptanceOf(task.id);
  const endType = acc ? effectiveEndTypeOf(task.id, acc.endType ?? "") : "";
  const state = orderStateOf(task, { accepted: !!acc && !endType, endedType: endType, pickedUp: !!acc?.pickedUpAt, now });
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
            <CampusTag mini campus={task?.campus} />
          </div>
          <div className="m-task-route">
            <IMapPin size={12} className="flex-shrink-0 text-[#ae112a]" />
            <span className="truncate">{from?.name ?? "—"}</span>
            <span className="flex-shrink-0 text-[#c9c9c9]">→</span>
            <span className="truncate">{to?.name ?? "—"}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-[11.5px] text-[#aaa]">
            <IClock size={12} />
            截止 {task.deadline}
            <span className="mx-0.5">·</span>
            {task.code}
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

/* ---------- 我接到的：单条 ---------- */

function AcceptedRow({
  acc,
  now,
  effectiveEndTypeOf,
}: {
  acc: Acceptance;
  now: Date | null;
  effectiveEndTypeOf: (id: number, t?: EndType | "") => EndType | "";
}) {
  const task = getTask(acc.taskId);
  const endType = effectiveEndTypeOf(acc.taskId, acc.endType ?? "");
  const state = task
    ? orderStateOf(task, { accepted: !endType, endedType: endType, pickedUp: !!acc.pickedUpAt, now })
    : "UNACCEPTED";
  const from = task ? getLocation(task.pickupId) : undefined;
  const to = task ? getLocation(task.deliveryId) : undefined;

  return (
    <Link href={`/mobile/order/${acc.taskId}`} className="m-task">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[14.5px] font-medium leading-snug">
              {task?.title ?? `委托 #${acc.taskId}`}
            </span>
            <span className={`m-tag !px-1.5 !py-0 ${orderStateMobileTone(state)}`}>
              {ORDER_STATE_LABEL[state]}
            </span>
            <CampusTag mini campus={task?.campus} />
          </div>
          <div className="m-task-route">
            <IMapPin size={12} className="flex-shrink-0 text-[#ae112a]" />
            <span className="truncate">{from?.name ?? "—"}</span>
            <span className="flex-shrink-0 text-[#c9c9c9]">→</span>
            <span className="truncate">{to?.name ?? "—"}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-[11.5px] text-[#aaa]">
            <IClock size={12} />
            接单于 {acc.acceptedAt}
          </div>
        </div>
        <div className="flex-shrink-0 text-right">
          <div className="m-task-price">
            <small>¥</small>
            {task?.reward ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-[#aaa]">线下结算</div>
        </div>
      </div>
    </Link>
  );
}
