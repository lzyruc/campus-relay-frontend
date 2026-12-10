"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { Tag, Stamp, Reveal, StatCell, SectionNum } from "@/components/ui";
import { LoadMore } from "@/components/LoadMore";
import { useLoadMore } from "@/lib/use-load-more";
import { useCurrentAccount, type CurrentAccount } from "@/lib/use-current-account";
import { useNow } from "@/lib/use-now";
import { useSession } from "@/lib/auth";
import { useLiveOps } from "@/lib/live-ops";
import { AccountClosePanel } from "@/components/AccountClosePanel";
import { CampusTag } from "@/components/CampusTag";
import {
  baseEarningsOf,
  baseScoreOf,
  baseStatsOf,
  getTask,
  tasksOf,
  END_TYPE_LABEL,
  orderStateOf,
  orderStateTone,
  ORDER_STATE_LABEL,
  ORDER_STATE_FILTERS,
  matchesStateFilter,
  REVIEW_CREDIT_DELTA,
  RATING_TEXT,
  type OrderStateFilter,
  type Student,
} from "@/lib/campus";

/* ============================================================
   我的账户 —— 真实 CurrencyLedger / CreditLedger 投影
   ============================================================ */

const TABS = [
  { key: "wallet", label: "收益", en: "Earnings" },
  { key: "credit", label: "信誉", en: "Credit" },
  { key: "profile", label: "资料", en: "Profile" },
] as const;

export function Account() {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("wallet");
  const account = useCurrentAccount();
  const { user } = useSession();
  /* Hook 必须在任何提前 return 之前调用 */
  const { earningsDeltaOf, creditDeltaOf, liveStatsOf } = useLiveOps();

  /* 未登录 */
  if (!user) {
    return (
      <main className="min-h-svh bg-paper pt-16">
        <Nav />
        <div className="mx-auto max-w-[900px] px-5 py-24 text-center">
          <Stamp text="401" color="var(--color-ink-3)" />
          <p className="mt-6 font-display text-2xl">请先登录后查看账户</p>
          <p className="mt-3 font-sans text-[13px] leading-relaxed text-ink-3">
            登录后可以看到自己的累计接单报酬、信誉分与接单记录。
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/login?next=/account"
              className="inline-flex min-h-[46px] items-center justify-center bg-ink px-6 py-3 font-sans text-[13px] text-paper"
            >
              去登录
            </Link>
            <Link
              href="/register?next=/account"
              className="inline-flex min-h-[46px] items-center justify-center border border-ink/25 px-6 py-3 font-sans text-[13px] text-ink-3"
            >
              注册账号
            </Link>
          </div>
        </div>
      </main>
    );
  }

  /* 本地注册的用户：没有数据库快照记录 */
  if (!account?.student) {
    return <LocalStudentView account={account} />;
  }

  const me = account.student;
  const isAdmin = account.role === "admin";

  /* 累计接单报酬 = 数据库快照中已完成结算的报酬 + 本次演示新增的 */
  const earnings = baseEarningsOf(me.id) + earningsDeltaOf(me.id);
  /* 信誉分 = 基线 100 + 数据库快照流水 + 履约增量 + 管理员手动调整 */
  const effectiveScore = baseScoreOf(me.id) + creditDeltaOf(me.id);

  /* 接单统计：接过多少单 / 成功完成多少单 */
  const baseStats = baseStatsOf(me.id);
  const liveStats = liveStatsOf(me.id);
  const acceptedCount = baseStats.acceptedCount + liveStats.acceptedCount;
  const completedCount = baseStats.completedCount + liveStats.completedCount;

  return (
    <main className="min-h-svh bg-paper pt-16">
      <Nav />
      <div className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6 sm:gap-6">
            <div>
              <SectionNum n="05" label="我的账户" en="My Account" />
              <h1 className="mt-4 font-display text-[clamp(26px,7vw,56px)] leading-none">
                {me.name}
                <span className="ml-2 font-mono-ui text-[12px] tracking-[0.1em] text-ink-3 sm:ml-4 sm:text-[13px] sm:tracking-[0.2em]">
                  {me.id}
                </span>
              </h1>
              {isAdmin && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 bg-brick px-2.5 py-1 font-mono-ui text-[10px] uppercase tracking-[0.14em] text-paper">
                    管理员
                  </span>
                  <span className="font-sans text-[12px] text-ink-3">
                    你和普通用户一样参与发布与接单，另外还负责审理申诉
                  </span>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-3 sm:gap-8">
              <StatCell label="累计接单报酬" value={`¥${earnings}`} tone="forest" sub="只增不减" />
              <StatCell label="接单" value={`${acceptedCount} 单`} tone="mustard" sub="接过" />
              <StatCell label="完成" value={`${completedCount} 单`} tone="forest" sub="成功" />
              <StatCell
                label="Credit 信誉"
                value={effectiveScore}
                tone={effectiveScore >= 100 ? "forest" : "brick"}
                sub={effectiveScore >= 100 ? "良好" : "需改善"}
              />
            </div>
          </div>
        </Reveal>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div className="no-scrollbar -mx-5 flex gap-1 overflow-x-auto border-b border-line px-5 sm:mx-0 sm:px-0">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`relative shrink-0 px-3 py-3 font-sans text-[14px] transition-colors sm:px-5 ${
                  tab === t.key ? "text-ink" : "text-ink-3 hover:text-ink"
                }`}
              >
                {t.label}
                <span className="ml-2 hidden font-mono-ui text-[9px] uppercase tracking-[0.2em] opacity-50 sm:inline">
                  {t.en}
                </span>
                {tab === t.key && (
                  <motion.span
                    layoutId="acct-underline"
                    className="absolute inset-x-0 -bottom-px h-[2px] bg-brick"
                  />
                )}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {isAdmin && (
              <Link
                href="/admin"
                className="inline-flex min-h-[38px] items-center gap-2 bg-brick px-4 py-2 font-sans text-[12.5px] text-paper transition-colors hover:bg-brick-deep"
              >
                进入管理台
                <span className="font-mono-ui text-[10px] opacity-60">→</span>
              </Link>
            )}
            <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
              User · account_status = {me.status}
            </span>
          </div>
        </div>

        <div className="mt-8">
          {tab === "wallet" && (
            <Wallet
              me={me}
              earnings={earnings}
              score={effectiveScore}
              acceptedCount={acceptedCount}
              completedCount={completedCount}
            />
          )}
          {tab === "credit" && <Credit studentId={me.id} />}
          {tab === "profile" && <Profile me={me} />}
        </div>

        <div className="mt-6">
          <AccountClosePanel />
        </div>
      </div>

      <Footer />
    </main>
  );
}

