"use client";

import { useEffect, useSyncExternalStore } from "react";
import { api, fileFor, storedToken } from "./backend-api";
import { getLocation, updateCampus, type Acceptance, type CampusLocation, type RelayTask, type Review, type Student, type Admin } from "./campus";
import locationZones from "./data/location_zones.json";
import { taskFromApi, acceptanceFromApi, locationFromApi, appealFromApi, reviewFromApi, contactRequests, notificationFromApi, adjustmentFromApi, stamp } from "../../miniprogram/utils/relay-data";

type RawTask = Parameters<typeof taskFromApi>[0];
type RawAcceptance = Parameters<typeof acceptanceFromApi>[0];
type RawAppeal = Parameters<typeof appealFromApi>[0];
type Profile = { student_id: string; name: string; credit_score: number };
type Account = Profile & { close_state?: { canClose: boolean; blockers: { reason: string }[]; runningTasks: number; pendingAppeals: number };
  username?: string; admin_id?: number; contact?: string; total_earned: number;
  account_status: string; registered_at: string; published_count: number; accepted_count: number; completed_count: number };
type ClientState = { tasks: RawTask[]; acceptances: RawAcceptance[]; locations: Parameters<typeof locationFromApi>[0][];
  notifications?: Parameters<typeof notificationFromApi>[0][]; credit_adjustments?: Parameters<typeof adjustmentFromApi>[0][];
  profiles: Record<string, Profile>; account: Account | null; appeals: RawAppeal[];
  public_stats?: { students: number; registered_students: number; admins: number };
  contacts: Parameters<typeof contactRequests>[0]["contacts"]; contact_values: Record<string, { student_id: string; contact: string }> };
type Media = { image_id: number; file_path: string };
const empty: ClientState = { tasks: [], acceptances: [], locations: [], profiles: {}, account: null, contacts: {}, contact_values: {}, appeals: [],
  public_stats: { students: 0, registered_students: 0, admins: 0 } };
let base = empty;
const details = new Map<number, ClientState>();
const media = new Map<number, Promise<string>>();
const objectUrls = new Map<number, string>();
const subscribers = new Set<() => void>();
const inFlight = new Map<string, Promise<void>>();
let version = 0;
let identity: string | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
let loaded = false;
let dataError = "";

export function mapTask(raw: RawTask, includeImages = false): RelayTask {
  const zone = getLocation(raw.pickup_location_id)?.zone
    ?? (locationZones as Record<string, string>)[String(raw.pickup_location_id)]
    ?? "";
  return taskFromApi(raw, zone, (image: Media) => includeImages ? objectUrls.get(image.image_id) ?? "" : "") as RelayTask;
}

