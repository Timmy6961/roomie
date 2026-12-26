import { cn } from "@/lib/utils";

const PALETTE = [
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-200",
  "bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-200",
  "bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-200",
  "bg-teal-100 text-teal-800 dark:bg-teal-950/80 dark:text-teal-200",
  "bg-orange-100 text-orange-800 dark:bg-orange-950/80 dark:text-orange-200",
  "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-200",
];

function hashName(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function MemberAvatar({
  name,
  size = "sm",
  className,
}: {
  name: string;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const tone = PALETTE[hashName(name.toLowerCase()) % PALETTE.length];
  const dims =
    size === "xs"
      ? "size-5 text-[10px]"
      : size === "md"
        ? "size-9 text-xs"
        : "size-7 text-[11px]";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none",
        dims,
        tone,
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
