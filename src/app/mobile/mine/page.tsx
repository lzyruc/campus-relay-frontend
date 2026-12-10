"use client";

import Link from "next/link";
import { useSession } from "@/lib/auth";
import { useCurrentAccount } from "@/lib/use-current-account";
import { useLiveOps } from "@/lib/live-ops";
import { baseEarningsOf, baseScoreOf, baseStatsOf } from "@/lib/campus";
import { NotificationCenter } from "@/components/NotificationCenter";
import { MSection, MRow } from "../shell";
import {
  IWallet,
  IShieldCheck,
  IPackage,
  IDocument,
  IMail,
  IHeadset,
  IUser,
  IAdd,
  IReceipt,
  ISettings,
} from "../icons";

/* ============================================================
   手机端「我的」
   未登录 → 简洁的红色登录入口
   已登录 → 资料头部 + 信誉/统计里程表 + 分组菜单
   ============================================================ */

export default function MobileMine() {
  const { user, logout } = useSession();
  const account = useCurrentAccount();
  const { earningsDeltaOf, creditDeltaOf, liveStatsOf } = useLiveOps();

  /* 个人统计 —— 接过的单 / 成功完成 / 累计接单报酬（平台不代收，只统计） */
  const sid = account?.studentId ?? "";
  const baseStats = sid ? baseStatsOf(sid) : { acceptedCount: 0, completedCount: 0, earnings: 0 };
  const liveStats = sid ? liveStatsOf(sid) : { acceptedCount: 0, completedCount: 0, earnings: 0 };
  const stats = {
    acceptedCount: baseStats.acceptedCount + liveStats.acceptedCount,
    completedCount: baseStats.completedCount + liveStats.completedCount,
    earnings: baseEarningsOf(sid) + earningsDeltaOf(sid),
  };
  const score = sid ? baseScoreOf(sid) + creditDeltaOf(sid) : 100;

  if (!user) {
    return (
      <div className="mx-auto max-w-[520px]">
        {/* 未登录头部 */}
        <div className="m-hero pb-6">
          <div className="mx-auto max-w-[520px] px-4 pt-4">
            <div className="text-[17px] font-semibold text-white">我的</div>
          </div>
        </div>

        <div className="mx-auto max-w-[520px] px-3">
          <div className="m-card m-card-pad">
            <Link href="/mobile/login" className="flex items-center gap-3.5">
              <span className="flex h-[54px] w-[54px] flex-shrink-0 items-center justify-center rounded-full bg-[#f9eaed] text-[#ae112a]">
                <IUser size={26} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold">登录 / 注册</span>
                <span className="mt-1 block text-[12px] text-[#999]">
                  登录后查看委托、累计接单报酬与信誉分
                </span>
              </span>
              <span className="m-btn m-btn-red !min-h-[34px] !px-4 !text-[13px]">立即登录</span>
            </Link>
          </div>
        </div>

        <div className="mx-auto max-w-[520px]">
          <MSection title="功能入口">
            <MRow icon={<IAdd size={18} />} title="发布委托" sub="填写物品、地点与报酬" href="/mobile/publish" />
            <MRow icon={<IDocument size={18} />} title="接任务" sub="浏览校园里正在等帮忙的单子" href="/mobile/hall" />
            <MRow icon={<IHeadset size={18} />} title="联系客服" sub="项目邮箱与反馈入口" href="/mobile/mine/contact" />
          </MSection>

          <div className="px-4 py-4 text-center text-[11.5px] leading-relaxed text-[#bbb]">
            中国人民大学中关村校区校园互助平台
            <br />
            遵守校园文明规范，双方线下诚信交接与结算
          </div>
        </div>
      </div>
    );
  }

  /* ---------- 已登录 ---------- */

  return (
    <div className="mx-auto max-w-[520px]">
      {/* 资料头部 */}
      <div className="m-hero pb-14">
        <div className="mx-auto max-w-[520px] px-4 pt-4">
          <div className="flex items-center justify-between">
            <div className="text-[17px] font-semibold text-white">我的</div>
            <NotificationCenter mini bellClassName="h-9 w-9 text-white/95" />
          </div>

          <div className="mt-4 flex items-center gap-3.5">
            <span className="flex h-[56px] w-[56px] flex-shrink-0 items-center justify-center rounded-full bg-white text-[19px] font-semibold text-[#ae112a]">
              {user.name.slice(0, 1)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[17px] font-semibold text-white">{user.name}</div>
              <div className="mt-1 text-[12px] text-white/70">
                {user.role === "admin" ? "管理员" : "学号"} ·{" "}
                {user.studentId ?? user.id}
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="flex-shrink-0 rounded-full border border-white/40 px-3.5 py-1.5 text-[12.5px] text-white/90"
            >
              退出
            </button>
          </div>
        </div>
      </div>

      {/* 统计里程表 */}
      <div className="mx-auto -mt-9 max-w-[520px] px-3">
        <div className="m-card m-card-pad">
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] font-medium text-[#242424]">我的接力统计</span>
            <span className="text-[11px] text-[#aaa]">平台不代收报酬</span>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-y-3">
            <Stat label="接过单数" value={String(stats.acceptedCount)} />
            <Stat label="成功完成" value={String(stats.completedCount)} />
            <Stat label="信誉分" value={String(score)} />
            <Stat label="累计接单报酬" value={`¥${stats.earnings}`} accent />
          </div>
          <div className="mt-3 border-t border-[#eee] pt-3">
            <div className="flex items-baseline justify-between">
              <span className="text-[12px] text-[#999]">累计接单报酬</span>
              <span className="m-num text-[24px] font-bold leading-none text-[#ae112a]">
                <span className="mr-0.5 text-[14px]">¥</span>
                {stats.earnings}
              </span>
            </div>
            <div className="mt-1.5 text-[11px] leading-relaxed text-[#aaa]">
              双方确认收到后才计入，只增不减。实际转账由双方私下完成。
            </div>
          </div>
        </div>

        {/* 快捷入口 */}
        <div className="m-card m-card-pad mt-3 grid grid-cols-4 gap-y-4">
          <QuickAction icon={<IReceipt size={21} />} label="收益记录" href="/mobile/mine/wallet" />
          <QuickAction icon={<IShieldCheck size={21} />} label="信誉分" href="/mobile/mine/credit" />
          <QuickAction icon={<IPackage size={21} />} label="我发布的" href="/mobile/mine/published" />
          <QuickAction icon={<IDocument size={21} />} label="我接到的" href="/mobile/mine/accepted" />
        </div>

        {user.role === "admin" && (
          <Link
            href="/mobile/appeal"
            className="m-card m-card-pad mt-3 flex items-center gap-3.5"
          >
            <span className="flex h-[44px] w-[44px] flex-shrink-0 items-center justify-center rounded-[14px] bg-[#ae112a] text-white">
              <IShieldCheck size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-[#242424]">进入管理控制台</span>
              <span className="mt-0.5 block text-[11.5px] text-[#999]">
                审理订单申诉、查看处理记录与调整信誉分
              </span>
            </span>
            <span className="text-[12px] font-medium text-[#ae112a]">进入 ›</span>
          </Link>
        )}
      </div>

      {/* 分组菜单 */}
      <div className="mx-auto max-w-[520px]">
        <MSection title="我的订单">
          <MRow icon={<IPackage size={18} />} title="我发布的委托" href="/mobile/mine/published" />
          <MRow icon={<IDocument size={18} />} title="我接的单" href="/mobile/mine/accepted" />
          <MRow icon={<IAdd size={18} />} title="发布新委托" href="/mobile/publish" />
        </MSection>

        <MSection title="信誉与收益">
          <MRow icon={<IShieldCheck size={18} />} title="信誉与评价" href="/mobile/mine/credit" />
          <MRow icon={<IWallet size={18} />} title="收益记录" href="/mobile/mine/wallet" />
          <MRow icon={<IMail size={18} />} title="申诉与处理" href="/mobile/appeal" />
        </MSection>

        <MSection title="其他">
          <MRow icon={<IHeadset size={18} />} title="联系客服" href="/mobile/mine/contact" />
          <MRow icon={<ISettings size={18} />} title="设置" href="/mobile/settings" />
        </MSection>

        <div className="px-4 py-4 text-center text-[11.5px] leading-relaxed text-[#bbb]">
          中国人民大学中关村校区校园互助平台
          <br />
          遵守校园文明规范，双方线下诚信交接与结算
        </div>
      </div>
    </div>
  );
}

function QuickAction({
  icon,
  label,
  href,
}: {
  icon: React.ReactNode;
  label: string;
  href: string;
}) {
  return (
    <Link href={href} className="flex flex-col items-center gap-1.5">
      <span className="flex h-[42px] w-[42px] items-center justify-center rounded-[14px] bg-[#f9eaed] text-[#ae112a]">
        {icon}
      </span>
      <span className="text-[11.5px] text-[#242424]">{label}</span>
    </Link>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="text-center">
      <div
        className={`m-num text-[21px] font-bold leading-none ${accent ? "text-[#ae112a]" : "text-[#242424]"}`}
      >
        {value}
      </div>
      <div className="mt-1.5 text-[11px] text-[#999]">{label}</div>
    </div>
  );
}
