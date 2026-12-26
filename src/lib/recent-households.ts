export type RecentHousehold = {
  id: string;
  name: string;
  visitedAt: number;
};

const KEY = "roomie_recent_households_v1";

export function loadRecentHouseholds(): RecentHousehold[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentHousehold[];
    return Array.isArray(parsed) ? parsed.filter((x) => x?.id && x?.name).slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function rememberHousehold(id: string, name: string) {
  if (typeof window === "undefined") return;
  try {
    const existing = loadRecentHouseholds().filter((h) => h.id !== id);
    const next = [{ id, name, visitedAt: Date.now() }, ...existing].slice(0, 5);
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // ignore private browsing storage quota errors
  }
}
