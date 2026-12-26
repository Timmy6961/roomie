"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Home } from "lucide-react";
import { loadRecentHouseholds, type RecentHousehold } from "@/lib/recent-households";

export function RecentHouseholdsList() {
  const [items, setItems] = useState<RecentHousehold[]>([]);

  useEffect(() => {
    setItems(loadRecentHouseholds());
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
        Jump back in
      </p>
      <div className="flex flex-wrap gap-2">
        {items.map((h) => (
          <Link
            key={h.id}
            href={`/h/${h.id}`}
            className="inline-flex items-center gap-2 rounded-xl border bg-card px-3.5 py-2 text-sm font-medium shadow-xs hover:bg-muted/70 transition-colors"
          >
            <Home className="size-3.5 text-primary" />
            <span>{h.name}</span>
            <ArrowUpRight className="size-3.5 text-muted-foreground" />
          </Link>
        ))}
      </div>
    </div>
  );
}
