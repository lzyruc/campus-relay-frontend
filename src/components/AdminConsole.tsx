"use client";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { Tag, Stamp, Reveal, StatCell, SectionNum, RelayButton } from "@/components/ui";
import {
  APPEALS,
  TRANSACTIONS,
  ADMINS,
  STUDENTS,
  TASKS,
  getStudent,
} from "@/lib/campus";
import { decideAppeal, useLiveOps } from "@/lib/live-ops";
import { useSession } from "@/lib/auth";
import { APPEAL_STATUS_TEXT, TX_TYPE_TEXT } from "@/lib/constants";
import { CreditAdmin } from "@/components/CreditAdmin";
import { SystemMessageAdmin } from "@/components/SystemMessageAdmin";
import { LoadMore } from "@/components/LoadMore";
import { useLoadMore } from "@/lib/use-load-more";

/* ============================================================
   管理台 —— 真实 Appeal / Transaction / Administrator 投影
   ============================================================ */

const STATUS_TONE: Record<string, "brick" | "forest" | "mustard" | "lilac" | "default"> = {
  PENDING: "mustard",
  APPROVED: "forest",
  REJECTED: "brick",
  PENDING_COMPENSATION: "lilac",
};

/** 申诉筛选用的中文标签（管理台顶部切换条） */
const APPEAL_FILTER_LABEL: Record<string, string> = {
  ALL: "全部",
  PENDING: "待处理",
  APPROVED: "申诉成立",
  REJECTED: "申诉不成立",
  PENDING_COMPENSATION: "需补充材料",
};

