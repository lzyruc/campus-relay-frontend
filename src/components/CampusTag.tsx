import { CAMPUS_INFO, type CampusKey } from "@/lib/campus";

/** 订单状态后面的校区小标签：中关村 / 通州 */
export function CampusTag({
  campus,
  mini = false,
  className = "",
}: {
  campus?: CampusKey | null;
  mini?: boolean;
  className?: string;
}) {
  const info = CAMPUS_INFO[campus === "tongzhou" ? "tongzhou" : "zhongguancun"];
  const label = info.short.replace("校区", "");
  if (mini) {
    return (
      <span className={`m-tag m-tag-gray !px-1.5 !py-0 ${className}`}>{label}</span>
    );
  }
  return (
    <span
      className={`inline-flex items-center border border-line px-1.5 py-[2px] font-mono-ui text-[9px] text-ink-3 ${className}`}
    >
      {label}
    </span>
  );
}
