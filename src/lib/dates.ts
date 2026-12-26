/** Small, dependency-free date formatting helpers (UTC-safe for YYYY-MM-DD). */

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Format a YYYY-MM-DD date relative to today: "Today", "Tomorrow", "Yesterday", "Dec 29". */
export function formatDueDate(iso: string | null | undefined): {
  label: string;
  overdue: boolean;
  isToday: boolean;
} | null {
  if (!iso) return null;
  const today = todayIso();
  const diffDays = Math.round(
    (Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
  if (diffDays === 0) return { label: "Today", overdue: false, isToday: true };
  if (diffDays === 1) return { label: "Tomorrow", overdue: false, isToday: false };
  if (diffDays === -1) return { label: "Yesterday", overdue: true, isToday: false };
  if (diffDays < -1 && diffDays >= -7) {
    return { label: `${Math.abs(diffDays)}d overdue`, overdue: true, isToday: false };
  }
  const [y, m, d] = iso.split("-").map(Number);
  const currentYear = Number(today.slice(0, 4));
  const label = `${MONTHS[(m ?? 1) - 1]} ${d}${y !== currentYear ? `, ${y}` : ""}`;
  return { label, overdue: diffDays < 0, isToday: false };
}

/** Format a YYYY-MM-DD expense date cleanly. */
export function formatShortDate(iso: string): string {
  const today = todayIso();
  if (iso === today) return "Today";
  const diffDays = Math.round(
    (Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
  if (diffDays === -1) return "Yesterday";
  const [y, m, d] = iso.split("-").map(Number);
  const currentYear = Number(today.slice(0, 4));
  return `${MONTHS[(m ?? 1) - 1]} ${d}${y !== currentYear ? `, ${y}` : ""}`;
}

/** Compact relative time for activity feed: "just now", "4m ago", "2h ago", "Dec 24". */
export function formatRelativeTime(timestamp: string): string {
  const ms = Date.now() - Date.parse(timestamp);
  if (Number.isNaN(ms) || ms < 60_000) return "Just now";
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDate(timestamp.slice(0, 10));
}
