"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useCurrentAccount } from "@/lib/use-current-account";
import { useLiveOps } from "@/lib/live-ops";
import { LoadMore } from "@/components/LoadMore";
import { useLoadMore } from "@/lib/use-load-more";
import { useNow } from "@/lib/use-now";
import {
  baseEarningsOf,
  baseScoreOf,
  baseStatsOf,
  getStudent,
  getTask,
  tasksOf,
  END_TYPE_LABEL,
  orderStateOf,
  matchesStateFilter,
  ORDER_STATE_FILTERS,
  ORDER_STATE_LABEL,
  REVIEW_CREDIT_DELTA,
  RATING_TEXT,
  type OrderStateFilter,
} from "@/lib/campus";
import { MSection, MEmpty } from "../shell";
import { CampusTag } from "@/components/CampusTag";
import { IBack } from "../icons";

/* ============================================================
   手机端「我的」子页面
   收益 / 信誉 / 资料 / 我的委托 / 我接的单
   ============================================================ */

/**
 * 当前登录者参与业务使用的主码。
 *
 * 管理员在 Student 表中有一一对应的学生账户（Administrator.student_id），
 * 所以登录管理员时同样能拿到主码，拥有累计接单报酬、信誉，
 * 可以发布委托和接单 —— 管理员只是额外多了申诉审理权限。
 */
function useStudentId(): string | null {
  const account = useCurrentAccount();
  return account?.studentId ?? null;
}

/**
 * 当前登录者的 Student 记录。
 * 本地注册的用户不在数据库快照里，所以用 useCurrentAccount 里的
 * 合成记录（getStudent 找不到时用会话兜底）。
 */
function useMe() {
  const account = useCurrentAccount();
  const sid = account?.studentId ?? null;
  const me = sid ? getStudent(sid) : undefined;
  return me ?? account?.student ?? undefined;
}

/* ---------- 收益 ---------- */

export function MobileWallet() {
  const router = useRouter();
  const me = useMe();
  const { earningsDeltaOf, creditDeltaOf, liveStatsOf } = useLiveOps();

  if (!me) {
    return (
      <div className="m-shell">
        <MEmpty
          title="请先登录"
          sub="登录后可以查看累计接单报酬、信誉分与接单记录。"
          action={
            <Link href="/mobile/login" className="m-btn m-btn-red">
              去登录
            </Link>
          }
        />
      </div>
    );
  }

  /* 累计接单报酬 = 数据库快照中已完成结算的报酬 + 本次演示新增的 */
  const earnings = baseEarningsOf(me.id) + earningsDeltaOf(me.id);
  const score = baseScoreOf(me.id) + creditDeltaOf(me.id);

  /* 接单统计：接过多少单 / 成功完成多少单 */
  const baseStats = baseStatsOf(me.id);
  const liveStats = liveStatsOf(me.id);
  const acceptedCount = baseStats.acceptedCount + liveStats.acceptedCount;
  const completedCount = baseStats.completedCount + liveStats.completedCount;

  return (
    <div className="m-shell">
      <Header title="我的收益" onBack={() => router.back()} />
      <div className="mx-auto max-w-[520px]">
        {/* 收益卡 */}
        <div className="m-hero px-4 pb-8 pt-4">
          <div className="mx-auto max-w-[520px]">
            <div className="text-[12px] text-white/75">累计接单报酬</div>
            <div className="mt-1 text-[34px] font-bold leading-none text-white">
              <span className="text-[19px]">¥</span>
              {earnings}
            </div>
            <div className="mt-1.5 text-[11.5px] text-white/65">
              累计因为接单赚过的钱，只增不减
            </div>
            <div className="mt-4 flex gap-6">
              <div>
                <div className="text-[11.5px] text-white/70">接单</div>
                <div className="mt-0.5 text-[17px] font-semibold text-white">
                  {acceptedCount}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-white/70">成功完成</div>
                <div className="mt-0.5 text-[17px] font-semibold text-white">
                  {completedCount}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-white/70">信誉分</div>
                <div className="mt-0.5 text-[17px] font-semibold text-white">{score}</div>
              </div>
            </div>
          </div>
        </div>

        <MSection title="收益规则">
          <div className="px-4 py-3 text-[12px] leading-relaxed text-[#777]">
            <p>· 报酬不是账户余额 —— 它表示「一共因为接单赚过多少钱」。</p>
            <p>· 平台不代收报酬 —— 双方自行协商并线下结算，平台只统计并展示。</p>
            <p>· 只有发布人确认收货、双方确认完成的委托才计入累计接单报酬。</p>
            <p>· 这个数字只会增加，不会因为发布委托或花钱而减少。</p>
            <p>· 发布人临时追加的报酬，结算时一并计入。</p>
          </div>
        </MSection>

        <MSection title="发布与接单">
          <div className="px-4 py-1">
            <KV k="发布委托" v={`${me.publishedCount} 单`} />
            <KV k="接单" v={`${acceptedCount} 单`} />
            <KV k="成功完成" v={`${completedCount} 单`} />
            <KV k="注册时间" v={me.registeredAt} />
          </div>
        </MSection>

        <div className="px-4 py-3 text-center text-[11px] text-[#bbb]">
          Total Earnings · 只统计双方确认收到的委托
        </div>
      </div>
    </div>
  );
}

