"use client";

import { useEffect, useState } from "react";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

type NavigatorWithStandalone = Navigator & { standalone?: boolean };

const DISMISS_KEY = "campus-relay.pwa-install-dismissed-until";

function isStandalone() {
  if (typeof window === "undefined") return false;
  const navigatorWithStandalone = window.navigator as NavigatorWithStandalone;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    navigatorWithStandalone.standalone === true
  );
}

export function PwaRegistration() {
  useEffect(() => {
    if (
      process.env.NODE_ENV === "production" &&
      "serviceWorker" in navigator
    ) {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" });
    }
  }, []);
  return null;
}

export function PwaInstallPrompt() {
  const [installEvent, setInstallEvent] =
    useState<InstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [platform, setPlatform] = useState<
    "ios" | "wechat" | "android" | "other"
  >("other");

  useEffect(() => {
    if (isStandalone()) return;
    const dismissedUntil = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    if (dismissedUntil > Date.now()) return;

    const ua = navigator.userAgent;
    const nextPlatform = /MicroMessenger/i.test(ua)
      ? "wechat"
      : /iPad|iPhone|iPod/i.test(ua)
        ? "ios"
        : /Android/i.test(ua)
          ? "android"
          : "other";
    setPlatform(nextPlatform);
    if (nextPlatform !== "other") setVisible(true);

    const onBeforeInstall = (rawEvent: Event) => {
      rawEvent.preventDefault();
      setInstallEvent(rawEvent as InstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () =>
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    localStorage.setItem(
      DISMISS_KEY,
      String(Date.now() + 7 * 24 * 60 * 60 * 1000),
    );
    setVisible(false);
  };

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "accepted") setVisible(false);
  };

  return (
    <div className="fixed bottom-[78px] left-4 right-4 z-40 mx-auto max-w-[488px] rounded-[12px] border border-[#e7d9d5] bg-white px-4 py-3 shadow-[0_14px_36px_rgba(89,28,36,0.18)]">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[9px] bg-[#ae112a] text-white">
          <svg viewBox="0 0 96 96" width="26" height="26" fill="none" aria-hidden="true">
            <path
              d="M25 64c9 0 9-32 23-32s14 32 23 32"
              stroke="currentColor"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <circle cx="25" cy="64" r="8" fill="currentColor" />
            <circle cx="48" cy="32" r="8" fill="currentColor" />
            <circle cx="71" cy="64" r="7" fill="currentColor" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-[#242424]">
            安装“校园接力”到手机
          </div>
          <div className="mt-1 text-[11.5px] leading-relaxed text-[#777]">
            {platform === "wechat"
              ? "当前在微信内，请点右上角菜单，选择“在浏览器打开”后再安装。"
              : platform === "ios"
                ? "请用 Safari 打开：点底部“分享”，再选“添加到主屏幕”。"
                : installEvent
                  ? "安装后可像 App 一样从桌面直接打开，网站更新会自动生效。"
                  : "请从浏览器右上角菜单选择“安装应用”或“添加到主屏幕”。"}
          </div>
          {platform !== "ios" && platform !== "wechat" && installEvent && (
            <button
              type="button"
              onClick={() => void install()}
              className="mt-2 rounded-full bg-[#ae112a] px-4 py-2 text-[12px] font-medium text-white"
            >
              立即安装
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="暂不安装"
          className="-mr-1 -mt-1 flex h-9 w-9 flex-shrink-0 items-center justify-center text-[18px] text-[#aaa]"
        >
          ×
        </button>
      </div>
    </div>
  );
}