export function AdminConsole() {
  const { user } = useSession();
  /* 按当前登录的管理员账号取本人信息 */
  const admin = ADMINS.find((a) => a.username === user?.id);
  const { appealDecisionOf, submittedAppeals } = useLiveOps();
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED" | "PENDING_COMPENSATION">(
    "ALL",
  );
  const [sel, setSel] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reply, setReply] = useState("");

  /* 数据库快照 + 用户新提交的申诉（按创建时间倒序，新的在最前） */
  const allAppeals = useMemo(() => {
    const live = submittedAppeals.map((a) => ({
      id: a.id,
      appellantId: a.appellantId,
      targetTransactionId: a.targetTransactionId,
      targetCreditId: a.targetCreditId,
      reason: a.reason,
      evidence: a.evidence,
      createdAt: a.createdAt,
      status: a.status,
      reviewerId: a.reviewerId,
      resolution: a.resolution,
      reviewedAt: a.reviewedAt,
    }));
    return [...live, ...APPEALS].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [submittedAppeals]);

  const list = useMemo(
    () => (filter === "ALL" ? allAppeals : allAppeals.filter((a) => a.status === filter)),
    [allAppeals, filter],
  );

  /* 分页加载：切换状态筛选时回到第一页 */
  const paged = useLoadMore(list, filter);
  const current = allAppeals.find((a) => a.id === sel) ?? paged.visible[0];

  /* 本地处理结论覆盖数据库快照 */
  const decision = current ? appealDecisionOf(current.id) : null;
  const effectiveStatus = decision ? decision.status : current?.status;
  const effectiveResolution = decision ? decision.resolution : current?.resolution;
  const effectiveReviewer = decision ? decision.reviewerId : current?.reviewerId;
  const effectiveReviewedAt = decision ? decision.reviewedAt : current?.reviewedAt;

  const stats = useMemo(
    () => ({
      pending: allAppeals.filter((a) => a.status === "PENDING").length,
      approved: allAppeals.filter((a) => a.status === "APPROVED").length,
      rejected: allAppeals.filter((a) => a.status === "REJECTED").length,
      comp: allAppeals.filter((a) => a.status === "PENDING_COMPENSATION").length,
    }),
    [allAppeals],
  );

  const txById = useMemo(() => new Map(TRANSACTIONS.map((t) => [t.id, t])), []);

  const apply = async (
    status: "APPROVED" | "REJECTED" | "PENDING_COMPENSATION" | "REPLIED",
    resolution: string,
  ) => {
    if (!current) return;
    const saved = await decideAppeal(current.id, status, resolution, admin?.username ?? "admin");
    if (!saved.ok) { setNotice(saved.error); return; }
    setNotice(
      status === "REPLIED"
        ? "回复已发送给申诉人"
        : `已记录处理结论：${
            status === "APPROVED"
              ? "申诉成立，恢复被扣信誉分"
              : status === "REJECTED"
                ? "申诉不成立，维持原判定"
                : "成立但补偿待条件满足时执行"
          }`,
    );
  };

  return (
    <main className="min-h-svh overflow-x-hidden bg-paper pt-16">
      <Nav />
      <div className="mx-auto w-full min-w-0 max-w-[1600px] overflow-x-hidden px-4 py-8 sm:px-8">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6 sm:gap-6">
            <div>
              <SectionNum n="06" label="申诉管理台" en="Appeal Desk" />
              <h1 className="mt-4 font-display text-[clamp(24px,6vw,52px)] leading-none">
                {admin?.name ?? "管理员"}
                <span className="ml-4 font-mono-ui text-[13px] tracking-[0.2em] text-ink-3">
                  {admin?.username}
                </span>
              </h1>
            </div>
            <div className="grid w-full min-w-0 grid-cols-2 gap-x-4 gap-y-4 sm:flex sm:w-auto sm:flex-wrap sm:gap-8">
              <StatCell label="Pending 待审" value={stats.pending} tone="mustard" />
              <StatCell label="Approved 通过" value={stats.approved} tone="forest" />
              <StatCell label="Rejected 驳回" value={stats.rejected} tone="brick" />
              <StatCell label="Compensation 待补偿" value={stats.comp} tone="lilac" />
            </div>
          </div>
        </Reveal>

        <div className="no-scrollbar -mx-4 flex w-[calc(100%+2rem)] min-w-0 gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:w-auto sm:px-0">
          {(["ALL", "PENDING", "APPROVED", "REJECTED", "PENDING_COMPENSATION"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`relative shrink-0 whitespace-nowrap px-4 py-3 font-mono-ui text-[11px] uppercase tracking-[0.08em] transition-colors sm:tracking-[0.15em] ${
                filter === k ? "text-ink" : "text-ink-3 hover:text-ink"
              }`}
            >
              {APPEAL_FILTER_LABEL[k] ?? k}
              {filter === k && (
                <motion.span
                  layoutId="admin-underline"
                  className="absolute inset-x-0 -bottom-px h-[2px] bg-brick"
                />
              )}
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_420px]">
          {/* 申诉列表 */}
          <div className="min-w-0 border border-line bg-paper">
            <div className="border-b border-line px-4 py-3.5 sm:px-5">
              <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
                Appeal · {list.length} records
              </span>
            </div>
            <div className="divide-y divide-line lg:max-h-[640px] lg:overflow-y-auto">
              {              paged.visible.map((a) => {
                const who = getStudent(a.appellantId);
                const d = appealDecisionOf(a.id);
                const st = d ? d.status : a.status;
                const active = current?.id === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSel(a.id)}
                    className={`flex w-full items-center gap-3 px-4 py-4 text-left transition-colors sm:gap-4 sm:px-5 ${
                      active ? "bg-paper-2" : "hover:bg-paper-2/60"
                    }`}
                  >
                    <span className="font-mono-ui text-[10px] text-ink-3">#{a.id}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-sans text-[13.5px]">{a.reason}</div>
                      <div className="mt-0.5 font-mono-ui text-[10px] text-ink-3">
                        {a.appellantId} · {who?.name ?? "—"} · {a.createdAt}
                      </div>
                    </div>
                    <Tag tone={STATUS_TONE[st]}>{APPEAL_STATUS_TEXT[st] ?? st}</Tag>
                  </button>
                );
              })}
              <LoadMore
                shown={paged.shown}
                total={paged.total}
                onMore={paged.loadMore}
                onAll={paged.loadAll}
                variant="desktop"
              />
            </div>
          </div>

          {/* 申诉详情 */}
          <div className="min-w-0 border border-line bg-paper p-4 sm:p-6">
            <AnimatePresence mode="wait">
              {current && (
                <motion.div
                  key={current.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.35 }}
                >
                  <div className="flex items-center justify-between">
                    <Stamp text={`APPEAL #${current.id}`} color="var(--color-brick)" />
                    <Tag tone={STATUS_TONE[effectiveStatus ?? ""]}>
                      {APPEAL_STATUS_TEXT[effectiveStatus ?? ""] ?? effectiveStatus}
                    </Tag>
                  </div>

                  <h2 className="mt-5 font-display text-xl leading-snug">{current.reason}</h2>

                  <dl className="mt-5 space-y-2 font-mono-ui text-[11.5px]">
                    <Row k="appellant_id" v={current.appellantId} />
                    <Row k="target_credit_ledger_id" v={String(current.targetCreditId ?? "—")} />
                    <Row k="target_transaction_id" v={String(current.targetTransactionId ?? "—")} />
                    <Row k="created_at" v={current.createdAt} />
                    <Row k="reviewer_id" v={effectiveReviewer || "—"} />
                    <Row k="reviewed_at" v={effectiveReviewedAt || "—"} />
                  </dl>

                  {current.evidence && (
                    <div className="mt-5 border-t border-line pt-4">
                      <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
                        Evidence 证据
                      </span>
                      <p className="mt-2 font-sans text-[13px] leading-relaxed text-ink-3">
                        {current.evidence}
                      </p>
                    </div>
                  )}

                  {current.targetTransactionId && txById.get(current.targetTransactionId) && (
                    <div className="mt-5 border-t border-line pt-4">
                      <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
                        Target Transaction 关联交易
                      </span>
                      <p className="mt-2 font-mono-ui text-[11.5px]">
                        #{current.targetTransactionId} ·{" "}
                        {TX_TYPE_TEXT[txById.get(current.targetTransactionId)!.type] ??
                          txById.get(current.targetTransactionId)!.type} ·{" "}
                        {txById.get(current.targetTransactionId)!.desc}
                      </p>
                    </div>
                  )}

                  {effectiveResolution && (
                    <div className="mt-5 border-t border-line pt-4">
                      <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
                        Resolution 处理结论
                      </span>
                      <p className="mt-2 font-sans text-[13px] leading-relaxed">{effectiveResolution}</p>
                    </div>
                  )}

                  <div className="mt-6 border-t border-line pt-5">
                    {notice && (
                      <span className="mb-4 block border border-forest/35 bg-forest/8 px-3.5 py-2.5 font-sans text-[12.5px] text-forest">
                        {notice}
                      </span>
                    )}

                    {/* 管理员直接写一句话回复 —— 不再只有通过 / 驳回两个按钮 */}
                    <div className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-ink-3">
                      回复申诉人
                    </div>
                    <textarea
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      rows={3}
                      placeholder="写一句话回复申诉人，例如：经核实本次交接记录完整，维持原判定。"
                      className="mt-3 w-full border border-ink/20 bg-paper px-3 py-2.5 font-sans text-[13px] leading-relaxed outline-none transition-colors placeholder:text-ink-3/40 focus:border-brick"
                    />
                    <div className="mt-3 flex flex-wrap gap-3">
                      <RelayButton
                        variant="solid"
                        className="px-5 py-2.5 text-[13px]"
                        onClick={() => {
                          if (!reply.trim()) {
                            setNotice("请先写下回复内容");
                            return;
                          }
                          apply("REPLIED", reply.trim());
                          setReply("");
                        }}
                      >
                        发送回复
                      </RelayButton>
                      <RelayButton
                        variant="outline"
                        className="px-5 py-2.5 text-[13px]"
                        onClick={() =>
                          apply(
                            "APPROVED",
                            "申诉成立：恢复被扣信誉分。",
                          )
                        }
                      >
                        批准并恢复信誉分
                      </RelayButton>
                      <RelayButton
                        variant="ghost"
                        className="px-5 py-2.5 text-[13px]"
                        onClick={() =>
                          apply("REJECTED", "申诉不成立：维持原判定，申诉结束。")
                        }
                      >
                        驳回申诉
                      </RelayButton>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* 全库概览 */}
        <Reveal>
          <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            <OverviewCard title="委托" count={TASKS.length} note="全部委托记录" />
            <OverviewCard title="用户" count={STUDENTS.length} note="含累计接单报酬与信誉分" />
            <OverviewCard title="报酬记录" count={TRANSACTIONS.length} note="注册 / 完成结算 / 退回" />
            <OverviewCard title="申诉" count={APPEALS.length} note="含管理员回复与信誉调整" />
          </div>
        </Reveal>

        {/* 系统消息 */}
        <Reveal>
          <div className="mt-6">
            <SystemMessageAdmin />
          </div>
        </Reveal>

        {/* 信誉分管理 */}
        <Reveal>
          <div className="mt-6">
            <CreditAdmin operatorId={admin?.studentId ?? admin?.username ?? "admin"} />
          </div>
        </Reveal>
      </div>

      <Footer />
    </main>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 border-b border-line/60 pb-1.5">
      <dt className="min-w-0 break-all text-[10.5px] text-ink-3 sm:text-[11.5px]">{k}</dt>
      <dd className="max-w-full break-all text-right text-ink sm:truncate">{v}</dd>
    </div>
  );
}

function OverviewCard({
  title,
  count,
  note,
}: {
  title: string;
  count: number;
  note: string;
}) {
  return (
    <div className="border border-line bg-paper p-3.5 sm:p-5">
      <span className="font-mono-ui text-[10px] uppercase tracking-[0.14em] text-ink-3 sm:tracking-[0.2em]">{title}</span>
      <div className="mt-2 font-display text-[28px] leading-none text-brick sm:text-[38px]">{count}</div>
      <p className="mt-2 font-sans text-[11.5px] leading-[1.6] text-ink-3 sm:text-[12px]">{note}</p>
    </div>
  );
}
