"use client";

import { useBackendData } from "@/lib/backend-data";

import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { CampusMap } from "./CampusMap";
import { Tag, Stamp, Reveal, SectionNum } from "./ui";
import { CampusSwitcher } from "./CampusSwitcher";
import { CampusTag } from "./CampusTag";
import {
  tasksOfCampus,
  zonesOfCampus,
  locationsOfCampus,
  getLocation,
  orderStateOfTask,
  orderStateTone,
  ORDER_STATE_LABEL,
} from "@/lib/campus";
import { useCampus } from "@/lib/use-campus";
import { zoneColor } from "@/lib/map-colors";
import { LoadMore } from "@/components/LoadMore";
import { useLoadMore } from "@/lib/use-load-more";
import { useNow } from "@/lib/use-now";
import { SpringWord } from "./Interactions";

export function Discovery() {
  useBackendData();
  const [campus] = useCampus();
  const [active, setActive] = useState<string | null>(null);
  const now = useNow();
  const campusTasks = useMemo(() => tasksOfCampus(campus), [campus]);
  const sorted = campusTasks.filter((task) => (!active || task.zone === active) && orderStateOfTask(task, now) === "UNACCEPTED").sort((a, b) => b.reward - a.reward);

  /* 分页加载 */
  const paged = useLoadMore(sorted);

  return (
    <section className="relative py-16 sm:py-20 lg:py-32">
      <div className="tint-paper pointer-events-none absolute inset-0" />
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8">
        <Reveal>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SectionNum n="04" label="平台上正在发生什么" en="Whats happening" />
            <CampusSwitcher compact />
          </div>
        </Reveal>

        <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_auto] lg:items-end lg:gap-8">
          <Reveal delay={0.1}>
            <h2 className="max-w-[26ch] font-display text-[clamp(1.7rem,7vw,3.2rem)] leading-[1.16] tracking-tight text-balance sm:text-[clamp(1.9rem,4vw,3.2rem)]">
              每一笔需求，
              <br />
              <SpringWord color="var(--color-brick)">都是有人在等。</SpringWord>
            </h2>
          </Reveal>
          <Reveal delay={0.2}>
            <p className="max-w-[24rem] text-[14px] leading-[2] text-ink-2">
              彩色气泡里是该区域当前待接的单量。点开气泡，右手边就是这些单子，按报酬从高到低排好。
            </p>
          </Reveal>
        </div>

        <div className="mt-9 grid grid-cols-1 gap-5 sm:mt-14 lg:grid-cols-[1.35fr_1fr]">
          <Reveal>
            <div className="relative h-[300px] overflow-hidden border border-ink/15 bg-paper sm:h-[440px] lg:h-[540px]">
              <CampusMap campus={campus} showBubbles interactive onBubbleClick={setActive} highlightZone={active} />
              <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5 sm:left-4 sm:top-4">
                <div className="bg-ink/90 px-3 py-1.5 font-mono-ui text-[10px] uppercase tracking-[0.14em] text-paper sm:text-[9.5px] sm:tracking-[0.2em]">
                  Campus / 待接委托
                </div>
                <div className="bg-paper/90 px-3 py-1 font-mono-ui text-[9.5px] text-ink-3 backdrop-blur-sm">
                  {locationsOfCampus(campus).length} 个地点 · {zonesOfCampus(campus).length} 个聚合区域
                </div>
              </div>
              <div className="pointer-events-none absolute bottom-4 right-4">
                <Stamp text="LIVE" color="var(--color-brick)" rot={8} />
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.12}>
            {/* 列表列 —— 高度受控，内部滚动，避免首页被拉得很长 */}
            <div className="flex max-h-[560px] flex-col border border-ink/15 bg-paper lg:max-h-[540px]">
              <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <span className="font-display text-[15px]">附近待接任务</span>
                <span className="font-mono-ui text-[9.5px] uppercase tracking-[0.18em] text-ink-3">
                  按报酬排序 ↓
                </span>
              </div>
              <div className="flex-1 divide-y divide-line overflow-y-auto">
                {paged.visible.map((t, i) => {
                  const state = orderStateOfTask(t, now);
                  return (
                  <motion.a
                    key={t.id}
                    href={`/order/${t.id}`}
                    initial={{ opacity: 0, x: 18 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.5, delay: i * 0.05 }}
                    onMouseEnter={() => setActive(t.zone)}
                    onMouseLeave={() => setActive(null)}
                    className="group relative block px-5 py-4 transition-colors hover:bg-paper-2/70"
                  >
                    <span
                      className="absolute left-0 top-0 h-full w-[3px] origin-top scale-y-0 transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-y-100"
                      style={{ background: zoneColor(t.zone).dot }}
                    />
                    <div className="flex items-start justify-between gap-2 sm:gap-4">
                      <div className="min-w-0">
                        <div className="font-sans text-[13.5px] leading-snug transition-colors group-hover:text-brick">
                          {t.title}
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5 font-mono-ui text-[10px] text-ink-3">
                          <span className="shrink-0 text-brick">取</span>
                          <span className="min-w-0 truncate">{getLocation(t.pickupId)?.name}</span>
                          <span className="shrink-0 text-ink-3/50">→</span>
                          <span className="shrink-0 text-forest">送</span>
                          <span className="min-w-0 truncate">{getLocation(t.deliveryId)?.name}</span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-display text-[19px] leading-none text-brick sm:text-[22px]">
                          ¥{t.reward}
                        </div>
                        <div className="mt-1 font-mono-ui text-[9.5px] text-ink-3">{t.deadline}</div>
                      </div>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {t.items.slice(0, 2).map((it) => (
                        <Tag key={it.id} tone="default">
                          {it.name}
                          {it.count > 1 ? ` ×${it.count}` : ""}
                        </Tag>
                      ))}
                      {t.items.flatMap((i) => i.tags).slice(0, 2).map((tg, ti) => (
                        <Tag key={`${tg}-${ti}`} tone="brick">{tg}</Tag>
                      ))}
                      <Tag tone={orderStateTone(state)}>{ORDER_STATE_LABEL[state]}</Tag>
                      <CampusTag campus={t.campus} />
                    </div>
                  </motion.a>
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
              <div className="border-t border-line p-4">
                <Link href="/hall"
                  className="flex min-h-[44px] items-center justify-center gap-2 border border-ink/25 px-3 py-3 font-sans text-[13px] transition-colors hover:border-ink hover:bg-ink hover:text-paper"
                >
                  查看全部 {campusTasks.filter((t) => t.status === "OPEN").length} 单
                  <span className="font-mono-ui text-[10px] opacity-50">→</span>
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
