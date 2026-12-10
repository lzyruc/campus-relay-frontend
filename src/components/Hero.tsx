"use client";

import { readBackendState, useBackendData } from "@/lib/backend-data";

import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { CampusMap } from "./CampusMap";
import { Marquee } from "./Nav";
import { Stamp, Tag } from "./ui";
import { SpringWord } from "./Interactions";
import { TASKS, getLocation } from "@/lib/campus";
import { LOCATIONS, CAMPUS_INFO, tasksOfCampus } from "@/lib/campus";
import { CampusSwitcher } from "./CampusSwitcher";
import { useCampus } from "@/lib/use-campus";

/* ============================================================
   01 / HERO —— 校园地图为主视觉
   ============================================================ */

export function Hero() {
  useBackendData();
  const [campus] = useCampus();
  const { stats } = readBackendState();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const yMap = useTransform(scrollYProgress, [0, 1], [0, 140]);
  const yText = useTransform(scrollYProgress, [0, 1], [0, -60]);
  const opacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  return (
    <section ref={ref} className="relative min-h-[100svh] overflow-hidden pt-16">
      {/* 背景层：纸纹 + 坐标网格 */}
      <div className="paper-grid pointer-events-none absolute inset-0 opacity-70" />
      <div className="pointer-events-none absolute -right-[12%] top-[6%] h-[720px] w-[720px] rounded-full bg-[radial-gradient(circle,rgba(211,168,95,0.14),transparent_68%)]" />
      <div className="pointer-events-none absolute -left-[8%] bottom-[2%] h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(72,99,85,0.13),transparent_66%)]" />
      <div className="pointer-events-none absolute -right-[4%] bottom-[6%] h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(200,111,88,0.11),transparent_68%)]" />
      <div className="pointer-events-none absolute left-[38%] top-[2%] h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(109,132,164,0.10),transparent_68%)]" />

      <div className="relative mx-auto grid min-h-[calc(100svh-4rem)] max-w-[1600px] grid-cols-1 items-center gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-6">
        {/* --- 左：标题 --- */}
        <motion.div style={{ y: yText, opacity }} className="relative z-10 order-2 lg:order-1">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.15 }}
            className="mb-7 flex items-center gap-3"
          >
            <span className="font-mono-ui text-[10px] uppercase tracking-[0.32em] text-ink-3">
              {CAMPUS_INFO[campus].short} · 物品代领
            </span>
            <CampusSwitcher compact />
            <span className="h-px w-8 bg-line" />
            <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-brick">
              Est. 2026
            </span>
          </motion.div>

          <h1 className="font-display text-[clamp(2.1rem,8.5vw,5.6rem)] leading-[1.02] tracking-[-0.035em] sm:text-[clamp(2.6rem,6.4vw,5.6rem)]">
            <motion.span
              className="block"
              initial={{ opacity: 0, y: 34, filter: "blur(10px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 1, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <SpringWord color="var(--color-forest)">校园很大，</SpringWord>
            </motion.span>
            <motion.span
              className="block"
              initial={{ opacity: 0, y: 34, filter: "blur(10px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 1, delay: 0.34, ease: [0.22, 1, 0.36, 1] }}
            >
              但
            </motion.span>
            <motion.span
              className="block"
              initial={{ opacity: 0, y: 34, filter: "blur(10px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 1, delay: 0.44, ease: [0.22, 1, 0.36, 1] }}
            >
              <SpringWord color="var(--color-brick)">帮忙</SpringWord>
            </motion.span>
            <motion.span
              className="block"
              initial={{ opacity: 0, y: 34, filter: "blur(10px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 1, delay: 0.54, ease: [0.22, 1, 0.36, 1] }}
            >
              可以很近。
            </motion.span>
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.66 }}
            className="mt-6 max-w-[22rem] text-[14.5px] leading-[1.8] text-ink-2 text-pretty sm:mt-8 sm:max-w-[30rem] sm:text-[15px] sm:leading-[1.95]"
          >
            从一份文件、一袋书，到一件临时需要送达的东西。
            发布委托，让路过的人帮你完成下一段路。
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.8 }}
            className="mt-8 flex flex-col items-stretch gap-3 sm:mt-10 sm:flex-row sm:flex-wrap sm:items-center"
          >
            <Link href="/publish"
              className="group relative inline-flex items-center justify-center gap-3 overflow-hidden bg-ink px-5 py-3.5 font-sans text-[13.5px] text-paper sm:px-7 sm:py-4 sm:text-[14px]"
            >
              <span className="absolute inset-0 origin-bottom scale-y-0 bg-brick transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-y-100" />
              <span className="relative z-10">发布一份委托</span>
              <span className="relative z-10 font-mono-ui text-[11px] opacity-55 transition-transform duration-500 group-hover:translate-x-1">
                →
              </span>
            </Link>
            <Link href="/hall"
              className="inline-flex items-center justify-center gap-3 border border-ink/30 px-5 py-3.5 font-sans text-[13.5px] text-ink transition-colors duration-400 hover:border-ink hover:bg-ink hover:text-paper sm:px-7 sm:py-4 sm:text-[14px]"
            >
              查看附近任务
              <span className="font-mono-ui text-[11px] opacity-45">⌖</span>
            </Link>
          </motion.div>

          {/* 数据条 */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 1 }}
            className="mt-9 grid max-w-[34rem] grid-cols-3 gap-3 border-t border-line pt-5 sm:mt-14 sm:gap-6 sm:pt-7"
          >
            {[
              { k: tasksOfCampus(campus).length.toLocaleString("en-US"), l: "在册委托", s: "Task" },
              { k: LOCATIONS.length.toLocaleString("en-US"), l: "校园地点", s: "Locations" },
              { k: stats.students.toLocaleString("en-US"), l: "注册用户", s: "Students" },
            ].map((s) => (
              <div key={s.l} className="min-w-0">
                <div className="font-display text-[clamp(20px,6vw,26px)] leading-none text-ink">{s.k}</div>
                <div className="mt-2 font-mono-ui text-[9px] uppercase tracking-[0.12em] text-ink-3 sm:text-[9.5px] sm:tracking-[0.2em]">{s.l}</div>
                <div className="font-mono-ui text-[8.5px] uppercase tracking-[0.12em] text-ink-3/55 sm:tracking-[0.18em]">{s.s}</div>
              </div>
            ))}
          </motion.div>
        </motion.div>

        {/* --- 右：地图 + 手机橱窗 --- */}
        <motion.div
          style={{ y: yMap }}
          className="relative order-1 lg:order-2"
        >
          {/* 地图主体 —— 宽高比与 viewBox(1000×700) 一致，避免下方留白 */}
          <motion.div
            initial={{ opacity: 0, scale: 1.06, rotate: -1.2 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ duration: 1.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="relative aspect-[10/7] w-full overflow-hidden border border-ink/15 bg-paper shadow-[0_40px_100px_-50px_rgba(32,44,42,0.55)]"
          >
            {/* 主页封面为纯展示场景，不开启缩放平移 */}
            <CampusMap
              campus={campus}
              pickupId={campus === "tongzhou" ? 105 : 46}
              deliveryId={campus === "tongzhou" ? 115 : 3}
              showRoute
              showBubbles
              panZoom={false}
            />
            {/* 地图角标 */}
            <div className="pointer-events-none absolute left-4 top-4 flex flex-col gap-1.5">
              <div className="bg-ink/90 px-3 py-1.5 font-mono-ui text-[9.5px] uppercase tracking-[0.2em] text-paper">
                Campus / {campus === "tongzhou" ? "TZ" : "ZGC"}
              </div>
              <div className="bg-paper/90 px-3 py-1 font-mono-ui text-[9px] tracking-wide text-ink-3 backdrop-blur-sm">
                {CAMPUS_INFO[campus].center.lon.toFixed(4)}°E · {CAMPUS_INFO[campus].center.lat.toFixed(4)}°N
              </div>
            </div>
            <div className="pointer-events-none absolute bottom-4 right-4">
              <Stamp text="RUC · CAMPUS RELAY" color="var(--color-ink)" rot={-6} />
            </div>
          </motion.div>

          {/* 悬浮票据 —— 16:9 真实票据（锯齿撕边 + 穿孔 + 存根），压住地图左下角 */}
          <motion.div
            initial={{ opacity: 0, y: 30, rotate: 4 }}
            animate={{ opacity: 1, y: 0, rotate: -2.5 }}
            transition={{ duration: 1.1, delay: 0.9, ease: [0.22, 1, 0.36, 1] }}
            className="absolute -bottom-5 left-3 z-20 w-[230px] sm:-bottom-8 sm:left-[-30px] sm:w-[268px] lg:block"
          >
            <div className="ticket-real aspect-[16/9] w-full overflow-hidden bg-[#f7e6b4]/85 backdrop-blur-[3px] [--ticket-bg:#f7e6b4]">
              {/* 左侧主券 —— 移动端隐藏副券后不再需要右侧留白 */}
              <div className="relative flex h-full flex-col justify-between pl-[7%] pr-[27%] sm:pr-[27%] max-sm:pr-[5%]">
                {/* 顶部：品牌 + 单号 —— 单号不再贴右边缘，整体左移 */}
                <div className="flex items-baseline gap-4 pt-[9%]">
                  <span className="font-mono-ui text-[9px] uppercase leading-none tracking-[0.2em] text-ink-2">
                    Campus Relay
                  </span>
                  <span className="font-mono-ui text-[11px] leading-none tracking-[0.04em] text-brick">
                    CR—002481
                  </span>
                </div>

                {/* 中部：路线 + 金额 */}
                <div className="flex items-end justify-between gap-2">
                  {/* 路线：取 → 送 */}
                  <div className="min-w-0 flex-1 font-mono-ui text-[11px] leading-none text-ink">
                    <div className="flex items-center gap-[5px]">
                      <span className="flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-full bg-brick text-[9px] leading-none text-paper">
                        取
                      </span>
                      <span className="truncate">图书馆</span>
                    </div>
                    <div className="my-[6px] ml-[8px] h-[14px] border-l border-dashed border-ink/40" />
                    <div className="flex items-center gap-[5px]">
                      <span className="flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[2px] bg-forest text-[9px] leading-none text-paper">
                        送
                      </span>
                      <span className="truncate">品园3楼</span>
                    </div>
                  </div>

                  {/* 金额 —— 右对齐但整体左移，不贴主券右边界 */}
                  <div className="shrink-0 pb-[2px] pr-[14px] text-right">
                    <div className="font-mono-ui text-[8.5px] uppercase leading-none tracking-[0.18em] text-ink-3">
                      Reward
                    </div>
                    <div className="mt-[4px] flex items-baseline justify-end gap-[1px]">
                      <span className="font-mono-ui text-[12px] leading-none text-ink-2">¥</span>
                      <span className="font-display text-[30px] leading-none text-brick">18</span>
                    </div>
                  </div>
                </div>

                {/* 底部：标签 */}
                <div className="flex gap-[5px] pb-[9%]">
                  <Tag tone="brick" className="text-[9.5px]">较重</Tag>
                  <Tag tone="lilac" className="text-[9.5px]">易折损</Tag>
                </div>
              </div>

              {/* 右侧副券（存根）—— 移动端票据较窄，隐藏副券以保证主券可读 */}
              <div className="ticket-stub absolute inset-y-0 right-0 hidden w-[27%] flex-col items-center justify-between py-[11%] sm:flex">
                <div className="font-mono-ui text-[8px] uppercase leading-none tracking-[0.16em] text-ink-2">
                  Stub
                </div>
                {/* 邮戳 */}
                <div className="flex h-[52px] w-[52px] -rotate-6 items-center justify-center rounded-full border-2 border-double border-ink/55">
                  <span className="font-mono-ui text-[7.5px] uppercase leading-[1.4] tracking-[0.06em] text-ink/75">
                    Picked
                    <br />
                    Up
                  </span>
                </div>
                <div className="text-center font-display text-[15px] leading-[1.2] text-ink/85">
                  NO. 07
                </div>
                <div className="font-mono-ui text-[8px] leading-none tracking-[0.14em] text-ink-3">
                  01/04
                </div>
              </div>

              {/* 穿孔：虚线 + 三个真圆孔，标出主券与存根的撕线 */}
              <div className="ticket-perf-line left-[73%]" />
              {[20, 50, 80].map((y) => (
                <span
                  key={y}
                  className="ticket-perf-hole"
                  style={{ left: "73%", top: `${y}%` }}
                />
              ))}
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}

/* ============================================================
   02 / 流动信息带
   ============================================================ */

const BAND_A = [
  "PICK UP", "DROP OFF", "CAMPUS LIFE", "HELP EACH OTHER",
  "从图书馆到宿舍", "一份文件", "两本教材", "一趟顺路",
];

const bandB = () => TASKS.slice(0, 8).map((t) => (
  <span key={t.id} className="flex items-center gap-2.5 whitespace-nowrap">
    <span className="font-mono-ui text-[11px] text-ink-3">
      {getLocation(t.pickupId)?.name} → {getLocation(t.deliveryId)?.name}
    </span>
    <span className="font-display text-[13px] text-brick">¥{t.reward}</span>
  </span>
));

export function InfoBands() {
  useBackendData();
  return (
    <section className="relative border-y border-ink/12 bg-paper-2/60 py-4">
      <Marquee
        items={BAND_A.map((b, i) => (
          <span
            key={i}
            className={`whitespace-nowrap font-mono-ui text-[11px] uppercase tracking-[0.26em] ${
              i % 3 === 1 ? "text-brick" : i % 3 === 2 ? "text-forest" : "text-ink-2"
            }`}
          >
            {b}
          </span>
        ))}
        duration={38}
        separator="·"
      />
      <div className="mt-2 border-t border-ink/10 pt-2">
        <Marquee
          items={bandB()}
          reverse
          duration={46}
          separator="—"
        />
      </div>
    </section>
  );
}
