"use client";

import {
  CheckCircle2,
  HandCoins,
  Home,
  Pencil,
  Receipt,
  SkipForward,
  Sparkles,
  Trash2,
  UserMinus,
  UserPlus,
} from "lucide-react";
import type { Activity, Member } from "@/lib/types";
import { formatMoney } from "@/lib/money";
import { formatRelativeTime } from "@/lib/dates";

export function ActivityFeed({
  activity,
  members,
  currency,
}: {
  activity: Activity[];
  members: Member[];
  currency: string;
}) {
  const memberMap = new Map(members.map((m) => [m.id, m.display_name]));
  const nameOf = (id: unknown) =>
    typeof id === "string" && memberMap.get(id) ? memberMap.get(id)! : "Someone";

  if (activity.length === 0) {
    return (
      <div className="surface p-8 text-center space-y-2">
        <Sparkles className="size-6 text-muted-foreground mx-auto" />
        <p className="font-semibold">No activity yet</p>
        <p className="text-sm text-muted-foreground">
          Expenses, completed chores, and settlements show up here.
        </p>
      </div>
    );
  }

  function renderItem(item: Activity) {
    const actor = item.actor_id ? nameOf(item.actor_id) : null;
    const p = item.payload;

    switch (item.kind) {
      case "household_created":
        return {
          icon: <Home className="size-3.5 text-primary" />,
          text: (
            <>
              Created <span className="font-semibold">{String(p.name ?? "household")}</span>
            </>
          ),
        };
      case "member_joined":
        return {
          icon: <UserPlus className="size-3.5 text-positive" />,
          text: (
            <>
              <span className="font-semibold">{String(p.name ?? "Someone")}</span> joined the
              household
            </>
          ),
        };
      case "member_removed":
        return {
          icon: <UserMinus className="size-3.5 text-muted-foreground" />,
          text: (
            <>
              Removed <span className="font-semibold">{String(p.name ?? "a member")}</span>
            </>
          ),
        };
      case "expense_added": {
        const who = actor ?? nameOf(p.paid_by);
        const amt = formatMoney(Number(p.amount_cents ?? 0), currency);
        return {
          icon: <Receipt className="size-3.5 text-primary" />,
          text: (
            <>
              <span className="font-semibold">{who}</span> added{" "}
              <span className="font-semibold tabular">{amt}</span> for{" "}
              <span className="font-medium">{String(p.description ?? "an expense")}</span>
            </>
          ),
        };
      }
      case "expense_edited": {
        const amt = formatMoney(Number(p.amount_cents ?? 0), currency);
        return {
          icon: <Pencil className="size-3.5 text-muted-foreground" />,
          text: (
            <>
              <span className="font-semibold">{actor ?? "Someone"}</span> updated{" "}
              <span className="font-medium">{String(p.description ?? "an expense")}</span> ({amt})
            </>
          ),
        };
      }
      case "expense_deleted":
        return {
          icon: <Trash2 className="size-3.5 text-negative" />,
          text: (
            <>
              <span className="font-semibold">{actor ?? "Someone"}</span> deleted{" "}
              <span className="font-medium">{String(p.description ?? "an expense")}</span>
            </>
          ),
        };
      case "chore_added":
        return {
          icon: <Sparkles className="size-3.5 text-warning" />,
          text: (
            <>
              <span className="font-semibold">{actor ?? "Someone"}</span> added chore{" "}
              <span className="font-medium">{String(p.title ?? "")}</span>
            </>
          ),
        };
      case "chore_completed":
        return {
          icon: <CheckCircle2 className="size-3.5 text-positive" />,
          text: (
            <>
              <span className="font-semibold">{actor ?? "Someone"}</span> finished{" "}
              <span className="font-medium">{String(p.title ?? "a chore")}</span>
              {p.next_assignee ? (
                <span className="text-muted-foreground">
                  {" "}
                  · next up: {nameOf(p.next_assignee)}
                </span>
              ) : null}
            </>
          ),
        };
      case "settlement": {
        const amt = formatMoney(Number(p.amount_cents ?? 0), currency);
        return {
          icon: <HandCoins className="size-3.5 text-positive" />,
          text: (
            <>
              <span className="font-semibold">{nameOf(p.from)}</span> paid{" "}
              <span className="font-semibold">{nameOf(p.to)}</span>{" "}
              <span className="font-semibold tabular">{amt}</span>
            </>
          ),
        };
      }
      case "recurring_skipped":
        return {
          icon: <SkipForward className="size-3.5 text-muted-foreground" />,
          text: (
            <>
              <span className="font-semibold">{actor ?? "Someone"}</span> skipped recurring bill{" "}
              <span className="font-medium">{String(p.description ?? "")}</span>
            </>
          ),
        };
      default:
        return {
          icon: <Sparkles className="size-3.5 text-muted-foreground" />,
          text: <>Updated household</>,
        };
    }
  }

  return (
    <div className="surface overflow-hidden divide-y">
      {activity.map((item) => {
        const { icon, text } = renderItem(item);
        return (
          <div key={item.id} className="px-4 py-3 flex items-start gap-3 text-sm">
            <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-muted">
              {icon}
            </span>
            <div className="flex-1 min-w-0">
              <p className="leading-snug">{text}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {formatRelativeTime(item.created_at)}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
