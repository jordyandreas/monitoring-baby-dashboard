export const DATA_REFRESH_EVENT = "nurtory-data-refresh";

export type DataRefreshPatch = {
  upsert?: { id: string };
  removeId?: string;
};

export type DataRefreshDetail = {
  feature: string;
} & DataRefreshPatch;

/**
 * When a remote holds a board/object (not a bare array), patch this list field.
 * Bare-array remotes (e.g. listFeeds → FeedEntry[]) are handled without this map.
 */
const FEATURE_LIST_KEY: Record<string, string> = {
  feed: "feeds",
  pump: "pumps",
  diaper: "diapers",
  sleep: "sleeps",
  food: "foods",
  growth: "growth",
  health: "health",
  potty: "potty",
  milestone: "milestones",
  vaccine: "vaccines",
  /** WaterState = { glassSizeMl, entries } */
  water: "entries",
};

export function listKeyForFeature(feature: string): string | undefined {
  return FEATURE_LIST_KEY[feature];
}

export function notifyDataRefresh(feature: string, patch?: DataRefreshPatch) {
  if (typeof window === "undefined") return;
  const detail: DataRefreshDetail = { feature, ...patch };
  window.dispatchEvent(new CustomEvent(DATA_REFRESH_EVENT, { detail }));
}

export function parseDataRefreshDetail(raw: unknown): DataRefreshDetail | null {
  if (typeof raw === "string") return { feature: raw };
  if (!raw || typeof raw !== "object") return null;
  const feature = (raw as { feature?: unknown }).feature;
  if (typeof feature !== "string") return null;
  return raw as DataRefreshDetail;
}

export function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const index = list.findIndex((row) => row.id === item.id);
  if (index === -1) return [...list, item];
  return list.map((row, i) => (i === index ? item : row));
}

export function removeById<T extends { id: string }>(list: T[], id: string): T[] {
  return list.filter((row) => row.id !== id);
}

/** Apply an optimistic patch to either a bare list remote or a board object with list fields. */
export function applyDataRefreshPatch<T>(
  prev: T | null,
  detail: DataRefreshDetail,
): T | null {
  if (!detail.upsert && !detail.removeId) return prev;

  if (Array.isArray(prev) || prev === null) {
    const list = (prev ?? []) as { id: string }[];
    if (detail.upsert) return upsertById(list, detail.upsert as { id: string }) as T;
    if (detail.removeId) return removeById(list, detail.removeId) as T;
    return prev;
  }

  if (typeof prev !== "object") return prev;

  const key = listKeyForFeature(detail.feature);
  if (!key || !(key in prev)) return prev;

  const current = (prev as Record<string, unknown>)[key];
  if (!Array.isArray(current)) return prev;

  const list = current as { id: string }[];
  const nextList = detail.upsert
    ? upsertById(list, detail.upsert as { id: string })
    : detail.removeId
      ? removeById(list, detail.removeId)
      : list;

  return { ...prev, [key]: nextList };
}
