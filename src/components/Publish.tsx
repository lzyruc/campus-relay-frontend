"use client";

import { submitTask } from "@/lib/publish-task";
import { errorText } from "@/lib/backend-api";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { CampusMap } from "@/components/CampusMap";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { Tag, Stamp } from "@/components/ui";
import { ITEM_TAGS, searchLocations, CAMPUS_INFO, type CampusLocation, type CampusKey } from "@/lib/campus";
import { CampusSwitcher } from "@/components/CampusSwitcher";
import { useCampus } from "@/lib/use-campus";
import { useCurrentAccount } from "@/lib/use-current-account";
import { describeWindow } from "@/lib/time-window";
import { MAX_REWARD, MIN_REWARD, REWARD_PRESETS } from "@/lib/constants";
import { RewardInput } from "@/components/RewardInput";
import { TimeWheel, useToday } from "@/components/TimeWheel";

/* ============================================================
   发布委托 —— 四段式 + 右侧实时更新的委托单
   ============================================================ */

const STEPS = [
  { n: "01", key: "route", label: "地点", en: "Route" },
  { n: "02", key: "parcel", label: "物品", en: "Parcel" },
  { n: "03", key: "time", label: "时间", en: "Time" },
  { n: "04", key: "reward", label: "报酬", en: "Reward" },
];

interface ItemDraft {
  id: number;
  name: string;
  category: string;
  desc: string;
  tags: string[];
  image: string | null;
}

const CATEGORIES = [
  "书籍",
  "学习资料",
  "快递",
  "文具",
  "日用品",
  "食物外卖",
  "衣物",
  "活动物资",
  "电子配件",
  "其他",
];

