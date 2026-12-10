"use client";

import { useEffect, useRef, useState } from "react";
import { CAMPUS_INFO, CAMPUS_KEYS, type CampusKey } from "@/lib/campus";
import { useCampus } from "@/lib/use-campus";

/**
 * 校区切换 —— 首页 / 大厅 / 发布页共用
 * 真实的两个校区：中关村、通州。
 */
export function CampusSwitcher({
  dark = false,
  compact = false,
  variant = "desktop",
  className = "",
  buttonLabel,
  onChange,
}: {
  dark?: boolean;
  compact?: boolean;
  /** 桌面端使用纸色/墨色；手机端使用白底圆角 */
  variant?: "desktop" | "mobile";
  className?: string;
  buttonLabel?: string;
  onChange?: (campus: CampusKey) => void;
}) {
  const mobile = variant === "mobile";
  const [campus, setCampus] = useCampus();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const choose = (key: CampusKey) => {
    setCampus(key);
    setOpen(false);
    onChange?.(key);
  };

  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={
          dark
            ? "flex min-h-[36px] items-center gap-1 rounded-full px-2 text-[12.5px] text-white/95"
            : mobile
              ? compact
                ? "flex min-h-[32px] items-center gap-1 rounded-full border border-[#e5e5e5] bg-white px-2.5 text-[12px] text-[#555]"
                : "flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#e5e5e5] bg-white px-3 text-[12.5px] text-[#555]"
              : compact
                ? "flex min-h-[32px] items-center gap-1 rounded-full border border-line bg-paper px-2.5 text-[12px] text-ink-2"
                : "flex min-h-[36px] items-center gap-1.5 border border-line bg-paper px-3 text-[12.5px] text-ink-2 transition-colors hover:border-ink/35"
        }
      >
        <span>{buttonLabel ?? (dark ? "人大 · " + CAMPUS_INFO[campus].short : CAMPUS_INFO[campus].short)}</span>
        <svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true">
          <path
            d="m6 9 6 6 6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute left-0 top-[calc(100%+6px)] z-[80] overflow-hidden rounded-[10px] border shadow-[0_12px_32px_rgba(32,44,42,0.16)] ${
            mobile ? "w-[300px] max-w-[calc(100vw-32px)]" : "w-[202px]"
          } ${
            mobile ? "border-[#e5e5e5] bg-white" : "border-line bg-paper"
          }`}
        >
          {CAMPUS_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              role="option"
              aria-selected={campus === key}
              onClick={() => choose(key)}
              className={`flex w-full items-center justify-between px-3.5 py-3 text-left text-[12.5px] transition-colors ${
                mobile ? "hover:bg-[#f7f7f7]" : "hover:bg-paper-2"
              } ${
                campus === key ? "font-medium text-brick" : mobile ? "text-[#555]" : "text-ink-2"
              }`}
            >
              <span className="whitespace-nowrap">{CAMPUS_INFO[key].label}</span>
              {campus === key && <span className="text-[11px]">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
