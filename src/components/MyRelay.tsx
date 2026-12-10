"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { CampusMap } from "@/components/CampusMap";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { Stamp } from "@/components/ui";
import {
  getLocation,
  getTask,
  END_TYPE_LABEL,
  orderStateOf,
  isPastDeadline,
  type Acceptance,
  type RelayTask,
} from "@/lib/campus";
import { useCurrentAccount } from "@/lib/use-current-account";
import { useSession } from "@/lib/auth";
import { useLiveOps } from "@/lib/live-ops";
import { useNow } from "@/lib/use-now";
import { CampusTag } from "@/components/CampusTag";
import { CampusSwitcher } from "@/components/CampusSwitcher";
import { useCampus } from "@/lib/use-campus";

/* ============================================================
   我的接力 —— 真实 TaskAcceptance 驱动的接单看板
   ============================================================ */

/** 六段进度：由 acceptance 的时间戳字段推导 */
const STEPS = ["已接单", "前往取物", "已取物", "前往送达", "已上传凭证", "确认完成"];

function stepOf(a: Acceptance): number {
  if (a.publisherConfirmedAt || a.acceptorConfirmedAt) return 5;
  if (a.endedAt) return 4;
  if (a.pickedUpAt) return 3;
  if (a.acceptedAt) return 1;
  return 0;
}

