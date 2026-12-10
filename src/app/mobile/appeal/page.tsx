"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { APPEALS, TRANSACTIONS, getStudent } from "@/lib/campus";
import { useSession } from "@/lib/auth";
import { useCurrentAccount } from "@/lib/use-current-account";
import { decideAppeal, useLiveOps } from "@/lib/live-ops";
import { useSafeBack } from "@/lib/nav-helpers";
import { APPEAL_STATUS_TEXT, APPEAL_STATUS_TONE, TX_TYPE_TEXT } from "@/lib/constants";
import { AppealCenterComposer } from "@/components/AppealComposer";
import { CreditAdmin } from "@/components/CreditAdmin";
import { SystemMessageAdmin } from "@/components/SystemMessageAdmin";
import { LoadMore } from "@/components/LoadMore";
import { useLoadMore } from "@/lib/use-load-more";
import { MSection } from "../shell";
import { IBack } from "../icons";

/* ============================================================
   手机端申诉 —— 复用同一份申诉数据与状态流转
   ============================================================ */

const FILTERS = [
  { key: "ALL", label: "全部" },
  { key: "PENDING", label: "待处理" },
  { key: "APPROVED", label: "申诉成立" },
  { key: "REJECTED", label: "申诉不成立" },
  { key: "PENDING_COMPENSATION", label: "需补充材料" },
] as const;

