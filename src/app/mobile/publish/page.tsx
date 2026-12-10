"use client";

import { submitTask, updateTask } from "@/lib/publish-task";
import { errorText } from "@/lib/backend-api";
import { useBackendData } from "@/lib/backend-data";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CampusMap } from "@/components/CampusMap";
import { CampusSwitcher } from "@/components/CampusSwitcher";
import {
  ITEM_TAGS,
  searchLocations,
  getLocation,
  getTask,
  parseCampus,
  type CampusLocation,
  type CampusKey,
} from "@/lib/campus";
import { useCampus } from "@/lib/use-campus";
import { MAX_REWARD, MIN_REWARD } from "@/lib/constants";
import {
  SERVICE_MODES,
  ERRAND_TYPES,
  parseServiceMode,
  type ServiceMode,
} from "@/lib/service-modes";
import { RewardInput } from "@/components/RewardInput";
import { describeWindow } from "@/lib/time-window";
import { MobileTimeWheel, useToday } from "@/components/TimeWheel";
import { ISearch, IClose, IAdd, ILocationDot } from "../icons";

/* ============================================================
   手机端发布委托 —— 4 步表单
   地点 / 物品 / 时间 / 报酬
   字段与业务校验全部保留，仅改变布局。
   ============================================================ */

const STEPS = [
  { n: "01", key: "route", label: "地点" },
  { n: "02", key: "parcel", label: "物品" },
  { n: "03", key: "time", label: "时间" },
  { n: "04", key: "reward", label: "报酬" },
];

/** 校园帮办时第二步的标题换成「需求」，其余步骤共用 */
const STEP_PARCEL_LABEL: Record<ServiceMode, string> = {
  pickup: "物品",
  errand: "需求",
};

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

interface ItemDraft {
  id: number;
  serverId?: number;
  name: string;
  category: string;
  desc: string;
  tags: string[];
  image: string | null;
}

export default function MobilePublish() {
  return (
    <Suspense fallback={<div className="m-shell" />}>
      <MobilePublishInner />
    </Suspense>
  );
}

