"use client";

import { useState } from "react";
import { broadcastSystemMessage } from "@/lib/live-ops";

export function SystemMessageAdmin({ compact = false }: { compact?: boolean }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const submit = async () => {
    const nextTitle = title.trim();
    const nextBody = body.trim();
    if (!nextTitle || !nextBody) {
      setNotice({ kind: "err", text: "请填写消息标题和正文" });
      return;
    }
    if (!window.confirm("确认向所有当前有效注册用户发布这条系统消息吗？")) return;

    setSending(true);
    const result = await broadcastSystemMessage(nextTitle, nextBody);
    setSending(false);
    if (!result.ok) {
      setNotice({ kind: "err", text: result.error });
      return;
    }
    setNotice({
      kind: "ok",
      text: `系统消息已发送给 ${result.sentTo} 位当前有效注册用户`,
    });
    setTitle("");
    setBody("");
  };

  return (
    <section
      className={
        compact
          ? "rounded-[10px] border border-[#eee] bg-white p-3.5"
          : "border border-line bg-paper p-4 sm:p-6"
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 className={compact ? "text-[15px] font-semibold text-[#242424]" : "font-display text-xl"}>发布系统消息</h2>
          <p className={compact ? "mt-1 text-[11.5px] leading-relaxed text-[#999]" : "mt-1.5 font-sans text-[12.5px] leading-relaxed text-ink-3"}>
            发布平台更新、维护安排或服务公告。消息会进入所有当前有效注册用户的消息铃铛。
          </p>
        </div>
        <span className={compact ? "m-tag m-tag-red !px-2 !py-0.5" : "border border-brick/25 bg-brick/5 px-2.5 py-1 font-mono-ui text-[10px] uppercase tracking-[0.14em] text-brick"}>
          Admin only
        </span>
      </div>

      <div className={compact ? "mt-3 space-y-3" : "mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.72fr)]"}>
        <div className="space-y-4">
          <label className="block">
            <span className="font-mono-ui text-[10px] uppercase tracking-[0.18em] text-ink-3">
              标题 · {title.length}/100
            </span>
            <input
              value={title}
              onChange={(event) => {
                setTitle(event.target.value.slice(0, 100));
                setNotice(null);
              }}
              placeholder="例如：系统维护通知"
              className={
                compact
                  ? "mt-2 w-full rounded-[8px] border border-[#eee] bg-[#fafafa] px-3 py-2 text-[13px] text-[#252525] outline-none focus:border-[#e5483f]"
                  : "mt-2 w-full border border-ink/20 bg-paper px-3 py-2.5 font-sans text-[13px] outline-none transition-colors placeholder:text-ink-3/40 focus:border-brick"
              }
            />
          </label>
          <label className="block">
            <span className="font-mono-ui text-[10px] uppercase tracking-[0.18em] text-ink-3">
              正文 · {body.length}/500
            </span>
            <textarea
              value={body}
              onChange={(event) => {
                setBody(event.target.value.slice(0, 500));
                setNotice(null);
              }}
              rows={5}
              placeholder="写清楚更新时间、影响范围和用户需要做什么。"
              className={
                compact
                  ? "mt-2 w-full resize-y rounded-[8px] border border-[#eee] bg-[#fafafa] px-3 py-2 text-[13px] leading-relaxed text-[#252525] outline-none focus:border-[#e5483f]"
                  : "mt-2 w-full resize-y border border-ink/20 bg-paper px-3 py-2.5 font-sans text-[13px] leading-relaxed outline-none transition-colors placeholder:text-ink-3/40 focus:border-brick"
              }
            />
          </label>
        </div>

        {!compact && <div className="border border-line bg-paper-2/60 p-4">
          <span className="font-mono-ui text-[10px] uppercase tracking-[0.18em] text-ink-3">
            用户端预览
          </span>
          <div className="mt-3 border border-line bg-paper p-3.5">
            <div className="flex items-center gap-2 font-sans text-[13px] font-medium">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#4a6bbf] text-[11px] font-semibold text-white">
                i
              </span>
              {title.trim() || "系统消息标题"}
            </div>
            <p className="mt-2 whitespace-pre-wrap font-sans text-[12px] leading-relaxed text-ink-3">
              {body.trim() || "系统消息正文会显示在这里。"}
            </p>
            <p className="mt-2 font-mono-ui text-[10px] text-ink-3/70">系统消息 · 刚刚</p>
          </div>
          <p className="mt-3 font-sans text-[11.5px] leading-relaxed text-ink-3">
            发布后会写入数据库，即使用户当时不在线，下次打开消息中心也能看到。
          </p>
        </div>}
      </div>

      {notice && (
        <div
          className={`mt-4 border px-3.5 py-2.5 font-sans text-[12.5px] ${
            notice.kind === "ok"
              ? "border-forest/30 bg-forest/8 text-forest"
              : "border-brick/30 bg-brick/8 text-brick"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={sending}
          className={
            compact
              ? "m-btn m-btn-red m-btn-block disabled:cursor-wait disabled:opacity-60"
              : "inline-flex min-h-[42px] items-center justify-center bg-brick px-5 py-2.5 font-sans text-[13px] text-paper transition-colors hover:bg-brick-deep disabled:cursor-wait disabled:opacity-60"
          }
        >
          {sending ? "正在发布…" : "发布系统消息"}
        </button>
      </div>
    </section>
  );
}
