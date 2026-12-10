"use client";

/**
 * 校区偏好（网页 / 手机网页共用）
 * ------------------------------------------------------------
 * 中关村 / 通州两个校区，选择结果写入 localStorage，
 * 同一浏览器的首页、大厅、发布页保持同步。
 */
import { useCallback, useEffect, useState } from "react";
import { parseCampus, type CampusKey } from "@/lib/campus";

const KEY = "campus-relay.campus";
const EVENT = "campus-relay:campus";

export function readCampus(): CampusKey {
  if (typeof window === "undefined") return "zhongguancun";
  try {
    return parseCampus(window.localStorage.getItem(KEY));
  } catch {
    return "zhongguancun";
  }
}

export function writeCampus(campus: CampusKey): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, campus);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useCampus(): [CampusKey, (campus: CampusKey) => void] {
  const [campus, setCampusState] = useState<CampusKey>("zhongguancun");

  useEffect(() => {
    const sync = () => setCampusState(readCampus());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setCampus = useCallback((next: CampusKey) => {
    setCampusState(next);
    writeCampus(next);
  }, []);

  return [campus, setCampus];
}