function MobilePublishInner() {
  const router = useRouter();
  const publishing = useRef(false);
  const sp = useSearchParams();
  const [savedCampus] = useCampus();
  const [campusOverride, setCampusOverride] = useState<CampusKey | null>(null);
  const campus = campusOverride ?? (sp.get("campus") ? parseCampus(sp.get("campus")) : savedCampus);
  useBackendData();

  /* ---------- 首页带过来的预填参数（URL query） ---------- */
  const pId = Number(sp.get("pickup"));
  const dId = Number(sp.get("delivery"));
  const preCategory = sp.get("category");
  const service = parseServiceMode(sp.get("service"));
  const preErrandType = sp.get("errandType");
  const prePickup = pId ? (getLocation(pId) ?? null) : null;
  const preDelivery = dId ? (getLocation(dId) ?? null) : null;
  const editId = Number(sp.get("edit")) || 0;
  const editing = editId > 0;
  const editingTask = editing ? getTask(editId) : undefined;
  /* 帮办模式默认归到「其他」，避免误标成书籍 */
  const initCategory = preCategory ?? (service === "errand" ? "其他" : "书籍");

  /* ---------- 表单状态 ---------- */
  /* 首页带过来的地点只是预填：仍从「地点」这一步开始，
     让用户确认校内位置并补写楼层、房间号等详细地址。 */
  const [step, setStep] = useState(0);
  const [pickup, setPickup] = useState<CampusLocation | null>(prePickup);
  const [delivery, setDelivery] = useState<CampusLocation | null>(preDelivery);
  const [pickupDetail, setPickupDetail] = useState("");
  const [deliveryDetail, setDeliveryDetail] = useState("");
  const [items, setItems] = useState<ItemDraft[]>([
    { id: 1, name: "", category: initCategory, desc: "", tags: [], image: null },
  ]);
  const [errandType, setErrandType] = useState<string | null>(preErrandType);
  const [availableRaw, setAvailableRaw] = useState("");
  const [deadlineRaw, setDeadlineRaw] = useState("");
  const [reward, setReward] = useState(12);
  const [published, setPublished] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const editLoaded = useRef(false);

  useEffect(() => {
    if (!editing || !editingTask || editLoaded.current) return;
    setPickup(getLocation(editingTask.pickupId) ?? null);
    setDelivery(getLocation(editingTask.deliveryId) ?? null);
    setPickupDetail(editingTask.pickupDetail);
    setDeliveryDetail(editingTask.deliveryDetail);
    setItems(
      editingTask.items.map((item) => ({
        id: item.id,
        serverId: item.id,
        name: item.name,
        category: item.category,
        desc: item.desc,
        tags: item.tags,
        image: null,
      })),
    );
    setAvailableRaw(editingTask.availableFrom);
    setDeadlineRaw(editingTask.deadline);
    setReward(editingTask.reward);
    setCustomTitle(editingTask.title);
    editLoaded.current = true;
  }, [editing, editingTask]);

  const publish = async () => {
    if (publishing.current) return;
    if (!pickup || !delivery) { window.alert("请先选择取送地点"); return; }
    publishing.current = true;
    try {
      const draft = { campus, title: customTitle || errandType || items[0]?.name || "校园接力委托", pickupId: pickup.id, deliveryId: delivery.id,
        pickupDetail, deliveryDetail, reward, availableFrom: available, deadline, items };
      const saved = editing
        ? await updateTask(editId, draft)
        : await submitTask(draft);
      setPublished(true);
      if (saved.attachmentFailed) {
        window.alert(editing ? "委托已更新，部分图片上传失败" : "委托已发布，部分图片上传失败");
      }
    } catch (error) { window.alert(errorText(error)); }
    finally { publishing.current = false; }
  };

  /* ============================================================
     预填同步 —— 首页选好的地点要真正写进来
     ------------------------------------------------------------
     同一个路由 /mobile/publish 只改 query 时，组件不会重新挂载，
     useState 的初值只生效一次。所以这里用 useEffect 盯住
     query 的变化：只要首页带来的地点变了，就把新的地点写进表单。
     —— 用户自己手动选过的地方优先，不被覆盖。
     ============================================================ */
  const lastPrefill = useRef({ pickup: pId || 0, delivery: dId || 0, service });

  useEffect(() => {
    const prev = lastPrefill.current;
    const changed =
      prev.pickup !== (pId || 0) ||
      prev.delivery !== (dId || 0) ||
      prev.service !== service;

    if (!changed) return;
    lastPrefill.current = { pickup: pId || 0, delivery: dId || 0, service };

    /* 换服务模式 → 表单整体重置 */
    if (prev.service !== service) {
      setStep(0);
      setPublished(false);
      setErrandType(preErrandType);
      setItems([{ id: 1, name: "", category: initCategory, desc: "", tags: [], image: null }]);
      setAvailableRaw("");
      setDeadlineRaw("");
    }

    /* 地点：只在 query 真的带了新地点时覆盖用户的选择 */
    if (prev.pickup !== (pId || 0)) {
      setPickup(prePickup);
      setPickupDetail("");
    }
    if (prev.delivery !== (dId || 0)) {
      setDelivery(preDelivery);
      setDeliveryDetail("");
    }
  }, [pId, dId, service, prePickup, preDelivery, preErrandType, initCategory]);

  /* 今天的日期 —— 挂载后才拿到，避免服务端预渲染时日期不稳定 */
  const today = useToday();

  /* 当前服务模式配置 —— 字段叫法 / 文案随模式变化 */
  const cfg = SERVICE_MODES[service];

  /* 未手动修改时用今天的默认时间；用户改过就以用户为准 */
  const available = availableRaw || (today ? `${today} 13:00` : "");
  const deadline = deadlineRaw || (today ? `${today} 18:00` : "");
  /* 窗口时长 = 截止时间 − 可取时间（跨天也正确） */
  const timeWindow = describeWindow(available, deadline);

  const totalItems = items.length;

  /* 地点未填全时不能进入下一步 —— 取送地点都要选 */
  const locationsReady = !!pickup && !!delivery;
  const [locTip, setLocTip] = useState("");

  const next = () => {
    if (step === 0 && !locationsReady) {
      setLocTip("请先选择取件地点与送达地点");
      return;
    }
    /* 时间没填全 / 截止早于可取 → 先停在时间步骤，提示检查 */
    if (step === 2 && !timeWindow.ok) {
      setLocTip(timeWindow.text);
      return;
    }
    setLocTip("");
    setStep((s) => Math.min(3, s + 1));
  };
  const back = () => {
    setLocTip("");
    setStep((s) => Math.max(0, s - 1));
  };

  const updateItem = (id: number, patch: Partial<ItemDraft>) => {
    setItems((list) => list.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const removeItem = (id: number) => {
    setItems((list) => list.filter((it) => it.id !== id));
  };

  const addItem = () => {
    setItems((list) => [
      ...list,
      { id: Date.now(), name: "", category: "书籍", desc: "", tags: [], image: null },
    ]);
  };

  const toggleTag = (id: number, tag: string) => {
    setItems((list) =>
      list.map((it) =>
        it.id === id
          ? {
              ...it,
              tags: it.tags.includes(tag) ? it.tags.filter((t) => t !== tag) : [...it.tags, tag],
            }
          : it,
      ),
    );
  };

  if (editing && (!editingTask || !editLoaded.current)) {
    return (
      <div className="m-shell">
        <div className="flex flex-1 items-center justify-center text-[13px] text-[#999]">
          正在读取委托内容…
        </div>
      </div>
    );
  }

  if (published) {
    return (
      <div className="m-shell">
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-[#eaf7f1] text-[#269b68]">
            <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12.5 4.5 4.5L19 7" />
            </svg>
          </span>
          <div className="mt-5 text-[18px] font-semibold">
            {editing ? "委托已更新" : "委托已发布"}
          </div>
          <div className="mt-2.5 text-[13px] leading-relaxed text-[#888]">
            {editing ? "修改内容已保存。" : `报酬 ¥${reward} 已记录。`}
            <br />
            {editing
              ? "该委托仍处于未接单状态，其他同学看到的将是更新后的内容。"
              : "附近的接单人会收到通知，接单后双方线下诚信交接，双方确认完成即计入其累计接单报酬。"}
          </div>

          <Link
            href={editing ? `/mobile/order/${editId}` : "/mobile/hall"}
            className="m-btn m-btn-red m-btn-block mt-8"
          >
            {editing ? "返回订单详情" : "去委托大厅看看"}
          </Link>
          {!editing && (
            <button
              type="button"
              onClick={() => {
                setPublished(false);
                setStep(0);
              }}
              className="m-btn m-btn-ghost m-btn-block mt-3"
            >
              再发一单
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="m-shell">
      {/* 顶部栏 */}
      <header className="m-topbar">
        <div className="m-topbar-in">
          <button type="button" onClick={() => router.back()} className="m-icon-btn" aria-label="返回">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <div className="m-topbar-title">{editing ? "修改委托" : cfg.flowTitle}</div>
        </div>
      </header>

      <div className="mx-auto max-w-[520px] px-4 pt-2">
        <CampusSwitcher
          variant="mobile"
          compact
          onChange={(c) => {
            setCampusOverride(c);
            setPickup(null);
            setDelivery(null);
            setPickupDetail("");
            setDeliveryDetail("");
          }}
        />
      </div>

      {/* 步骤条 */}
      <div className="m-steps">
        {STEPS.map((s, i) => (
          <button
            key={s.key}
            type="button"
            data-on={i <= step ? "1" : "0"}
            className="m-step"
            onClick={() => setStep(i)}
          >
            <span className="m-step-bar block" />
            <span className="m-step-name block">
              {i < step ? "✓ " : ""}
              {s.key === "parcel" ? STEP_PARCEL_LABEL[service] : s.label}
            </span>
          </button>
        ))}
      </div>

      <div className="mx-auto max-w-[520px] pb-24">
        {step === 0 && (
          <>
            <LocationPicker
              label={cfg.pickupLabel}
              campus={campus}
              value={pickup}
              onChange={setPickup}
              detail={pickupDetail}
              onDetail={setPickupDetail}
            />
            <LocationPicker
              label={cfg.deliveryLabel}
              campus={campus}
              value={delivery}
              onChange={setDelivery}
              detail={deliveryDetail}
              onDetail={setDeliveryDetail}
            />

            {/* 地点填写提示 —— 引导补写详细地址，方便交接 */}
            <div className="m-section px-4 py-3 text-[12px] leading-relaxed text-[#888]">
              请先选择校内地点，再补写具体位置（如楼层、房间号、门牌、交接点）。
              <br />
              详细地址只对本次接单的接单人可见，用于线下交接。
            </div>

            {locTip && (
              <div className="m-section px-4 py-2.5 text-[12.5px] text-[#d94a4a]">{locTip}</div>
            )}

            {/* 帮办类型 —— 仅校园帮办显示 */}
            {service === "errand" && (
              <div className="m-section">
                <div className="px-4 pb-2 pt-3.5 text-[13.5px] font-medium">帮办类型</div>
                <div className="flex flex-wrap gap-2 px-4 pb-3.5">
                  {ERRAND_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      data-on={errandType === t ? "1" : "0"}
                      className="m-chip"
                      onClick={() => setErrandType(errandType === t ? null : t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div className="m-input-box !items-start">
                  <span className="w-[74px] flex-shrink-0 pt-1 text-[13.5px] text-[#555]">
                    需求描述
                  </span>
                  <textarea
                    value={items[0]?.desc ?? ""}
                    onChange={(e) =>
                      setItems((list) =>
                        list.map((it, i) => (i === 0 ? { ...it, desc: e.target.value } : it)),
                      )
                    }
                    placeholder="需要帮什么忙？如：在食堂代买一份麻辣烫，送到明德楼 302"
                    rows={3}
                    className="m-input flex-1 resize-none"
                  />
                </div>
              </div>
            )}

            {pickup && delivery && (
              <div className="m-section">
                <div className="px-4 pb-2 text-[12.5px] text-[#999]">路线预览</div>
                <div className="aspect-[1000/700] w-full">
                  <CampusMap
                    campus={campus}
                    pickupId={pickup.id}
                    deliveryId={delivery.id}
                    showRoute
                    plain
                    touch
                    mini
                  />
                </div>
              </div>
            )}
          </>
        )}

        {step === 1 && (
          <>
            {items.map((it, idx) => (
              <div key={it.id} className="m-section">
                <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
                  <span className="m-title">
                    {cfg.itemSectionLabel} {idx + 1}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(it.id)}
                      className="flex items-center gap-1 text-[12.5px] text-[#999]"
                    >
                      <IClose size={13} />
                      移除
                    </button>
                  )}
                </div>

                {/* 图片 */}
                <div className="px-4 pb-3">
                  <label className="flex h-[84px] w-[84px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[10px] border border-dashed border-[#e0e0e0] bg-[#fafafa] text-[#bbb]">
                    {it.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={it.image} alt="物品图片" className="h-full w-full rounded-[10px] object-cover" />
                    ) : (
                      <>
                        <IAdd size={20} />
                        <span className="text-[11.5px]">上传</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) updateItem(it.id, { image: URL.createObjectURL(f) });
                      }}
                    />
                  </label>
                </div>

                {/* 名称 */}
                <div className="m-input-box">
                  <span className="w-[74px] flex-shrink-0 text-[13.5px] text-[#555]">{cfg.itemNameLabel}</span>
                  <input
                    value={it.name}
                    onChange={(e) => updateItem(it.id, { name: e.target.value })}
                    placeholder={
                      service === "errand" ? "如：代买一份麻辣烫" : "如：线性代数教材"
                    }
                    className="m-input flex-1"
                  />
                </div>

                {/* 分类 */}
                <div className="px-4 py-3">
                  <div className="m-label">{cfg.itemCategoryLabel}</div>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        data-on={it.category === c ? "1" : "0"}
                        className="m-chip"
                        onClick={() => updateItem(it.id, { category: c })}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 标签 */}
                <div className="px-4 pb-3">
                  <div className="m-label">提示标签</div>
                  <div className="flex flex-wrap gap-2">
                    {ITEM_TAGS.map((tg) => (
                      <button
                        key={tg}
                        type="button"
                        data-on={it.tags.includes(tg) ? "1" : "0"}
                        className="m-chip"
                        onClick={() => toggleTag(it.id, tg)}
                      >
                        {tg}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 描述 */}
                <div className="m-input-box !items-start">
                  <span className="w-[74px] flex-shrink-0 pt-1 text-[13.5px] text-[#555]">详细描述</span>
                  <textarea
                    value={it.desc}
                    onChange={(e) => updateItem(it.id, { desc: e.target.value })}
                    placeholder={
                      service === "errand"
                        ? "具体要求、注意事项、时间点等"
                        : "注意事项、位置、颜色尺码等"
                    }
                    rows={2}
                    className="m-input flex-1 resize-none"
                  />
                </div>
              </div>
            ))}

            <div className="px-4">
              <button type="button" onClick={addItem} className="m-btn m-btn-red-soft m-btn-block">
                {cfg.addItemLabel}
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="m-section">
              <div className="m-input-box">
                <span className="w-[92px] flex-shrink-0 text-[13.5px] text-[#555]">开始时间</span>
                <input
                  value={available}
                  onChange={(e) => setAvailableRaw(e.target.value)}
                  placeholder="2026-12-05 13:00"
                  className="m-input flex-1 font-mono"
                />
              </div>
              <div className="m-input-box">
                <span className="w-[92px] flex-shrink-0 text-[13.5px] text-[#555]">截止时间</span>
                <input
                  value={deadline}
                  onChange={(e) => setDeadlineRaw(e.target.value)}
                  placeholder="2026-12-05 18:00"
                  className="m-input flex-1 font-mono"
                />
              </div>
            </div>

            {/* 轮盘选择 */}
            <MobileTimeWheel value={available} onChange={setAvailableRaw} />
            <MobileTimeWheel value={deadline} onChange={setDeadlineRaw} />

            <div className="m-section">
              {/* 时间轴 */}
              <div className="px-4 py-4">
                <div className="flex items-center justify-between text-[12px] text-[#888]">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#ae112a]" />
                    可取 {available.slice(11) || available}
                  </span>
                  <span className="flex items-center gap-1.5">
                    送达 {deadline.slice(11) || deadline}
                    <span className="h-2 w-2 rounded-full bg-[#269b68]" />
                  </span>
                </div>
                <div className="relative mt-3 h-[2px] bg-[#eee]">
                  <span className="absolute left-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-[#ae112a]" />
                  <span className="absolute right-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-[#269b68]" />
                </div>
                <div className="mt-3 text-[11.5px] text-[#aaa]">
                  {timeWindow.ok ? (
                    <>
                      窗口时长 <span className="text-[#ae112a]">{timeWindow.text}</span> · 足够代理者安排一次往返
                    </>
                  ) : (
                    <span className="text-[#ae112a]">{timeWindow.text}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="m-section px-4 py-3.5 text-[12px] leading-relaxed text-[#888]">
              到截止时间仍未确认取物的委托会自动结束。已确认取物的订单可以继续送达和确认收货。自动超时不会扣信誉分。
            </div>

            {locTip && (
              <div className="m-section px-4 py-2.5 text-[12.5px] text-[#d94a4a]">{locTip}</div>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <div className="m-section px-4 py-5 text-center">
              <div className="text-[12.5px] text-[#999]">当前报酬</div>
              <div className="m-task-price mt-1 !text-[40px]">
                <small>¥</small>
                {reward}
              </div>
              <div className="text-[12px] text-[#aaa]">由双方线下结算，平台不代收</div>

              <input
                type="range"
                min={MIN_REWARD}
                max={MAX_REWARD}
                value={reward}
                onChange={(e) => setReward(Number(e.target.value))}
                className="mt-6 w-full accent-[#ae112a]"
                aria-label="报酬金额"
              />
              <div className="mt-1 flex justify-between text-[11px] text-[#bbb]">
                {[1, 50, 100, 150, 200].map((v) => (
                  <span key={v}>{v}</span>
                ))}
              </div>

              {/* 自定义金额 */}
              <div className="mt-4 flex items-center gap-2.5">
                <span className="shrink-0 text-[12.5px] text-[#999]">自定义金额</span>
                <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-[8px] border border-[#e5e5e5] bg-[#fafafa] px-3 py-2.5">
                  <span className="text-[14px] font-semibold text-[#ae112a]">¥</span>
                  <RewardInput
                    value={reward}
                    onChange={setReward}
                    className="min-w-0 flex-1 bg-transparent text-[14px] font-semibold text-[#242424] outline-none"
                  />
                  <span className="shrink-0 text-[11px] text-[#aaa]">上限 {MAX_REWARD}</span>
                </div>
              </div>
            </div>

            <div className="m-section px-4 py-3.5">
              <div className="m-label">快速选择</div>
              <div className="flex flex-wrap gap-2">
                {cfg.rewardPresets.map((v) => (
                  <button
                    key={v}
                    type="button"
                    data-on={reward === v ? "1" : "0"}
                    className="m-chip"
                    onClick={() => setReward(v)}
                  >
                    ¥{v}
                  </button>
                ))}
              </div>
            </div>

            <div className="m-section">
              <div className="px-4 pb-2 pt-3.5 text-[13.5px] font-medium">报酬追加记录</div>
              {/* 新发布的委托没有追加，只有实际发生过追加才显示 */}
              <div className="m-row !min-h-0">
                <span className="m-row-main">
                  <span className="m-row-title block">初始设定</span>
                  <span className="m-row-sub block">刚刚</span>
                </span>
                <span className="m-task-price !text-[15px]">
                  <small>¥</small>
                  {reward}
                </span>
              </div>
              <div className="border-t border-[#eee] px-4 py-2.5 text-[11.5px] text-[#aaa]">
                有人接单之前可以继续追加；接单之后金额锁定，不能再改。
              </div>
            </div>

            {/* 委托单预览 */}
            <div className="m-section">
              <div className="px-4 pb-1 pt-3.5 text-[13.5px] font-medium">委托单</div>
              <div className="px-4 py-2">
                <KV k="单号" v={`CR—${String(2481 + totalItems).padStart(6, "0")}`} />
                <KV k={cfg.pickupLabel} v={pickup?.name ?? "尚未选择"} />
                {pickupDetail && <KV k="取件详细地址" v={pickupDetail} />}
                <KV k={cfg.deliveryLabel} v={delivery?.name ?? "尚未选择"} />
                {deliveryDetail && <KV k="送达详细地址" v={deliveryDetail} />}
                <KV
                  k={cfg.itemSectionLabel}
                  v={`共 ${totalItems} 条`}
                />
                <KV k="可取" v={available} />
                <KV k="截止送达" v={deadline} />
                <KV k="初始报酬" v={`¥${reward}`} />
                <KV k="追加报酬" v="¥0" />
                <KV k="接单后累计接单报酬" v={`¥${reward}`} strong />
              </div>
            </div>
          </>
        )}
      </div>

      {/* 底部操作栏 */}
      <div className="m-actionbar">
        <div className="m-actionbar-in">
          {/* 第一步不显示「上一步」，主按钮独占整行并居中 */}
          {step > 0 && (
            <button type="button" onClick={back} className="m-btn m-btn-ghost flex-1">
              上一步
            </button>
          )}
          {step < 3 ? (
            <button
              type="button"
              onClick={next}
              disabled={step === 2 && !timeWindow.ok}
              className={`m-btn flex-1 ${
                step === 2 && !timeWindow.ok ? "m-btn-ghost opacity-50" : "m-btn-red"
              }`}
            >
              下一步
            </button>
          ) : (
            <button
              type="button"
              onClick={publish}
              className="m-btn m-btn-red flex-1"
            >
              {editing ? "保存修改" : cfg.actionLabel} · ¥{reward}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- 地点选择 ---------- */

function LocationPicker({
  label,
  campus,
  value,
  onChange,
  detail,
  onDetail,
}: {
  label: string;
  campus: "zhongguancun" | "tongzhou";
  value: CampusLocation | null;
  onChange: (v: CampusLocation | null) => void;
  detail: string;
  onDetail: (v: string) => void;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const results = useMemo(() => (q ? searchLocations(q, campus).slice(0, 6) : []), [q, campus]);

  return (
    <div className="m-section">
      <div className="px-4 pb-2 pt-3.5 text-[13.5px] font-medium">{label}</div>

      {value ? (
        <div className="px-4 pb-3">
          <div className="flex items-start gap-2">
            <ILocationDot size={14} className="mt-1 flex-shrink-0 text-[#ae112a]" />
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-medium">{value.name}</div>
              <div className="mt-0.5 text-[11.5px] text-[#aaa]">
                {value.type} · {value.lon.toFixed(4)}°E, {value.lat.toFixed(4)}°N
              </div>
            </div>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="flex-shrink-0 text-[12.5px] text-[#ae112a]"
            >
              重选
            </button>
          </div>
        </div>
      ) : (
        <div className="px-4 pb-2">
          <label className="flex min-h-[44px] items-center gap-2 rounded-[10px] bg-[#f6f6f6] px-3">
            <ISearch size={15} className="flex-shrink-0 text-[#aaa]" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              placeholder="搜索校内地点或别名"
              className="m-input flex-1"
            />
          </label>

          {open && results.length > 0 && (
            <div className="mt-1 overflow-hidden rounded-[10px] border border-[#eee]">
              {results.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onChange(r);
                    setQ("");
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2 border-b border-[#f2f2f2] px-3 py-2.5 text-left last:border-0"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px]">{r.name}</span>
                    <span className="block truncate text-[11.5px] text-[#aaa]">
                      {r.type}
                      {r.aliases[0] ? ` · ${r.aliases[0]}` : ""}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 详细地址 —— 独立一块，和「选地点」分开 */}
      <div className="border-t border-[#eee] px-4 py-3">
        <div className="m-label !mb-2">详细地址</div>
        <input
          value={detail}
          onChange={(e) => onDetail(e.target.value)}
          placeholder="楼层、房间号、门牌号、具体交接位置"
          className="m-input min-h-[44px] w-full rounded-[10px] border border-[#e8e8e8] bg-[#fafafa] px-3 text-[13.5px] outline-none focus:border-[#ae112a] focus:bg-white"
        />
        <div className="mt-1.5 text-[11px] text-[#aaa]">
          {value ? `已选「${value.name}」，请在此补充具体位置` : "选好校内地点后填写，便于接单人找到你"}
        </div>
      </div>
    </div>
  );
}

function KV({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[#f2f2f2] py-2 last:border-0">
      <span className="flex-shrink-0 text-[12.5px] text-[#999]">{k}</span>
      <span
        className={`text-right text-[13px] ${strong ? "font-semibold text-[#ae112a]" : "text-[#444]"}`}
      >
        {v}
      </span>
    </div>
  );
}