export default function MobileAppeal() {
  const goBack = useSafeBack("/mobile/mine");
  const { user } = useSession();
  const account = useCurrentAccount();
  const { appealDecisionOf, submittedAppeals } = useLiveOps();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("ALL");
  const [sel, setSel] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reply, setReply] = useState("");

  /* 参与业务的用户主码（管理员用自己关联的用户账户） */
  const myId = account?.studentId ?? null;

  /* 数据库快照 + 用户新提交的申诉 */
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

  /* 管理员看全部，普通用户只看自己的 */
  const scoped = useMemo(() => {
    if (!user) return [];
    if (user.role === "admin") return allAppeals;
    return allAppeals.filter((a) => a.appellantId === myId);
  }, [user, allAppeals, myId]);

  const list = filter === "ALL" ? scoped : scoped.filter((a) => a.status === filter);

  /* 分页加载：切换状态筛选时回到第一页 */
  const paged = useLoadMore(list, filter);
  const current = scoped.find((a) => a.id === sel) ?? paged.visible[0];
  const txById = new Map(TRANSACTIONS.map((t) => [t.id, t]));

  /* 本地处理结论覆盖数据库快照 */
  const decision = current ? appealDecisionOf(current.id) : null;
  const effectiveStatus = decision ? decision.status : current?.status;
  const effectiveResolution = decision ? decision.resolution : current?.resolution;
  const effectiveReviewer = decision ? decision.reviewerId : current?.reviewerId;
  const effectiveReviewedAt = decision ? decision.reviewedAt : current?.reviewedAt;

  const apply = async (
    status: "APPROVED" | "REJECTED" | "PENDING_COMPENSATION" | "REPLIED",
    resolution: string,
  ) => {
    if (!current) return;
    /* 处理人记录管理员 username（与数据库 reviewer_id 保持一致） */
    const saved = await decideAppeal(current.id, status, resolution, user?.id ?? "admin");
    if (!saved.ok) { setNotice(saved.error); return; }
    setNotice(
      status === "REPLIED"
        ? "回复已发送给申诉人"
        : `已记录处理结论：${APPEAL_STATUS_TEXT[status]}`,
    );
  };

  return (
    <div className="m-shell">
      <header className="m-topbar !bg-white !text-[#242424] border-b border-[#eee]">
        <div className="m-topbar-in">
          <button type="button" onClick={goBack} className="m-icon-btn" aria-label="返回">
            <IBack />
          </button>
          <div className="m-topbar-title">申诉与处理</div>
        </div>
      </header>

      <div className="m-chips">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            data-on={filter === f.key ? "1" : "0"}
            className="m-chip"
            onClick={() => setFilter(f.key)}
          >
            {f.label}
            <span className="ml-1 opacity-60">
              {f.key === "ALL"
                ? scoped.length
                : scoped.filter((a) => a.status === f.key).length}
            </span>
          </button>
        ))}
      </div>

      <div className="mx-auto w-full min-w-0 max-w-[520px]">
        {/* 发起申诉 —— 管理员与普通用户都可以提交 */}
        <div className="px-4 pt-3">
          {user && myId ? (
            <Suspense fallback={null}><AppealCenterComposer userId={myId} compact /></Suspense>
          ) : (
            <div className="m-card m-card-pad">
              <div className="text-[13.5px] font-medium">发起申诉</div>
              <div className="mt-1 text-[11.5px] leading-relaxed text-[#999]">
                登录后可以提交申诉内容，管理员核实后会给出处理结论。
              </div>
              <Link href="/mobile/login" className="m-btn m-btn-red m-btn-block mt-3">
                去登录
              </Link>
            </div>
          )}
        </div>

        <MSection title="申诉记录" extra={`${list.length} 条`}>
          {list.length === 0 ? (
            <div className="m-empty !py-8">
              <div className="m-empty-sub">
                {!user
                  ? "登录后可以查看申诉记录"
                  : user.role === "admin"
                    ? "该状态下暂无申诉"
                    : "你还没有提交过申诉"}
              </div>
            </div>
          ) : (
            paged.visible.map((a) => {
              const who = getStudent(a.appellantId);
              const d = appealDecisionOf(a.id);
              const st = d ? d.status : a.status;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSel(a.id)}
                  className={`m-row ${current?.id === a.id ? "!bg-[#fff5f4]" : ""}`}
                >
                  <span className="m-row-main">
                    <span className="m-row-title block truncate">
                      #{a.id} {a.reason}
                    </span>
                    <span className="m-row-sub block">
                      {who?.name ?? a.appellantId} · {a.createdAt}
                    </span>
                  </span>
                  <span className={`m-tag flex-shrink-0 ${APPEAL_STATUS_TONE[st]}`}>
                    {APPEAL_STATUS_TEXT[st] ?? st}
                  </span>
                </button>
              );
            })
          )}
          {list.length > 0 && (
            <LoadMore
              shown={paged.shown}
              total={paged.total}
              onMore={paged.loadMore}
              onAll={paged.loadAll}
            />
          )}
        </MSection>

        {current && (
          <MSection title="申诉详情">
            <div className="px-4 py-3">
              <div className="text-[15px] font-semibold">{current.reason}</div>
              <div className="mt-3 space-y-2">
                <KV k="申诉人" v={current.appellantId} />
                <KV k="关联信誉记录" v={String(current.targetCreditId ?? "—")} />
                <KV k="目标交易" v={String(current.targetTransactionId ?? "—")} />
                <KV k="创建时间" v={current.createdAt} />
                <KV k="处理人" v={effectiveReviewer || "—"} />
                <KV k="处理时间" v={effectiveReviewedAt || "—"} />
                <KV k="当前状态" v={APPEAL_STATUS_TEXT[effectiveStatus ?? ""] ?? effectiveStatus ?? "—"} />
              </div>

              {current.evidence && (
                <div className="mt-4 border-t border-[#eee] pt-3">
                  <div className="text-[12.5px] font-medium text-[#555]">证据</div>
                  <div className="mt-1 text-[12.5px] leading-relaxed text-[#777]">
                    {current.evidence}
                  </div>
                </div>
              )}

              {current.targetTransactionId && txById.get(current.targetTransactionId) && (
                <div className="mt-4 border-t border-[#eee] pt-3">
                  <div className="text-[12.5px] font-medium text-[#555]">关联交易</div>
                  <div className="mt-1 text-[12.5px] text-[#777]">
                    #{current.targetTransactionId} ·{" "}
                    {TX_TYPE_TEXT[txById.get(current.targetTransactionId)?.type ?? ""] ??
                      txById.get(current.targetTransactionId)?.type} ·{" "}
                    {txById.get(current.targetTransactionId)?.desc}
                  </div>
                </div>
              )}

              {effectiveResolution && (
                <div className="mt-4 border-t border-[#eee] pt-3">
                  <div className="text-[12.5px] font-medium text-[#555]">处理结论</div>
                  <div className="mt-1 text-[12.5px] leading-relaxed text-[#777]">
                    {effectiveResolution}
                  </div>
                </div>
              )}

              {/* 管理员：写一句话回复 */}
              {user?.role === "admin" && (
                <div className="mt-4 border-t border-[#eee] pt-3">
                  <div className="text-[12.5px] font-medium text-[#555]">回复申诉人</div>
                  {notice && (
                    <div className="mt-2 rounded-[8px] bg-[#eaf7f1] px-3 py-2 text-[12px] text-[#269b68]">
                      {notice}
                    </div>
                  )}
                  <textarea
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    rows={3}
                    placeholder="写一句话回复申诉人，例如：经核实本次交接记录完整，维持原判定。"
                    className="mt-2 w-full rounded-[8px] border border-[#eee] bg-[#fafafa] px-3 py-2 text-[12.5px] leading-relaxed text-[#242424] outline-none focus:border-[#ae112a]"
                  />
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!reply.trim()) {
                          setNotice("请先写下回复内容");
                          return;
                        }
                        apply("REPLIED", reply.trim());
                        setReply("");
                      }}
                      className="m-btn m-btn-red flex-1"
                    >
                      发送回复
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        apply(
                          "APPROVED",
                          "申诉成立：恢复被扣信誉分。",
                        )
                      }
                      className="m-btn m-btn-ghost flex-1"
                    >
                      批准并恢复信誉分
                    </button>
                    <button
                      type="button"
                      onClick={() => apply("REJECTED", "申诉不成立：维持原判定，申诉结束。")}
                      className="m-btn m-btn-ghost flex-1"
                    >
                      驳回申诉
                    </button>
                  </div>
                </div>
              )}
            </div>
          </MSection>
        )}

        <MSection title="说明">
          <div className="px-4 py-3 text-[12px] leading-relaxed text-[#777]">
            <p>· 申诉针对已经记入信誉记录的扣减，或对订单处理结果有异议的事项发起。</p>
            <p>· 管理员可以直接写一句话回复申诉人，回复会记录在申诉记录中。</p>
            <p>· 管理员也可以在下方根据核实情况为用户调整分数，调整会留痕。</p>
          </div>
        </MSection>

        {/* 管理员：信誉分管理 */}
        {user?.role === "admin" && (
          <div className="space-y-3 px-4 py-3">
            <SystemMessageAdmin compact />
            <CreditAdmin operatorId={user.studentId ?? user.id} compact />
          </div>
        )}

        <div className="px-4 py-5">
          <Link href="/mobile/mine" className="m-btn m-btn-ghost m-btn-block">
            返回我的
          </Link>
        </div>
      </div>
    </div>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="flex-shrink-0 text-[12.5px] text-[#999]">{k}</span>
      <span className="text-right text-[13px] text-[#444]">{v}</span>
    </div>
  );
}