function buildData() {
  const tasks = new Map(base.tasks.map((row) => [row.task_id, row]));
  const acceptances = new Map(base.acceptances.map((row) => [row.acceptance_id, row]));
  const profiles = { ...base.profiles };
  const contacts = { ...base.contacts };
  const values = { ...base.contact_values };
  for (const [taskId, part] of details) {
    if (part.tasks[0]) tasks.set(taskId, part.tasks[0]);
    for (const row of part.acceptances) acceptances.set(row.acceptance_id, row);
    Object.assign(profiles, part.profiles);
    delete contacts[taskId];
    delete values[taskId];
    Object.assign(contacts, part.contacts);
    Object.assign(values, part.contact_values);
  }
  const taskRows = [...tasks.values()].map((raw) => mapTask(raw, true));
  const acceptanceRows = [...acceptances.values()].map((row) =>
    acceptanceFromApi(row, (image: Media) => objectUrls.get(image.image_id) ?? "") as Acceptance);
  const taskIndex = new Map(taskRows.map((row) => [row.id, row]));
  const acceptanceIndex = new Map(acceptanceRows.map((row) => [row.id, row]));
  const reviews: Record<string, Review> = {};
  for (const raw of acceptances.values()) {
    const acceptance = acceptanceIndex.get(raw.acceptance_id);
    const task = taskIndex.get(raw.task_id);
    if (acceptance && task && raw.reviews?.length) reviews[acceptance.id] = reviewFromApi(raw.reviews[0], task, acceptance);
  }
  const account = base.account;
  const students = Object.values(profiles).map((row): Student => {
    const own = account?.student_id === row.student_id ? account : undefined;
    return { id: row.student_id, name: row.name, score: row.credit_score,
      registeredAt: stamp(own?.registered_at), status: own?.account_status ?? "ACTIVE",
      publishedCount: own?.published_count ?? 0, acceptedCount: own?.accepted_count ?? 0,
      completedCount: own?.completed_count ?? 0, contact: own?.contact,
      balance: 0, frozen: 0 };
  });
  const admins: Admin[] = account?.admin_id && account.username
    ? [{ id: account.admin_id, username: account.username, name: account.name, studentId: account.student_id }] : [];
  const appeals = base.appeals.map(appealFromApi);
  updateCampus({ tasks: taskRows, acceptances: acceptanceRows, students, admins, reviews, appeals,
    locations: base.locations.map(locationFromApi) as CampusLocation[] });
  return { contacts: contactRequests({ contacts }, taskRows, acceptanceRows), values,
    notifications: (base.notifications ?? []).map(notificationFromApi),
    adjustments: (base.credit_adjustments ?? []).map(adjustmentFromApi) };
}
let contactData = buildData();
function publish() {
  contactData = buildData();
  version += 1;
  for (const subscriber of subscribers) subscriber();
}
async function prepareImages(state: ClientState, token: string | undefined) {
  if (!token) return;
  const images: Media[] = state.tasks.flatMap((task) => (task.package?.items || []).flatMap((item: { images?: Media[] }) => item.images || []));
  images.push(...state.acceptances.flatMap((row) => row.images || []));
  await Promise.all(images.map((image) => {
    let pending = media.get(image.image_id);
    if (!pending) {
      pending = fileFor(image.file_path).then((url) => {
        if (url && token === identity && token === storedToken()) objectUrls.set(image.image_id, url);
        else if (url) URL.revokeObjectURL(url);
        if (!url && token === identity) media.delete(image.image_id);
        return url;
      }).catch(() => { if (token === identity) media.delete(image.image_id); return ""; });
      media.set(image.image_id, pending);
    }
    return pending;
  }));
}
function resetIfChanged() {
  const token = storedToken();
  if (identity !== token) {
    identity = token;
    inFlight.clear();
    base = empty;
    loaded = false;
    dataError = "";
    details.clear();
    media.clear();
    for (const url of objectUrls.values()) URL.revokeObjectURL(url);
    objectUrls.clear();
    publish();
  }
  return token;
}
export function refreshClient(taskId?: number): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  const token = resetIfChanged();
  const key = String(taskId ?? "");
  const existing = inFlight.get(key);
  if (existing) return existing;
  const request = api<ClientState>("/client-state" + (taskId ? "?task_id=" + taskId : ""), { token }).then(async (data) => {
    if (token !== storedToken()) return;
    if (taskId) {
      await prepareImages(data, token);
      if (token !== storedToken()) return;
      details.set(taskId, data);
    } else {
      base = data;
      const current = new Map(data.tasks.map((task) => [task.task_id, task]));
      for (const [id, detail] of details) {
        const before = detail.tasks[0];
        const after = current.get(id);
        if (!after || before.status !== after.status || before.active_acceptance_id !== after.active_acceptance_id || before.reward !== after.reward) details.delete(id);
      }
      loaded = true;
      dataError = "";
    }
    publish();
  }).catch((error) => {
    if (!taskId && token === storedToken()) { dataError = error.message; publish(); }
    throw error;
  }).finally(() => {
    if (inFlight.get(key) === request) inFlight.delete(key);
  });
  inFlight.set(key, request);
  return request;
}
const refreshSilently = () => { void refreshClient().catch(() => {}); };
function subscribe(listener: () => void) {
  subscribers.add(listener);
  if (subscribers.size === 1) {
    window.addEventListener("campus-relay:session", refreshSilently);
    window.addEventListener("focus", refreshSilently);
    window.addEventListener("storage", refreshSilently);
    if (!loaded || identity !== storedToken()) queueMicrotask(refreshSilently);
    timer = setInterval(() => { if (!document.hidden) refreshSilently(); }, 20000);
  }
  return () => {
    subscribers.delete(listener);
    if (subscribers.size === 0) {
      window.removeEventListener("campus-relay:session", refreshSilently);
      window.removeEventListener("focus", refreshSilently);
      window.removeEventListener("storage", refreshSilently);
      clearInterval(timer);
    }
  };
}
export function useBackendData() {
  return useSyncExternalStore(subscribe, () => version, () => 0);
}
export function useTaskData(task: RelayTask) {
  useBackendData();
  const token = storedToken();
  const id = task.id;
  useEffect(() => {
    const refreshDetail = () => { void refreshClient(id).catch(() => {}); };
    refreshDetail();
    const interval = setInterval(() => { if (!document.hidden) refreshDetail(); }, 15000);
    return () => clearInterval(interval);
  }, [id, token]);
  const received = details.get(id)?.tasks[0];
  return received ? mapTask(received, true) : task;
}
export function readBackendState() {
  return { account: base.account, stats: base.public_stats ?? empty.public_stats!, ...contactData, dataError };
}
