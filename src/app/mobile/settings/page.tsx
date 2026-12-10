"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { clearSession, useSession } from "@/lib/auth";
import { readBackendState, useBackendData } from "@/lib/backend-data";
import { authStats } from "@/lib/auth-service";
import { checkCloseAccount, closeAccount } from "@/lib/account-close";
import { MSection, MRow } from "../shell";
import { Header } from "../mine/panels";
import { IUser, IHeadset, IShieldCheck, IMessage } from "../icons";

export default function MobileSettings() {
  const router = useRouter();
  const { user, logout } = useSession();
  const backendVersion = useBackendData();

  /* 本机注册数依赖 localStorage，挂载后再取，避免 hydration mismatch */
  const [localRegistered, setLocalRegistered] = useState(0);
  useEffect(() => {
    setLocalRegistered(authStats().localRegistered);
  }, []);
  const stats = readBackendState().stats;

  /* 注销状态 —— 依赖 localStorage，必须挂载后再算，避免 hydration mismatch */
  const studentId = user?.role === "admin" ? user?.studentId ?? user?.id : user?.id;
  const [closeState, setCloseState] = useState<ReturnType<typeof checkCloseAccount> | null>(null);
  const [showClose, setShowClose] = useState(false);

  useEffect(() => {
    if (!studentId) {
      setCloseState(null);
      return;
    }
    setCloseState(checkCloseAccount(studentId));
  }, [studentId, showClose, backendVersion]);

  const doClose = async () => {
    const res = await closeAccount(studentId);
    if (!res.ok) {
      window.alert(res.error ?? "注销失败");
      return;
    }
    clearSession();
    setShowClose(false);
    router.push("/mobile/mine");
  };

  return (
    <div className="m-shell">
      <Header title="设置" onBack={() => router.back()} />
      <div className="mx-auto max-w-[520px]">
        <MSection title="账户">
          {user ? (
            <>
              <MRow
                icon={<IUser size={17} />}
                title={`${user.name}（${user.role === "admin" ? user.studentId ?? user.id : user.id}）`}
                arrow={false}
              />
              <div className="m-row">
                <span className="m-row-main">
                  <span className="m-row-title block">退出登录</span>
                  <span className="m-row-sub block">清除本机会话</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    router.push("/mobile/mine");
                  }}
                  className="m-tag m-tag-red flex-shrink-0"
                >
                  退出
                </button>
              </div>
            </>
          ) : (
            <MRow
              icon={<IUser size={17} />}
              title="登录 / 注册"
              sub="登录后查看委托、累计接单报酬与信誉分"
              href="/mobile/login"
            />
          )}
        </MSection>

        <MSection title="消息">
          <MRow
            icon={<IMessage size={17} />}
            title="消息提醒设置"
            sub="按分类开启或关闭提醒"
            onClick={() => {
              try {
                window.sessionStorage.setItem("campus-relay.openNotifySettings", "1");
              } catch {
                /* ignore */
              }
              router.push("/mobile/messages");
            }}
          />
        </MSection>

        <MSection title="帮助与规则">
          <MRow icon={<IShieldCheck size={17} />} title="计分标准" href="/mobile/rules" />
          <MRow icon={<IHeadset size={17} />} title="联系客服" href="/mobile/mine/contact" />
        </MSection>

        {user && (
          <MSection title="账号注销">
            {showClose ? (
              <div className="px-4 py-4">
                {!closeState || closeState.canClose ? (
                  <>
                    <div className="text-[12.5px] leading-relaxed text-[#777]">
                      注销后将立即清除本机保存的账号资料、联系方式与登录态，
                      评价内容、联系方式申请留言与申诉补充说明也会一并删除，且不可恢复。
                    </div>
                    <div className="mt-2 text-[12px] leading-relaxed text-[#aaa]">
                      已完成的历史委托与信誉记录将按隐私指引的保存期限保留，
                      注销满 6 个月后由服务端删除或匿名化。
                    </div>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowClose(false)}
                        className="m-btn m-btn-ghost flex-1"
                      >
                        再想想
                      </button>
                      <button
                        type="button"
                        onClick={doClose}
                        className="m-btn m-btn-red flex-1"
                      >
                        确认注销
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-[13px] leading-relaxed text-[#777]">
                      暂时无法注销，请先处理以下事项：
                    </div>
                    <ul className="mt-2 list-disc pl-4 text-[12.5px] leading-relaxed text-[#999]">
                      {closeState.blockers.map((b, i) => (
                        <li key={i}>{b.reason}</li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => setShowClose(false)}
                      className="m-btn m-btn-ghost mt-4 w-full"
                    >
                      知道了
                    </button>
                  </>
                )}
              </div>
            ) : (
              <MRow
                icon={<IUser size={17} />}
                title="注销账号"
                sub="清除本机保存的账号资料、联系方式与登录态"
                onClick={() => setShowClose(true)}
              />
            )}
          </MSection>
        )}

        <MSection title="关于">
          <div className="px-4 py-3 text-[12px] leading-relaxed text-[#777]">
            <p>校园接力 Campus Relay · 手机端 v1</p>
            <p className="mt-1 text-[#aaa]">
              平台注册学生 {stats.students} 名，管理员 {stats.admins} 名
              {localRegistered > 0 ? `，本机注册 ${localRegistered} 名` : ""}。
            </p>
            <p className="mt-1 text-[#aaa]">
              报酬以人民币计价，由双方线下自行结算；密码经 PBKDF2-SHA256 加盐存储，与后端数据库格式一致。
            </p>
          </div>
        </MSection>

        <div className="px-4 py-5">
          <Link href="/mobile" className="m-btn m-btn-ghost m-btn-block">
            返回首页
          </Link>
        </div>
      </div>
    </div>
  );
}
