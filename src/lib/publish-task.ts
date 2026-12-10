import { api, upload } from "./backend-api";
import { refreshClient } from "./backend-data";
import { publishPayload } from "../../miniprogram/utils/relay-data";

type Draft = { campus: "zhongguancun" | "tongzhou"; title: string; description?: string; reward: number; pickupId: number; deliveryId: number;
  pickupDetail: string; deliveryDetail: string; availableFrom: string; deadline: string;
  items: { serverId?: number; name: string; category: string; desc: string; tags: string[]; image: string | null }[] };

function validateDraft(draft: Draft) {
  if (!draft.pickupId || !draft.deliveryId || !draft.pickupDetail.trim() || !draft.deliveryDetail.trim()) {
    throw new Error("请选择取送地点并填写两处详细地址");
  }
  if (!draft.items.every((item) => item.name.trim())) throw new Error("请填写每件物品或需求的名称");
}

export async function submitTask(draft: Draft) {
  validateDraft(draft);
  const payload = publishPayload(draft);
  if (payload.available_from && Date.parse(payload.available_from) <= Date.now()) {
    throw new Error("请选择晚于当前时间的领取时间");
  }
  const files = await Promise.all(draft.items.map(async (item) => {
    if (!item.image) return null;
    const file = await fetch(item.image).then((response) => response.blob());
    if (file.size > 5 * 1024 * 1024 || !/^image\/(png|jpeg|webp)$/.test(file.type)) {
      throw new Error("请选择 5 MB 以内的 PNG、JPEG 或 WebP 图片");
    }
    return file;
  }));
  const task = await api<{ task_id: number; package: { items: { item_id: number }[] } }>("/tasks", { body: payload, write: true });
  const uploads = await Promise.allSettled(files.map((file, index) => file ? upload("/items/" + task.package.items[index].item_id + "/images", file) : null));
  await refreshClient().catch(() => {});
  return { id: task.task_id, attachmentFailed: uploads.some((item) => item.status === "rejected") };
}

export async function updateTask(taskId: number, draft: Draft) {
  validateDraft(draft);
  const payload = publishPayload(draft);
  const files = await Promise.all(draft.items.map(async (item) => {
    if (!item.image) return null;
    const file = await fetch(item.image).then((response) => response.blob());
    if (file.size > 5 * 1024 * 1024 || !/^image\/(png|jpeg|webp)$/.test(file.type)) {
      throw new Error("请选择 5 MB 以内的 PNG、JPEG 或 WebP 图片");
    }
    return file;
  }));
  const task = await api<{ task_id: number; package: { items: { item_id: number }[] } }>(
    `/tasks/${taskId}/edit`,
    { body: payload, write: true },
  );
  const uploads = await Promise.allSettled(
    files.map((file, index) =>
      file && task.package.items[index]
        ? upload(`/items/${task.package.items[index].item_id}/images`, file)
        : null,
    ),
  );
  await refreshClient(taskId).catch(() => {});
  return { id: task.task_id, attachmentFailed: uploads.some((item) => item.status === "rejected") };
}