export function Publish() {
  const account = useCurrentAccount();
  const publishing = useRef(false);
  const [step, setStep] = useState(0);
  const [campus] = useCampus();
  const [pickup, setPickup] = useState<CampusLocation | null>(null);
  const [delivery, setDelivery] = useState<CampusLocation | null>(null);
  const [pickupDetail, setPickupDetail] = useState("");
  const [deliveryDetail, setDeliveryDetail] = useState("");
  const [items, setItems] = useState<ItemDraft[]>([
    { id: 1, name: "", category: "书籍", desc: "", tags: [], image: null },
  ]);
  /* 默认时间跟随轮盘的「今天」列表，保证轮盘一打开就是今天 */
  const today = useToday();
  const [availableRaw, setAvailableRaw] = useState("");
  const [deadlineRaw, setDeadlineRaw] = useState("");

  /* 用户没手动改过时用今天的默认时间；改过就以用户为准 */
  const available = availableRaw || (today ? `${today} 13:00` : "");
  const deadline = deadlineRaw || (today ? `${today} 18:00` : "");
  /* 窗口时长 = 截止时间 − 可取时间（跨天也正确） */
  const timeWindow = describeWindow(available, deadline);

  const [reward, setReward] = useState(12);
  const [published, setPublished] = useState(false);
  const publish = async () => {
    if (publishing.current) return;
    if (!pickup || !delivery) { window.alert("请先选择取送地点"); return; }
    publishing.current = true;
    try {
      const saved = await submitTask({ campus, title: items[0]?.name || "校园接力委托", pickupId: pickup.id, deliveryId: delivery.id,
        pickupDetail, deliveryDetail, reward, availableFrom: available, deadline, items });
      setPublished(true);
      if (saved.attachmentFailed) window.alert("委托已发布，部分图片上传失败");
    } catch (error) { window.alert(errorText(error)); }
    finally { publishing.current = false; }
  };

  const totalItems = useMemo(() => items.length, [items]);

  const next = () => {
    /* 时间没填全 / 截止早于可取 → 先停在时间步骤，提示检查 */
    if (step === 2 && !timeWindow.ok) return;
    setStep((s) => Math.min(3, s + 1));
  };
  const back = () => setStep((s) => Math.max(0, s - 1));

  return (
    <main className="min-h-svh bg-paper pt-16">
      <Nav />
      <div className="mx-auto max-w-[1700px] px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
          <div>
            <h1 className="font-display text-[22px] leading-none sm:text-[26px]">发布委托</h1>
            <div className="mt-1.5 font-mono-ui text-[10.5px] uppercase tracking-[0.14em] text-ink-3 sm:text-[10px] sm:tracking-[0.2em]">
              New commission · 一次四步 · {CAMPUS_INFO[campus].short}
            </div>
            <div className="mt-2.5">
              <CampusSwitcher compact onChange={() => { setPickup(null); setDelivery(null); }} />
            </div>
          </div>

          {/* 步骤条 —— 移动端横向滚动，避免溢出 */}
          <div className="no-scrollbar -mx-4 flex items-center gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {STEPS.map((s, i) => (
              <button
                key={s.key}
                onClick={() => setStep(i)}
                className={`group flex shrink-0 items-center gap-2 px-2 py-2 transition-colors ${
                  i === step ? "text-ink" : "text-ink-3 hover:text-ink-2"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono-ui text-[10px] transition-colors ${
                    i === step
                      ? "bg-brick text-paper"
                      : i < step
                        ? "bg-forest/15 text-forest"
                        : "border border-line text-ink-3"
                  }`}
                >
                  {i < step ? "✓" : s.n}
                </span>
                <span className="whitespace-nowrap font-sans text-[12.5px]">{s.label}</span>
                <span className="hidden whitespace-nowrap font-mono-ui text-[9px] uppercase tracking-[0.14em] opacity-55 sm:inline">
                  {s.en}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[1fr_400px]">
          {/* 左：表单 */}
          <div className="min-h-0 border border-ink/15 bg-paper p-4 sm:min-h-[560px] sm:p-8">
            <AnimatePresence mode="wait">
              {/* ---------- 发布成功 ---------- */}
              {published && (
                <motion.div
                  key="published"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className="flex min-h-[500px] flex-col items-center justify-center text-center"
                >
                  <Stamp text="FILED" color="var(--color-forest)" rot={-6} />
                  <h2 className="mt-7 font-display text-[28px] leading-tight">委托已发布</h2>
                  <p className="mt-3 max-w-[420px] text-[13px] leading-[2] text-ink-3">
                    报酬 ¥{reward} 已记录。附近的接单人会收到通知，接单后路线会自动排进清单，
                    双方确认完成后这笔钱计入接单人的累计接单报酬。
                  </p>
                  <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                    <Link
                      href="/hall"
                      className="group relative overflow-hidden bg-ink px-7 py-3 font-sans text-[13.5px] text-paper"
                    >
                      <span className="absolute inset-0 origin-bottom scale-y-0 bg-brick transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-y-100" />
                      <span className="relative z-10">去委托大厅看看</span>
                    </Link>
                    <button
                      onClick={() => {
                        setPublished(false);
                        setStep(0);
                      }}
                      className="border border-ink/25 px-7 py-3 font-sans text-[13.5px] text-ink-2 transition-colors hover:border-ink hover:bg-paper-2"
                    >
                      再发一单
                    </button>
                  </div>
                </motion.div>
              )}

              {/* ---------- 01 地点 ---------- */}
              {step === 0 && !published && (
                <motion.div
                  key="route"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.35 }}
                >
                  <h2 className="font-display text-[21px]">取物点与送达点</h2>
                  <p className="mt-1.5 text-[12.5px] text-ink-3">
                    先选一级地点（可搜索，也可以在地图上拖动定位点），再补充详细地址。
                  </p>

                  <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2">
                    <LocationPicker
                      label="取物地点"
                      tone="brick"
                      campus={campus}
                      value={pickup}
                      onChange={setPickup}
                      onDetail={setPickupDetail}
                      detail={pickupDetail}
                    />
                    <LocationPicker
                      label="送达地点"
                      tone="forest"
                      campus={campus}
                      value={delivery}
                      onChange={setDelivery}
                      onDetail={setDeliveryDetail}
                      detail={deliveryDetail}
                    />
                  </div>

                  {/* 地图预览 */}
                  <div className="relative mt-7 h-[300px] overflow-hidden border border-ink/15">
                    <CampusMap
                      campus={campus}
                      pickupId={pickup?.id}
                      deliveryId={delivery?.id}
                      showRoute={!!(pickup && delivery)}
                    />
                    <div className="pointer-events-none absolute left-3 top-3 bg-ink/90 px-2.5 py-1 font-mono-ui text-[9px] uppercase tracking-[0.18em] text-paper">
                      Route preview
                    </div>
                  </div>
                </motion.div>
              )}

              {/* ---------- 02 物品 ---------- */}
              {step === 1 && !published && (
                <motion.div
                  key="parcel"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.35 }}
                >
                  <h2 className="font-display text-[21px]">要带什么</h2>
                  <p className="mt-1.5 text-[12.5px] text-ink-3">
                    可以添加多件物品或帮办事项。每项单独填分类、图片和标签。
                  </p>

                  <div className="mt-7 space-y-4">
                    <AnimatePresence mode="popLayout">
                      {items.map((it, idx) => (
                        <motion.div
                          key={it.id}
                          layout
                          initial={{ opacity: 0, y: 16 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.96 }}
                          transition={{ duration: 0.3 }}
                          className="border border-line bg-paper-2/30 p-4"
                        >
                          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                            {/* 图片 */}
                            <label className="group relative flex h-[72px] w-[72px] shrink-0 cursor-pointer items-center justify-center border border-dashed border-ink/25 bg-paper transition-colors hover:border-brick sm:h-[84px] sm:w-[84px]">
                              {it.image ? (
                                // 用户本地选择的图片，blob: URL 无法被 next/image 优化
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={it.image} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <span className="flex flex-col items-center gap-1 text-ink-3">
                                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3">
                                    <path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" />
                                    <circle cx="12" cy="13.5" r="3.2" />
                                  </svg>
                                  <span className="font-mono-ui text-[8.5px]">上传</span>
                                </span>
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) {
                                    const url = URL.createObjectURL(f);
                                    setItems((prev) =>
                                      prev.map((p) => (p.id === it.id ? { ...p, image: url } : p)),
                                    );
                                  }
                                }}
                              />
                            </label>

                            <div className="flex-1 space-y-3">
                              <div className="flex items-center gap-3">
                                <span className="font-mono-ui text-[10px] text-ink-3">
                                  #{idx + 1}
                                </span>
                                <input
                                  value={it.name}
                                  onChange={(e) =>
                                    setItems((prev) =>
                                      prev.map((p) =>
                                        p.id === it.id ? { ...p, name: e.target.value } : p,
                                      ),
                                    )
                                  }
                                  placeholder="物品 / 事项名称，如：线性代数教材"
                                  className="flex-1 border-b border-ink/20 bg-transparent py-2 font-sans text-[14px] outline-none transition-colors placeholder:text-ink-3/40 focus:border-brick"
                                />
                                {items.length > 1 && (
                                  <button
                                    onClick={() =>
                                      setItems((prev) => prev.filter((p) => p.id !== it.id))
                                    }
                                    className="-mr-1 shrink-0 px-2 py-2 font-mono-ui text-[10.5px] text-ink-3 transition-colors hover:text-brick"
                                  >
                                    移除
                                  </button>
                                )}
                              </div>

                              {/* 品类 */}
                              <div className="flex flex-wrap gap-1.5">
                                {CATEGORIES.map((c) => (
                                  <button
                                    key={c}
                                    onClick={() =>
                                      setItems((prev) =>
                                        prev.map((p) =>
                                          p.id === it.id ? { ...p, category: c } : p,
                                        ),
                                      )
                                    }
                                    className={`min-h-[34px] rounded-full border px-3 py-1.5 font-sans text-[11.5px] transition-all duration-300 ${
                                      it.category === c
                                        ? "border-brick bg-brick/12 text-brick"
                                        : "border-line text-ink-3 hover:border-ink/40"
                                    }`}
                                  >
                                    {c}
                                  </button>
                                ))}
                              </div>

                              {/* 标签 */}
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono-ui text-[9.5px] uppercase tracking-[0.14em] text-ink-3">
                                  标签
                                </span>
                                {ITEM_TAGS.map((t) => {
                                  const on = it.tags.includes(t);
                                  return (
                                    <button
                                      key={t}
                                      onClick={() =>
                                        setItems((prev) =>
                                          prev.map((p) =>
                                            p.id === it.id
                                              ? {
                                                  ...p,
                                                  tags: on
                                                    ? p.tags.filter((x) => x !== t)
                                                    : [...p.tags, t],
                                                }
                                              : p,
                                          ),
                                        )
                                      }
                                      className={`rounded-xs border px-2.5 py-1 font-sans text-[11.5px] transition-all duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] ${
                                        on
                                          ? "scale-105 border-mustard bg-mustard/18 text-mustard-deep"
                                          : "border-line text-ink-3 hover:border-mustard/60 hover:text-mustard-deep"
                                      }`}
                                    >
                                      {t}
                                    </button>
                                  );
                                })}
                              </div>

                              <input
                                value={it.desc}
                                onChange={(e) =>
                                  setItems((prev) =>
                                    prev.map((p) => (p.id === it.id ? { ...p, desc: e.target.value } : p)),
                                  )
                                }
                                placeholder="详细描述：注意事项、位置、颜色尺码等"
                                className="w-full border-b border-ink/20 bg-transparent py-1.5 font-sans text-[13px] outline-none transition-colors placeholder:text-ink-3/40 focus:border-brick"
                              />
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>

                  <button
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        {
                          id: Date.now(),
                          name: "",
                          category: "书籍",
                          desc: "",
                          tags: [],
                          image: null,
                        },
                      ])
                    }
                    className="mt-4 flex w-full items-center justify-center gap-2 border border-dashed border-ink/25 py-3 font-sans text-[13px] text-ink-3 transition-colors hover:border-brick hover:text-brick"
                  >
                    <span className="font-mono-ui text-[15px]">+</span>
                    再加一件物品
                  </button>
                </motion.div>
              )}

              {/* ---------- 03 时间 ---------- */}
              {step === 2 && !published && (
                <motion.div
                  key="time"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.35 }}
                >
                  <h2 className="font-display text-[21px]">时间窗口</h2>
                  <p className="mt-1.5 text-[12.5px] text-ink-3">
                    开始时间代表东西已经备好、可以去取。截止时间是你希望送达的最晚时间。
                  </p>

                  <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <TimeField
                      label="开始时间 · 可取"
                      hint="物品已准备好"
                      value={available}
                      onChange={setAvailableRaw}
                    />
                    <TimeField
                      label="截止时间 · 送达"
                      hint="最晚送达时间"
                      value={deadline}
                      onChange={setDeadlineRaw}
                    />
                  </div>

                  {/* 时间轴可视化 */}
                  <div className="mt-8 border border-line bg-paper-2/30 p-5">
                    <div className="font-mono-ui text-[9.5px] uppercase tracking-[0.2em] text-ink-3">
                      Time window
                    </div>
                    <div className="mt-4 flex items-center gap-0">
                      <div className="flex flex-col items-center">
                        <span className="h-3 w-3 rounded-full border-2 border-brick bg-paper" />
                        <span className="mt-2 font-mono-ui text-[10px] text-brick">{available.slice(11)}</span>
                        <span className="font-mono-ui text-[9px] text-ink-3">可取</span>
                      </div>
                      <div className="mx-3 h-px flex-1 bg-gradient-to-r from-brick to-forest" />
                      <div className="flex flex-col items-center">
                        <span className="h-3 w-3 rounded-full border-2 border-forest bg-paper" />
                        <span className="mt-2 font-mono-ui text-[10px] text-forest">{deadline.slice(11)}</span>
                        <span className="font-mono-ui text-[9px] text-ink-3">送达</span>
                      </div>
                    </div>
                    <div className="mt-5 border-t border-line pt-4 font-mono-ui text-[10px] text-ink-3">
                      {timeWindow.ok ? (
                        <>
                          窗口时长 <span className="text-brick">{timeWindow.text}</span> · 足够代理者安排一次往返
                        </>
                      ) : (
                        <span className="text-brick">{timeWindow.text}</span>
                      )}
                    </div>
                  </div>

                  <div className="mt-6 border border-lilac/35 bg-lilac/8 p-4">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 font-mono-ui text-[11px] text-lilac-deep">i</span>
                      <p className="text-[12.5px] leading-[1.9] text-ink-2">
                        到截止时间仍未确认取物的委托会自动结束。已确认取物的订单可以继续送达和确认收货。
                        自动超时不会扣信誉分。
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* ---------- 04 报酬 ---------- */}
              {step === 3 && !published && (
                <motion.div
                  key="reward"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.35 }}
                >
                  <h2 className="font-display text-[18px] sm:text-[21px]">报酬</h2>
                  <p className="mt-1.5 text-[13px] text-ink-3">
                    由你自己定。发布后这一单就挂出来了，有人接单后金额即锁定；发布人也可以在你接单前把它收回来。
                  </p>

                  <div className="mt-6 flex items-baseline gap-2 sm:mt-8">
                    <span className="font-display text-[22px] text-brick sm:text-[26px]">¥</span>
                    <span className="font-display text-[clamp(40px,14vw,64px)] leading-none text-brick">
                      {reward}
                    </span>
                    <span className="font-mono-ui text-[12px] text-ink-3">元</span>
                  </div>

                  <input
                    type="range"
                    min={MIN_REWARD}
                    max={MAX_REWARD}
                    value={reward}
                    onChange={(e) => setReward(Number(e.target.value))}
                    className="mt-6 h-11 w-full accent-[#C86F58]"
                  />
                  <div className="mt-1 flex justify-between font-mono-ui text-[10px] text-ink-3">
                    <span>1</span>
                    <span>50</span>
                    <span>100</span>
                    <span>150</span>
                    <span>{MAX_REWARD}</span>
                  </div>

                  {/* 自定义金额 */}
                  <div className="mt-4 flex items-center gap-3">
                    <label
                      htmlFor="reward-custom"
                      className="shrink-0 font-mono-ui text-[10px] uppercase tracking-[0.16em] text-ink-3"
                    >
                      自定义金额
                    </label>
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 border border-line bg-paper-2/40 px-3 py-2">
                      <span className="font-display text-[15px] text-brick">¥</span>
                      <RewardInput
                        id="reward-custom"
                        value={reward}
                        onChange={setReward}
                        className="min-w-0 flex-1 bg-transparent font-display text-[15px] text-ink outline-none"
                      />                      <span className="shrink-0 font-mono-ui text-[10px] text-ink-3">
                        上限 {MAX_REWARD}
                      </span>
                    </div>
                  </div>

                  {/* 快捷金额 */}
                  <div className="mt-5 flex flex-wrap gap-2">
                    {REWARD_PRESETS.map((v) => (
                      <button
                        key={v}
                        onClick={() => setReward(v)}
                        className={`min-h-[40px] border px-4 py-2 font-mono-ui text-[12.5px] transition-all duration-300 sm:min-h-0 sm:px-3.5 sm:py-1.5 sm:text-[12px] ${
                          reward === v
                            ? "border-brick bg-brick/12 text-brick"
                            : "border-line text-ink-3 hover:border-ink/40"
                        }`}
                      >
                        ¥{v}
                      </button>
                    ))}
                  </div>

                  {/* 报酬追加记录 —— 新发布的委托没有追加，只有实际发生过追加才显示 */}
                  <div className="mt-8 border border-line bg-paper-2/30 p-4">
                    <div className="font-mono-ui text-[9.5px] uppercase tracking-[0.2em] text-ink-3">
                      报酬追加记录
                    </div>
                    <div className="mt-3 space-y-2">
                      <div className="flex items-center gap-3 font-mono-ui text-[11px]">
                        <span className="text-ink-3">刚刚</span>
                        <span className="text-ink-2">初始设定</span>
                        <span className="ml-auto text-brick">¥{reward}</span>
                      </div>
                    </div>
                    <p className="mt-3 border-t border-line pt-3 font-mono-ui text-[10px] text-ink-3">
                      有人接单之前可以继续追加；接单之后金额锁定，不能再改。
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 导航 */}
            {!published && (
            <div className="mt-9 flex items-center justify-between gap-3 border-t border-line pt-6">
              <button
                onClick={back}
                disabled={step === 0}
                className="-ml-2 min-h-[44px] px-2 font-sans text-[13px] text-ink-3 transition-colors enabled:hover:text-ink disabled:opacity-30"
              >
                ← 上一步
              </button>
              {step < 3 ? (
                <button
                  onClick={next}
                  disabled={step === 2 && !timeWindow.ok}
                  className="group relative overflow-hidden bg-ink px-5 py-3 font-sans text-[13.5px] text-paper transition-opacity disabled:cursor-not-allowed disabled:opacity-40 sm:px-7"
                >
                  <span className="absolute inset-0 origin-bottom scale-y-0 bg-brick transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-y-100" />
                  <span className="relative z-10">下一步</span>
                </button>
              ) : (
                <button
                  onClick={publish}
                  className="group relative overflow-hidden bg-brick px-5 py-3 font-sans text-[13.5px] text-paper sm:px-7"
                >
                  <span className="absolute inset-0 origin-bottom scale-y-0 bg-forest transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-y-100" />
                  <span className="relative z-10">确认发布 · ¥{reward}</span>
                </button>
              )}
            </div>
            )}
          </div>

          {/* 右：实时委托单 */}
          <aside className="xl:sticky xl:top-20 xl:h-fit">
            <div className="border border-ink/20 bg-paper shadow-[0_24px_60px_-34px_rgba(32,44,42,0.5)]">
              <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <span className="font-mono-ui text-[9.5px] uppercase tracking-[0.22em] text-ink-3">
                  Campus Relay / Waybill
                </span>
                <Tag tone="brick">待接单</Tag>
              </div>

              <div className="px-5 py-5">
                <div className="font-display text-[26px] leading-none tracking-tight">
                  CR—{String(2481 + items.length).padStart(6, "0")}
                </div>

                {/* 路线 */}
                <div className="mt-5 space-y-3">
                  <RouteRow
                    tone="brick"
                    label="取物地点"
                    name={pickup?.name ?? "尚未选择"}
                    detail={pickupDetail}
                    placeholder="楼栋公共区域入口附近"
                  />
                  <div className="ml-[5px] h-5 border-l border-dashed border-ink/25" />
                  <RouteRow
                    tone="forest"
                    label="送达地点"
                    name={delivery?.name ?? "尚未选择"}
                    detail={deliveryDetail}
                    placeholder="楼栋外公共交接区域"
                  />
                </div>

                {/* 物品 */}
                <div className="mt-6 border-t border-line pt-5">
                  <div className="font-mono-ui text-[9.5px] uppercase tracking-[0.2em] text-ink-3">
                    物品 / 事项清单
                  </div>
                  <div className="mt-2.5 space-y-2">
                    {items.map((it) => (
                      <div key={it.id} className="flex items-start gap-2">
                        <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-brick" />
                        <div className="min-w-0 flex-1">
                          <div className="font-sans text-[13px]">
                            {it.name || <span className="text-ink-3/50">未命名物品</span>}
                          </div>
                          <div className="mt-0.5 font-mono-ui text-[9.5px] text-ink-3">
                            {it.category}
                            {it.tags.length ? ` · ${it.tags.join(" / ")}` : ""}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 font-mono-ui text-[9.5px] text-ink-3">
                    共 {totalItems} 件
                  </div>
                </div>

                {/* 时间 */}
                <div className="mt-5 border-t border-line pt-5">
                  <div className="font-mono-ui text-[9.5px] uppercase tracking-[0.2em] text-ink-3">
                    时间
                  </div>
                  <div className="mt-2 space-y-1 font-mono-ui text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-ink-3">可取</span>
                      <span className="text-brick">{available}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-3">截止送达</span>
                      <span className="text-forest">{deadline}</span>
                    </div>
                  </div>
                </div>

                {/* 报酬 */}
                <div className="mt-5 border-t border-line pt-5">
                  <div className="font-mono-ui text-[9.5px] uppercase tracking-[0.2em] text-ink-3">
                    当前报酬
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="font-mono-ui text-[14px] text-brick">¥</span>
                    <span className="font-display text-[38px] leading-none text-brick">
                      {reward.toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-3 space-y-1 font-mono-ui text-[10px] text-ink-3">
                    <div className="flex justify-between">
                      <span>初始报酬</span>
                      <span className="text-ink-2">{reward}.00</span>
                    </div>
                    <div className="flex justify-between">
                      <span>追加报酬</span>
                      <span className="text-ink-2">0.00</span>
                    </div>
                    <div className="flex justify-between border-t border-line pt-1">
                      <span>接单后累计接单报酬</span>
                      <span className="text-mustard-deep">¥{reward}.00</span>
                    </div>
                  </div>
                </div>

                <div className="ticket-tear mt-5 h-[6px] w-full bg-ink/8" />

                <div className="mt-4 flex items-center justify-between">
                  <span className="font-mono-ui text-[9.5px] text-ink-3">
                    发布人 {account?.studentId ?? "登录后显示学号"}
                  </span>
                  <Stamp
                    text={published ? "FILED" : "DRAFT"}
                    color={published ? "var(--color-forest)" : "var(--color-ink-3)"}
                    rot={-5}
                  />
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <Footer />
    </main>
  );
}

/* ---------- 地点选择器 ---------- */

function LocationPicker({
  label,
  tone,
  campus,
  value,
  onChange,
  detail,
  onDetail,
}: {
  label: string;
  tone: "brick" | "forest";
  campus: CampusKey;
  value: CampusLocation | null;
  onChange: (v: CampusLocation | null) => void;
  detail: string;
  onDetail: (v: string) => void;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const results = q ? searchLocations(q, campus).slice(0, 6) : [];

  return (
    <div className="border border-line bg-paper-2/25 p-4">
      <div className="flex items-center gap-2">
        <span
          className={`h-2 w-2 rounded-full ${tone === "brick" ? "bg-brick" : "bg-forest"}`}
        />
        <span className="font-mono-ui text-[10px] uppercase tracking-[0.18em] text-ink-3">
          {label}
        </span>
      </div>

      {value ? (
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate font-display text-[16px] sm:text-[17px]">{value.name}</span>
            <button
              onClick={() => onChange(null)}
              className="shrink-0 px-2 py-2 font-mono-ui text-[10.5px] text-ink-3 transition-colors hover:text-brick"
            >
              重选
            </button>
          </div>
          <div className="mt-1 font-mono-ui text-[10px] text-ink-3">
            {value.type} · {value.lon.toFixed(4)}°E, {value.lat.toFixed(4)}°N
          </div>
        </div>
      ) : (
        <div className="relative mt-3">
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder="搜索校内地点或别名"
            className="w-full border-b border-ink/25 bg-transparent py-2.5 font-sans text-[13.5px] outline-none transition-colors placeholder:text-ink-3/40 focus:border-brick"
          />
          {open && results.length > 0 && (
            <div className="absolute inset-x-0 top-full z-20 mt-1 border border-line bg-paper shadow-lg">
              {results.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    onChange(r);
                    setQ("");
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left transition-colors hover:bg-paper-2"
                >
                  <span className="font-sans text-[13px]">{r.name}</span>
                  <span className="font-mono-ui text-[9.5px] text-ink-3">{r.type}</span>
                  <span className="ml-auto font-mono-ui text-[9px] text-ink-3/60">
                    {r.aliases[0]}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <input
        value={detail}
        onChange={(e) => onDetail(e.target.value)}
        placeholder="详细地址（楼层、房间号、交接位置）"
        className="mt-3 w-full border-b border-ink/20 bg-transparent py-2.5 font-sans text-[13px] outline-none transition-colors placeholder:text-ink-3/40 focus:border-ink"
      />
    </div>
  );
}

function RouteRow({
  tone,
  label,
  name,
  detail,
  placeholder,
}: {
  tone: "brick" | "forest";
  label: string;
  name: string;
  detail: string;
  placeholder: string;
}) {
  return (
    <div className="flex gap-3">
      <span
        className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] text-paper ${
          tone === "brick" ? "bg-brick" : "bg-forest"
        }`}
      >
        {tone === "brick" ? "取" : "送"}
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-mono-ui text-[9px] uppercase tracking-[0.16em] text-ink-3">
          {label}
        </div>
        <div
          className={`mt-0.5 truncate font-display text-[15px] ${
            name === "尚未选择" ? "text-ink-3/50" : ""
          }`}
        >
          {name}
        </div>
        <div className="truncate font-mono-ui text-[9.5px] text-ink-3">
          {detail || placeholder}
        </div>
      </div>
    </div>
  );
}

function TimeField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="border border-line bg-paper-2/25 p-4">
      <div className="font-mono-ui text-[10px] uppercase tracking-[0.16em] text-ink-3">
        {label}
      </div>
      <div className="mt-1 font-mono-ui text-[9.5px] text-ink-3/70">{hint}</div>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-3 w-full border-b border-ink/20 bg-transparent py-2.5 font-mono-ui text-[15px] outline-none transition-colors focus:border-brick"
      />
      {/* 轮盘选择 —— 除了输入，还可以拨轮盘 */}
      <div className="mt-3">
        <TimeWheel value={value} onChange={onChange} />
      </div>
    </div>
  );
}