/* ---------- 收益：累计接单报酬 ---------- */

function Wallet({
  me,
  earnings,
  score,
  acceptedCount,
  completedCount,
}: {
  me: Student;
  earnings: number;
  score: number;
  acceptedCount: number;
  completedCount: number;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="border border-line bg-paper p-4 sm:p-6">
        <h2 className="font-display text-xl">累计接单报酬</h2>
        <p className="mt-1 font-mono-ui text-[11px] text-ink-3">
          Total Earnings · 只统计因为接单完成而赚过的钱，单调递增
        </p>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div className="border border-line bg-paper-2 p-5">
            <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
              累计接单报酬
            </span>
            <div className="mt-2 font-display text-[32px] leading-none text-forest sm:text-[42px]">
              ¥{earnings}
            </div>
            <div className="mt-2 font-mono-ui text-[10px] text-ink-3">
              累计因为接单赚过的钱，不会减少
            </div>
          </div>
          <div className="border border-line bg-paper-2 p-5">
            <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
              信誉分
            </span>
            <div
              className={`mt-2 font-display text-[32px] leading-none sm:text-[42px] ${
                score >= 100 ? "text-forest" : "text-brick"
              }`}
            >
              {score}
            </div>
            <div className="mt-2 font-mono-ui text-[10px] text-ink-3">
              初始 100 分 · 完成一次委托 +2 · 主动退出 / 超时 −5 · 评价 满意+1 / 不满意−3
            </div>
          </div>
        </div>

        {/* 接单统计 */}
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div className="border border-line bg-paper-2 p-5">
            <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
              接单总数
            </span>
            <div className="mt-2 font-display text-[32px] leading-none sm:text-[42px]">
              {acceptedCount}
            </div>
            <div className="mt-2 font-mono-ui text-[10px] text-ink-3">
              接过多少个单（含进行中）
            </div>
          </div>
          <div className="border border-line bg-paper-2 p-5">
            <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
              成功完成
            </span>
            <div className="mt-2 font-display text-[32px] leading-none text-forest sm:text-[42px]">
              {completedCount}
            </div>
            <div className="mt-2 font-mono-ui text-[10px] text-ink-3">
              双方确认收到、真正送到的单数
            </div>
          </div>
        </div>

        <div className="mt-6 border-t border-line pt-5">
          <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
            收益规则
          </span>
          <ul className="mt-3 space-y-2 font-sans text-[13px] leading-relaxed text-ink-3">
            <li>· 报酬不是账户余额 —— 它表示「一共因为接单赚过多少钱」。</li>
            <li>· 平台不代收报酬 —— 双方自行协商并线下结算，平台只统计并展示。</li>
            <li>· 只有发布人确认收货、双方确认完成的委托才计入累计接单报酬。</li>
            <li>· 这个数字只会增加，不会因为发布委托或花钱而减少。</li>
            <li>· 发布人临时追加的报酬，结算时一并计入。</li>
          </ul>
        </div>
      </div>

      <div className="border border-line bg-paper p-4 sm:p-6">
        <h2 className="font-display text-xl">发布 / 接单</h2>
        <div className="mt-4 space-y-3">
          <StatCell label="Published 发布" value={me.publishedCount} />
          <StatCell label="Accepted 接单" value={acceptedCount} tone="forest" />
          <StatCell label="Completed 完成" value={completedCount} tone="mustard" />
        </div>
        <div className="mt-6 border-t border-line pt-5">
          <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
            注册时间
          </span>
          <p className="mt-1 font-mono-ui text-[12px]">{me.registeredAt}</p>
        </div>
      </div>
    </div>
  );
}