export function MyRelay() {
  const account = useCurrentAccount();
  const { user } = useSession();
  const { acceptancesOfStudent } = useLiveOps();
  const studentId = account?.studentId ?? "";
  const me = account?.student ?? null;
  const [campus] = useCampus();

  const { active, done } = useMemo(() => {
    const mine = (studentId ? acceptancesOfStudent(studentId) : []).filter(
      (a) => (getTask(a.taskId)?.campus ?? "zhongguancun") === campus,
    );
    const act: Acceptance[] = [];
    const dn: Acceptance[] = [];
    for (const a of mine) {
      if (a.endedAt) dn.push(a);
      else act.push(a);
    }
    const byTime = (x: Acceptance, y: Acceptance) =>
      (x.acceptedAt || "").localeCompare(y.acceptedAt || "");
    return { active: act.sort(byTime), done: dn.sort(byTime).reverse() };
  }, [studentId, acceptancesOfStudent, campus]);

  const [tab, setTab] = useState<"active" | "done">("active");
  const [sel, setSel] = useState<number | null>(null);
  const now = useNow();

  const list = tab === "active" ? active : done;
  const currentAcc = list.find((a) => a.id === sel) ?? list[0];
  const task: RelayTask | undefined = currentAcc ? getTask(currentAcc.taskId) : undefined;

  const stats = useMemo(() => {
    const all = (studentId ? acceptancesOfStudent(studentId) : []).filter(
      (a) => (getTask(a.taskId)?.campus ?? "zhongguancun") === campus,
    );
    const completed = all.filter((a) => a.endType === "COMPLETED");
    const earned = completed.reduce((sum, a) => sum + (getTask(a.taskId)?.reward ?? 0), 0);
    const onTime = completed.filter((a) => {
      if (!a.endedAt) return false;
      const dl = getTask(a.taskId)?.deadline;
      return !!dl && a.endedAt <= dl;
    }).length;
    return {
      total: all.length,
      completed: completed.length,
      earned,
      onTimeRate: completed.length ? Math.round((onTime / completed.length) * 100) : 0,
    };
  }, [studentId, acceptancesOfStudent, campus]);

  /* 未登录 */
  if (!user) {
    return (
      <main className="min-h-svh bg-paper pt-16">
        <Nav />
        <div className="mx-auto max-w-[900px] px-5 py-24 text-center">
          <Stamp text="401" color="var(--color-ink-3)" />
          <p className="mt-6 font-display text-2xl">请先登录后查看接力看板</p>
          <p className="mt-3 font-sans text-[13px] leading-relaxed text-ink-3">
            登录后可以看到自己接过的委托、当前进度与完成记录。
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a
              href="/login?next=/my-relay"
              className="inline-flex min-h-[46px] items-center justify-center bg-ink px-6 py-3 font-sans text-[13px] text-paper"
            >
              去登录
            </a>
          </div>
        </div>
      </main>
    );
  }

  /* 本地注册的学生还没有接单记录 */
  if (!account?.student) {
    return (
      <main className="min-h-svh bg-paper pt-16">
        <Nav />
        <div className="mx-auto max-w-[900px] px-5 py-24 text-center">
          <Stamp text="—" color="var(--color-ink-3)" />
          <p className="mt-6 font-display text-2xl">还没有接力记录</p>
          <p className="mx-auto mt-3 max-w-[30rem] font-sans text-[13px] leading-relaxed text-ink-3">
            接一单委托之后，这里会显示你的实时进度、凭证与完成记录。
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a
              href="/hall"
              className="inline-flex min-h-[46px] items-center justify-center bg-ink px-6 py-3 font-sans text-[13px] text-paper"
            >
              去委托大厅
            </a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-svh bg-paper pt-16">
      <Nav />
      <div className="mx-auto max-w-[1700px] px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
          <div>
            <h1 className="font-display text-[22px] leading-none sm:text-[26px]">我的接力</h1>
            <div className="mt-1.5 font-mono-ui text-[10.5px] uppercase tracking-[0.12em] text-ink-3 sm:text-[10px] sm:tracking-[0.2em]">
              My relay board · {studentId}
              {me ? ` · ${me.name}` : ""}            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CampusSwitcher compact onChange={() => setSel(null)} />
            {(["active", "done"] as const).map((k) => (
              <button
                key={k}
                onClick={() => {
                  setTab(k);
                  setSel(null);
                }}
                className={`relative min-h-[40px] px-4 py-2 font-sans text-[13px] transition-colors sm:px-5 ${
                  tab === k ? "text-ink" : "text-ink-3 hover:text-ink-2"
                }`}
              >
                {k === "active" ? `进行中 ${active.length}` : `已完成 ${done.length}`}
                {tab === k && (
                  <motion.span
                    layoutId="relay-tab"
                    className="absolute inset-x-0 -bottom-px h-[2px] bg-brick"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[1fr_1.25fr]">
          <div className="space-y-4">
            {list.length === 0 ? (
              <div className="border border-ink/15 bg-paper px-6 py-16 text-center">
                <div className="font-display text-[18px] text-ink-3">
                  {tab === "active" ? "当前没有进行中的接力" : "还没有完成的接力"}
                </div>
                <p className="mx-auto mt-2 max-w-[22rem] font-sans text-[12.5px] leading-[1.9] text-ink-3">
                  {tab === "active"
                    ? "到委托大厅看看校园里正在等帮忙的单子。"
                    : "完成的订单会保留在这里，包含凭证照片、确认时间和发布人的评价。"}
                </p>
              </div>
            ) : (
              list.map((a, i) => {
                const t = getTask(a.taskId);
                if (!t) return null;
                const cur = currentAcc?.id === a.id;
                const step = stepOf(a);
                return (
                  <motion.button
                    key={a.id}
                    onClick={() => setSel(a.id)}
                    initial={{ opacity: 0, x: -18 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(i, 8) * 0.06 }}
                    className={`block w-full border bg-paper p-5 text-left transition-all duration-300 ${
                      cur
                        ? "border-brick shadow-[0_16px_40px_-26px_rgba(32,44,42,0.5)]"
                        : "border-ink/15 hover:border-ink/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="font-mono-ui text-[9.5px] tracking-[0.16em] text-ink-3">
                          {t.code} · ACC {a.id}
                          <CampusTag campus={t.campus} className="ml-2" />
                        </div>
                        <div className="mt-1 truncate font-sans text-[14.5px]">{t.title}</div>
                        {!a.endType && isPastDeadline(t, now) && (
                          <div className="mt-1 font-mono-ui text-[10px] text-brick">
                            已超过截止时间 · 系统自动判定超时
                          </div>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-display text-[22px] leading-none text-brick">
                          ¥{t.reward}
                        </div>
                        {a.endType && (
                          <div className="mt-1 font-mono-ui text-[9px] text-ink-3">
                            {END_TYPE_LABEL[a.endType]}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-ui text-[10px] text-ink-3">
                      <span className="flex items-center gap-1.5">
                        <span className="text-brick">取</span>
                        {getLocation(t.pickupId)?.name}
                      </span>
                      <span className="text-ink-3/40">→</span>
                      <span className="flex items-center gap-1.5">
                        <span className="text-forest">送</span>
                        {getLocation(t.deliveryId)?.name}
                      </span>
                    </div>

                    <div className="mt-4">
                      <div className="flex items-center gap-1">
                        {STEPS.map((s, k) => (
                          <div key={s} className="flex flex-1 items-center gap-1">
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                k <= step ? "bg-brick" : "bg-ink/15"
                              }`}
                            />
                            {k < STEPS.length - 1 && (
                              <span
                                className={`h-px flex-1 ${k < step ? "bg-brick" : "bg-ink/15"}`}
                              />
                            )}
                          </div>
                        ))}
                      </div>
                      <div className="mt-1.5 flex justify-between font-mono-ui text-[9.5px] text-ink-3">
                        <span>已接单</span>
                        <span>取物</span>
                        <span>取到</span>
                        <span>送达</span>
                        <span>凭证</span>
                        <span>完成</span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-ui text-[10px] text-ink-3">
                      <span>接单 {a.acceptedAt}</span>
                      {a.pickedUpAt && <span>取物 {a.pickedUpAt}</span>}
                      {a.endedAt && <span>结束 {a.endedAt}</span>}
                      {a.endReason && <span className="text-brick">{a.endReason}</span>}
                    </div>
                  </motion.button>
                );
              })
            )}

            <div className="grid grid-cols-4 gap-px border border-line bg-line">
              {[
                { l: "接过单数", v: String(stats.total), c: "text-ink" },
                { l: "成功完成", v: String(stats.completed), c: "text-forest" },
                { l: "准时率", v: `${stats.onTimeRate}%`, c: "text-brick" },
                { l: "累计接单报酬", v: `¥${stats.earned}`, c: "text-mustard-deep" },
              ].map((s) => (
                <div key={s.l} className="bg-paper px-3 py-3 sm:px-4 sm:py-3.5">
                  <div className="font-mono-ui text-[9.5px] uppercase tracking-[0.12em] text-ink-3 sm:text-[9px] sm:tracking-[0.18em]">
                    {s.l}
                  </div>
                  <div className={`mt-1 font-display text-[19px] leading-none sm:text-[22px] ${s.c}`}>{s.v}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative h-[260px] overflow-hidden border border-ink/15 sm:h-[340px] xl:sticky xl:top-20 xl:h-[calc(100svh-11rem)]">
            <CampusMap
              campus={task?.campus ?? campus}
              pickupId={task?.pickupId}
              deliveryId={task?.deliveryId}
              showRoute
              showBubbles
            />
            <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5 sm:left-4 sm:top-4">
              <div className="bg-ink/90 px-3 py-1.5 font-mono-ui text-[10px] uppercase tracking-[0.14em] text-paper sm:text-[9.5px] sm:tracking-[0.2em]">
                我的路线
              </div>
              <div className="bg-paper/90 px-3 py-1 font-mono-ui text-[9.5px] text-ink-3 backdrop-blur-sm">
                橙点取物 · 绿点送达
              </div>
            </div>
            {task && currentAcc && (
              <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center gap-2 bg-ink/92 px-3 py-2.5 backdrop-blur-sm sm:bottom-4 sm:left-4 sm:right-4 sm:gap-3 sm:px-4 sm:py-3">
                <span className="font-mono-ui text-[10px] uppercase tracking-[0.14em] text-paper/45 sm:text-[9.5px] sm:tracking-[0.18em]">
                  当前
                </span>
                <span className="font-sans text-[12.5px] text-paper">{task.title}</span>
                <span className="font-mono-ui text-[10px] text-mustard">¥{task.reward}</span>
                <span className="ml-auto">
                  <Stamp
                    text={currentAcc.endType ? END_TYPE_LABEL[currentAcc.endType] : "IN PROGRESS"}
                    color="var(--color-mustard)"
                    rot={-4}
                  />
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <Footer />
    </main>
  );
}