/* ---------- 信誉 ---------- */

export function MobileCredit() {
  const sid = useStudentId();
  const router = useRouter();
  const { acceptancesOfStudent, creditDeltaOf, reviewsOfStudent } = useLiveOps();
  const me = useMe();

  const score = baseScoreOf(sid ?? "") + creditDeltaOf(sid ?? "");
  const accs = sid ? acceptancesOfStudent(sid) : [];
  const rows = accs
    .map((a) => {
      const delta =
        a.endType === "COMPLETED"
          ? 2
          : a.endType === "AGENT_WITHDRAW" || a.endType === "TIMEOUT"
            ? -5
            : 0;
      return { a, delta };
    })
    .sort((x, y) =>
      (y.a.endedAt || y.a.acceptedAt).localeCompare(x.a.endedAt || x.a.acceptedAt),
    );

  /* 我收到的评价（发布人对我的评价） */
  const reviews = sid ? reviewsOfStudent(sid) : [];
  const reviewPaged = useLoadMore(reviews);

  /* 分页加载 */
  const paged = useLoadMore(rows);

  if (!me) {
    return (
      <div className="m-shell">
        <MEmpty
          title="请先登录"
          sub="登录后可以查看信誉分与接单记录。"
          action={
            <Link href="/mobile/login" className="m-btn m-btn-red">
              去登录
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="m-shell">
      <Header title="信誉与评价" onBack={() => router.back()} />
      <div className="mx-auto max-w-[520px]">
        <div className="m-card m-card-pad mt-3 flex items-center gap-4">
          <div className="m-num text-[36px] font-bold leading-none text-[#ae112a]">{score}</div>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-medium">
              {score >= 100 ? "信誉良好" : "信誉需改善"}
            </div>
            <div className="mt-1 text-[11.5px] text-[#999]">
              初始 100 分 · 完成一次委托 +2 · 主动退出 / 超时 −5 · 评价 满意+1 / 不满意−3
            </div>
          </div>
        </div>

        <MSection title="计分规则">
          <div className="px-4 py-3 text-[12px] leading-relaxed text-[#777]">
            <p>· 注册即为 100 分初始分数</p>
            <p>· 完成一次委托 +2（发布人确认收货后生效）</p>
            <p>· 接单人主动退出 / 超时未完成 −5</p>
            <p>· 发布人接单后取消 −5</p>
            <p>· 收到发布人评价：满意 +1 · 一般 0 · 不满意 −3</p>
            <p>· 申诉成立可恢复信誉分，管理员也会根据核实情况调整分数</p>
          </div>
        </MSection>

        <MSection title="接单记录" extra={`${accs.length} 条`}>
          {rows.length === 0 ? (
            <div className="m-empty !py-8">
              <div className="m-empty-sub">暂无接单记录</div>
            </div>
          ) : (
            <>
              {paged.visible.map(({ a, delta }) => (
                <Link key={a.id} href={`/mobile/order/${a.taskId}`} className="m-row">
                  <span className="m-row-main">
                    <span className="m-row-title block">
                      #{a.id}
                      <span className="ml-2 font-normal text-[12px] text-[#999]">
                        {a.endType ? END_TYPE_LABEL[a.endType] : "进行中"}
                      </span>
                    </span>
                    <span className="m-row-sub block">
                      {a.acceptedAt}
                      {a.endReason ? ` · ${a.endReason}` : ""}
                    </span>
                  </span>
                  {delta !== 0 && (
                    <span className={`m-tag ${delta > 0 ? "m-tag-green" : "m-tag-red"}`}>
                      {delta > 0 ? `+${delta}` : delta}
                    </span>
                  )}
                </Link>
              ))}
            </>
          )}
          {rows.length > 0 && (
            <LoadMore
              shown={paged.shown}
              total={paged.total}
              onMore={paged.loadMore}
              onAll={paged.loadAll}
            />
          )}
        </MSection>

        {/* 我收到的评价 —— 发布人对我的评价 */}
        <MSection title="我收到的评价" extra={`${reviews.length} 条`}>
          {reviews.length === 0 ? (
            <div className="m-empty !py-8">
              <div className="m-empty-sub">还没有收到评价</div>
            </div>
          ) : (
            <>
              {reviewPaged.visible.map((r) => {
                const t = getTask(r.taskId);
                const delta = REVIEW_CREDIT_DELTA[r.rating];
                return (
                  <Link key={`${r.taskId}-${r.id}`} href={`/mobile/order/${r.taskId}`} className="m-row">
                    <span className="m-row-main">
                      <span className="m-row-title block truncate">
                        {t?.title ?? `委托 #${r.taskId}`}
                      </span>
                      <span className="m-row-sub block">
                        {RATING_TEXT[r.rating]} · {r.createdAt}
                      </span>
                      {r.content && (
                        <span className="mt-0.5 block text-[11.5px] leading-relaxed text-[#999]">
                          {r.content}
                        </span>
                      )}
                    </span>
                    {delta !== 0 && (
                      <span className={`m-tag ${delta > 0 ? "m-tag-green" : "m-tag-red"}`}>
                        {delta > 0 ? `+${delta}` : delta}
                      </span>
                    )}
                  </Link>
                );
              })}
            </>
          )}
          {reviews.length > 0 && (
            <LoadMore
              shown={reviewPaged.shown}
              total={reviewPaged.total}
              onMore={reviewPaged.loadMore}
              onAll={reviewPaged.loadAll}
            />
          )}
        </MSection>
      </div>
    </div>
  );
}

/* ---------- 资料 ---------- */

export function MobileProfile() {
  const router = useRouter();
  const me = useMe();

  if (!me) {
    return (
      <div className="m-shell">
        <MEmpty
          title="请先登录"
          sub="登录后可以查看个人资料。"
          action={
            <Link href="/mobile/login" className="m-btn m-btn-red">
              去登录
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="m-shell">
      <Header title="个人资料" onBack={() => router.back()} />
      <div className="mx-auto max-w-[520px]">
        <MSection title="账户资料">
          <div className="px-4 py-1">
            <KV k="学号" v={me.id} />
            <KV k="用户名" v={me.name} />
            <KV k="注册时间" v={me.registeredAt} />
            <KV k="账户状态" v={me.status} />
            <KV k="信誉分" v={String(baseScoreOf(me.id))} />
          </div>
        </MSection>
      </div>
    </div>
  );
}

/* ---------- 我发布的委托 ---------- */

export function MobilePublished() {
  const sid = useStudentId();
  const router = useRouter();
  const me = useMe();
  const now = useNow();
  const published = sid ? tasksOf(sid) : [];
  const [stateFilter, setStateFilter] = useState<OrderStateFilter>("ALL");
  const { acceptanceOf, effectiveEndTypeOf } = useLiveOps();

  /* 状态筛选 —— 全部 / 未接单 / 进行中 / 已完成 / 超时 */
  const filtered = useMemo(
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

  /* 分页加载 */
  const paged = useLoadMore(filtered, stateFilter);

  if (!me) {
    return (
      <div className="m-shell">
        <MEmpty
          title="请先登录"
          sub="登录后可以查看你发布的委托。"
          action={
            <Link href="/mobile/login" className="m-btn m-btn-red">
              去登录
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="m-shell">
      <Header title="我发布的委托" onBack={() => router.back()} />
      <div className="mx-auto max-w-[520px]">
        {/* 状态筛选 */}
        <div className="m-chips !border-b-0 !bg-transparent !px-0 !pt-3">
          {ORDER_STATE_FILTERS.map((f) => (
            <button
              key={f.key}
              data-on={stateFilter === f.key ? "1" : "0"}
              className="m-chip"
              onClick={() => setStateFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <MSection extra={`${filtered.length} 单`}>
          {filtered.length === 0 ? (
            <div className="m-empty !py-8">
              <div className="m-empty-sub">
                {published.length === 0 ? "暂无发布记录" : "该状态下没有委托"}
              </div>
            </div>
          ) : (
            filtered.map((t) => {
              const acc = acceptanceOf(t.id);
              const endType = acc ? effectiveEndTypeOf(t.id, acc.endType ?? "") : "";
              const state = orderStateOf(t, {
                accepted: !!acc && !endType,
                endedType: endType,
                pickedUp: !!acc?.pickedUpAt,
                now,
              });
              return (
                <Link key={t.id} href={`/mobile/order/${t.id}`} className="m-row">
                  <span className="m-row-main">
                    <span className="m-row-title block truncate">{t.title}</span>
                    <span className="m-row-sub block">
                      {t.code} · {ORDER_STATE_LABEL[state]} <CampusTag mini campus={t.campus} className="ml-1" />
                    </span>
                  </span>
                  <span className="m-task-price !text-[16px]">
                    <small>¥</small>
                    {t.reward}
                  </span>
                </Link>
              );
            })
          )}
          {filtered.length > 0 && (
            <LoadMore
              shown={paged.shown}
              total={paged.total}
              onMore={paged.loadMore}
              onAll={paged.loadAll}
            />
          )}
        </MSection>
      </div>
    </div>
  );
}

/* ---------- 我接的单 ---------- */

export function MobileAccepted() {
  const sid = useStudentId();
  const router = useRouter();
  const { acceptancesOfStudent, effectiveEndTypeOf } = useLiveOps();
  const now = useNow();
  const [stateFilter, setStateFilter] = useState<OrderStateFilter>("ALL");
  const accs = sid ? acceptancesOfStudent(sid) : [];

  const sorted = [...accs].sort((a, b) =>
    (b.endedAt || b.acceptedAt).localeCompare(a.endedAt || a.acceptedAt),
  );

  /* 状态筛选 —— 完成 / 进行中 / 超时 */
  const filtered = useMemo(
    () =>
      sorted.filter((a) => {
        const t = getTask(a.taskId);
        if (!t) return true;
        const state = orderStateOf(t, {
          accepted: !effectiveEndTypeOf(a.taskId, a.endType ?? ""),
          endedType: effectiveEndTypeOf(a.taskId, a.endType ?? ""),
          pickedUp: !!a.pickedUpAt,
          now,
        });
        return matchesStateFilter(state, stateFilter);
      }),
    [sorted, stateFilter, now, effectiveEndTypeOf],
  );

  /* 分页加载 */
  const paged = useLoadMore(filtered, stateFilter);

  if (!sid) {
    return (
      <div className="m-shell">
        <MEmpty
          title="请先登录"
          sub="登录后可以查看你接的单子。"
          action={
            <Link href="/mobile/login" className="m-btn m-btn-red">
              去登录
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="m-shell">
      <Header title="我接的单" onBack={() => router.back()} />
      <div className="mx-auto max-w-[520px]">
        {/* 状态筛选 */}
        <div className="m-chips !border-b-0 !bg-transparent !px-0 !pt-3">
          {ORDER_STATE_FILTERS.map((f) => (
            <button
              key={f.key}
              data-on={stateFilter === f.key ? "1" : "0"}
              className="m-chip"
              onClick={() => setStateFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <MSection extra={`${filtered.length} 单`}>
          {filtered.length === 0 ? (
            <div className="m-empty !py-8">
              <div className="m-empty-sub">
                {accs.length === 0 ? "还没有接单记录" : "该状态下没有单子"}
              </div>
              {accs.length === 0 && (
                <Link href="/mobile/hall" className="m-btn m-btn-red-soft mt-4">
                  去接单大厅
                </Link>
              )}
            </div>
          ) : (
            paged.visible.map((a) => {
              const t = getTask(a.taskId);
              const endType = effectiveEndTypeOf(a.taskId, a.endType ?? "");
              return (
                <Link key={a.id} href={`/mobile/order/${a.taskId}`} className="m-row">
                  <span className="m-row-main">
                    <span className="m-row-title block truncate">
                      {t?.title ?? `委托 #${a.taskId}`}
                    </span>
                    <span className="m-row-sub block">
                      {endType ? END_TYPE_LABEL[endType] : "进行中"} · {a.acceptedAt}
                    </span>
                  </span>
                  <span className="m-task-price !text-[16px]">
                    <small>¥</small>
                    {t?.reward ?? 0}
                  </span>
                </Link>
              );
            })
          )}
          {filtered.length > 0 && (
            <LoadMore
              shown={paged.shown}
              total={paged.total}
              onMore={paged.loadMore}
              onAll={paged.loadAll}
            />
          )}
        </MSection>
      </div>
    </div>
  );
}

/* ---------- 共用 ---------- */

export function Header({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <header className="m-topbar">
      <div className="m-topbar-in">
        <button type="button" onClick={onBack} className="m-icon-btn" aria-label="返回">
          <IBack />
        </button>
        <div className="m-topbar-title">{title}</div>
      </div>
    </header>
  );
}

export function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[#f2f2f2] py-2.5 last:border-0">
      <span className="shrink-0 text-[12.5px] text-[#999]">{k}</span>
      <span className="text-right text-[13px] text-[#444]">{v}</span>
    </div>
  );
}