/* ---------- 信誉：CreditLedger ---------- */

function Credit({ studentId }: { studentId: string }) {
  const {
    acceptancesOfStudent,
    creditDeltaOf,
    creditAdjustmentsOf,
    effectiveEndTypeOf,
    reviewsOfStudent,
  } = useLiveOps();
  const base = baseScoreOf(studentId);
  const delta = creditDeltaOf(studentId);
  const score = base + delta;
  const accs = acceptancesOfStudent(studentId);
  const adjustments = creditAdjustmentsOf(studentId);
  /* 我收到的评价（发布人对我的评价） */
  const reviews = reviewsOfStudent(studentId);
  const reviewPaged = useLoadMore(reviews);

  const rows = useMemo(() => {
    return accs
      .map((a) => {
        const endType = effectiveEndTypeOf(a.taskId, a.endType ?? "");
        const delta =
          endType === "COMPLETED"
            ? 2
            : endType === "AGENT_WITHDRAW" || endType === "TIMEOUT"
              ? -5
              : 0;
        return { a, endType, delta };
      })
      .sort((x, y) => (y.a.endedAt || y.a.acceptedAt).localeCompare(x.a.endedAt || x.a.acceptedAt));
  }, [accs, effectiveEndTypeOf]);

  const tone = (n: number) => (n > 0 ? "forest" : n < 0 ? "brick" : "default");

  /* 分页加载 */
  const paged = useLoadMore(rows);

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
      <div className="border border-line bg-paper p-4 sm:p-6">
        <h2 className="font-display text-xl">信誉分</h2>
        <p className="mt-1 font-mono-ui text-[11px] text-ink-3">
          信誉记录 · 分数变动不为 0
        </p>
        <div className="mt-5 font-display text-[clamp(40px,14vw,64px)] leading-none text-brick">{score}</div>

        <div className="mt-2 font-mono-ui text-[11px] text-ink-3">
          初始 100 分{delta !== 0 ? ` · 累计变动 ${delta > 0 ? `+${delta}` : delta}` : ""}
        </div>

        {/* 管理员手动调整记录 */}
        {adjustments.length > 0 && (
          <div className="mt-4 border-t border-line pt-4">
            <span className="font-mono-ui text-[9.5px] uppercase tracking-[0.18em] text-ink-3">
              管理员调整记录
            </span>
            <div className="mt-2 space-y-1.5">
              {adjustments.slice(0, 6).map((a) => (
                <div key={a.id} className="font-mono-ui text-[10.5px] text-ink-3">
                  <span className={a.delta > 0 ? "text-forest" : "text-brick"}>
                    {a.delta > 0 ? `+${a.delta}` : a.delta}
                  </span>
                  <span className="ml-2">{a.reason}</span>
                  <span className="ml-2 opacity-70">{a.createdAt}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 space-y-2 border-t border-line pt-5 font-sans text-[13px] text-ink-3">
          <p>· 注册即为 100 分初始分数</p>
          <p>· 完成一次委托 +2（发布人确认收货后生效）</p>
          <p>· 接单人主动退出 / 超时未完成 −5</p>
          <p>· 发布人接单后取消 −5</p>
          <p>· 收到发布人评价：满意 +1 · 一般 0 · 不满意 −3</p>
          <p>· 申诉成立可恢复信誉分，管理员也会根据核实情况调整分数</p>
        </div>
      </div>

      <div className="border border-line bg-paper">
        <div className="border-b border-line px-4 py-3.5 sm:px-6 sm:py-4">
          <h2 className="font-display text-xl">接单记录</h2>
          <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
            TaskAcceptance · {accs.length} records
          </span>
        </div>
        <div className="divide-y divide-line">
          {rows.length === 0 && (
            <p className="px-6 py-10 text-center font-sans text-[14px] text-ink-3">
              暂无接单记录
            </p>
          )}
          {paged.visible.map(({ a, endType, delta }) => (
            <div key={a.id} className="flex items-center gap-3 px-4 py-4 sm:gap-4 sm:px-6">
              <span className="font-mono-ui text-[10px] text-ink-3">#{a.id}</span>
              <div className="min-w-0 flex-1">
                <div className="font-sans text-[14px]">
                  {endType ? END_TYPE_LABEL[endType] : "进行中"}
                </div>
                <div className="mt-0.5 font-mono-ui text-[10px] text-ink-3">
                  {a.acceptedAt}
                  {a.endReason ? ` · ${a.endReason}` : ""}
                </div>
              </div>
              {delta !== 0 && (
                <Tag tone={tone(delta) as "forest" | "brick" | "default"}>
                  {delta > 0 ? `+${delta}` : delta}
                </Tag>
              )}
            </div>
          ))}
          <LoadMore
            shown={paged.shown}
            total={paged.total}
            onMore={paged.loadMore}
            onAll={paged.loadAll}
            variant="desktop"
          />
        </div>
      </div>

      {/* 我收到的评价 —— 发布人对我的评价 */}
      <div className="mt-6 border border-line bg-paper">
        <div className="border-b border-line px-4 py-3.5 sm:px-6 sm:py-4">
          <h2 className="font-display text-xl">我收到的评价</h2>
          <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
            Review · {reviews.length} records
          </span>
        </div>
        <div className="divide-y divide-line">
          {reviews.length === 0 && (
            <p className="px-6 py-10 text-center font-sans text-[14px] text-ink-3">
              还没有收到评价
            </p>
          )}
          {reviewPaged.visible.map((r) => {
            const t = getTask(r.taskId);
            const delta = REVIEW_CREDIT_DELTA[r.rating];
            return (
              <Link
                key={`${r.taskId}-${r.id}`}
                href={`/order/${r.taskId}`}
                className="flex items-start gap-3 px-4 py-4 transition-colors hover:bg-paper-2/40 sm:gap-4 sm:px-6"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-sans text-[14px]">
                    {t?.title ?? `委托 #${r.taskId}`}
                  </div>
                  <div className="mt-0.5 font-mono-ui text-[10px] text-ink-3">
                    {RATING_TEXT[r.rating]} · {r.createdAt}
                  </div>
                  {r.content && (
                    <div className="mt-1 font-sans text-[12.5px] leading-relaxed text-ink-2">
                      {r.content}
                    </div>
                  )}
                </div>
                {delta !== 0 && (
                  <Tag tone={tone(delta) as "forest" | "brick" | "default"}>
                    {delta > 0 ? `+${delta}` : delta}
                  </Tag>
                )}
              </Link>
            );
          })}
          {reviews.length > 0 && (
            <LoadMore
              shown={reviewPaged.shown}
              total={reviewPaged.total}
              onMore={reviewPaged.loadMore}
              onAll={reviewPaged.loadAll}
              variant="desktop"
            />
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- 资料 ---------- */

function Profile({ me }: { me: Student }) {
  const published = tasksOf(me.id);
  const now = useNow();
  const { acceptanceOf, effectiveEndTypeOf } = useLiveOps();
  const [stateFilter, setStateFilter] = useState<OrderStateFilter>("ALL");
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
  const paged = useLoadMore(filtered, stateFilter);
  /* 单个委托的展示状态 */
  const stateOf = (t: (typeof published)[number]) => {
    const acc = acceptanceOf(t.id);
    const endType = acc ? effectiveEndTypeOf(t.id, acc.endType ?? "") : "";
    return orderStateOf(t, {
      accepted: !!acc && !endType,
      endedType: endType,
      pickedUp: !!acc?.pickedUpAt,
      now,
    });
  };
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="border border-line bg-paper p-4 sm:p-6">
        <h2 className="font-display text-xl">账户资料</h2>
        <dl className="mt-4 space-y-3 font-mono-ui text-[12px]">
          {[
            ["学号", me.id],
            ["用户名", me.name],
            ["registered_at", me.registeredAt],
            ["account_status", me.status],
            ["credit score", String(baseScoreOf(me.id))],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-line pb-2">
              <dt className="text-ink-3">{k}</dt>
              <dd className="text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="border border-line bg-paper">
        <div className="border-b border-line px-4 py-3.5 sm:px-6 sm:py-4">
          <h2 className="font-display text-xl">我发布的委托</h2>
          <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
            Task · publisher_id = {me.id}
          </span>
          {/* 状态筛选 */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {ORDER_STATE_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setStateFilter(f.key)}
                className={`border px-2.5 py-1 font-mono-ui text-[10px] uppercase tracking-[0.14em] transition-colors ${
                  stateFilter === f.key
                    ? "border-ink bg-ink text-paper"
                    : "border-line text-ink-3 hover:border-ink hover:text-ink"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="divide-y divide-line">
          {filtered.length === 0 && (
            <p className="px-6 py-10 text-center font-sans text-[14px] text-ink-3">
              {published.length === 0 ? "暂无发布记录" : "该状态下没有单子"}
            </p>
          )}
          {paged.visible.map((t) => { const state = stateOf(t); return (
            <Link key={t.id}
              href={`/order/${t.id}`}
              className="flex items-center gap-2 px-4 py-4 transition-colors hover:bg-paper-2 sm:gap-4 sm:px-6"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate font-sans text-[14px]">{t.title}</div>
                <div className="mt-0.5 font-mono-ui text-[10px] text-ink-3">{t.code}</div>
              </div>
              <Tag tone={orderStateTone(state)}>
                {ORDER_STATE_LABEL[state]}
              </Tag>
              <CampusTag campus={t.campus} />
              <span className="font-display text-[18px] text-brick">¥{t.reward}</span>
            </Link>
          ); })}
          <LoadMore
            shown={paged.shown}
            total={paged.total}
            onMore={paged.loadMore}
            onAll={paged.loadAll}
            variant="desktop"
          />
        </div>
      </div>
    </div>
  );
}

/* ---------- 本地注册的学生视图：还没进数据库快照 ---------- */

function LocalStudentView({ account }: { account: CurrentAccount | null }) {
  return (
    <main className="min-h-svh bg-paper pt-16">
      <Nav />
      <div className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6 sm:gap-6">
            <div>
              <SectionNum n="05" label="我的账户" en="My Account" />
              <h1 className="mt-4 font-display text-[clamp(26px,7vw,56px)] leading-none">
                {account?.name ?? ""}
                <span className="ml-2 font-mono-ui text-[12px] tracking-[0.1em] text-ink-3 sm:ml-4 sm:text-[13px] sm:tracking-[0.2em]">
                  {account?.studentId ?? ""}
                </span>
              </h1>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-3 sm:gap-8">
              <StatCell label="累计接单报酬" value="¥0" tone="forest" sub="只增不减" />
              <StatCell label="接单" value="0 单" tone="mustard" sub="接过" />
              <StatCell label="完成" value="0 单" tone="forest" sub="成功" />
              <StatCell label="Credit 信誉" value="100" tone="forest" sub="基线" />
            </div>
          </div>
        </Reveal>

        <div className="mt-8 border border-line bg-paper p-4 sm:p-6">
          <h2 className="font-display text-xl">账户资料</h2>
          <dl className="mt-4 space-y-3 font-mono-ui text-[12px]">
            {[
              ["学号", account?.studentId ?? "—"],
              ["用户名", account?.name ?? "—"],
              ["account_status", account?.status ?? "ACTIVE"],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-line pb-2">
                <dt className="text-ink-3">{k}</dt>
                <dd className="text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 font-sans text-[12.5px] leading-relaxed text-ink-3">
            这是你刚注册的账号，还没有任何委托与接单记录，
            因此暂时没有累计接单报酬、接单记录和信誉记录。
          </p>
        </div>

        <div className="mt-6">
          <AccountClosePanel />
        </div>
      </div>
      <Footer />
    </main>
  );
}
