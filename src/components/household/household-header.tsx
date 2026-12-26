"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronDown, Plus, Settings, User, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { Household, Member } from "@/lib/types";
import { addMember, setMe } from "@/lib/actions/household";
import { rememberHousehold } from "@/lib/recent-households";
import { MemberAvatar } from "@/components/member-avatar";
import { CopyLinkButton } from "@/components/household/copy-link-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function HouseholdHeader({
  household,
  members,
  meId,
}: {
  household: Household;
  members: Member[];
  meId: string | null;
}) {
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");

  const activeMembers = members.filter((m) => !m.archived_at);
  const me = activeMembers.find((m) => m.id === meId) ?? null;

  useEffect(() => {
    rememberHousehold(household.id, household.name);
  }, [household.id, household.name]);

  function handleSelectMe(memberId: string | null) {
    startTransition(async () => {
      const res = await setMe(household.id, memberId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const chosen = activeMembers.find((m) => m.id === memberId);
      if (chosen) toast.success(`Signed in on this device as ${chosen.display_name}`);
    });
  }

  function handleAddSelf(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    startTransition(async () => {
      const res = await addMember(household.id, newName, { isMe: true });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Added ${res.data.display_name} to ${household.name}`);
      setNewName("");
      setAddOpen(false);
    });
  }

  const isSettings = pathname?.endsWith("/settings");

  return (
    <>
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto max-w-3xl px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href={`/h/${household.id}`}
              className="flex items-center gap-2 min-w-0 group"
              title={household.name}
            >
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs transition-transform group-hover:scale-[1.03]">
                <svg viewBox="0 0 24 24" fill="none" className="size-4" aria-hidden="true">
                  <path
                    d="M3.5 11.2 12 4.2l8.5 7M6.5 10.5V19a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-8.5"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="12" cy="14" r="2" fill="currentColor" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="font-bold text-[0.95rem] leading-tight truncate tracking-tight">
                  {household.name}
                </p>
                <p className="text-[11px] text-muted-foreground leading-tight truncate whitespace-nowrap">
                  {activeMembers.length} {activeMembers.length === 1 ? "person" : "people"} ·{" "}
                  <span className="font-mono">{household.invite_code}</span>
                </p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            {/* Device identity picker ("Who are you?") */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-9 rounded-xl px-2.5 gap-1.5"
                  id="who-am-i-trigger"
                  disabled={isPending}
                >
                  {me ? (
                    <>
                      <MemberAvatar name={me.display_name} size="xs" />
                      <span className="max-w-[72px] sm:max-w-[100px] truncate text-xs font-semibold">
                        {me.display_name}
                      </span>
                    </>
                  ) : (
                    <>
                      <User className="size-3.5 text-muted-foreground" />
                      <span className="text-xs font-medium">I&apos;m…</span>
                    </>
                  )}
                  <ChevronDown className="size-3 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52 rounded-xl">
                <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">
                  Who are you on this device?
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {activeMembers.map((m) => (
                  <DropdownMenuItem
                    key={m.id}
                    onClick={() => handleSelectMe(m.id)}
                    className="gap-2 cursor-pointer"
                  >
                    <MemberAvatar name={m.display_name} size="xs" />
                    <span className="flex-1 truncate">{m.display_name}</span>
                    {m.id === meId && <Check className="size-3.5 text-primary" />}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setAddOpen(true)} className="gap-2 cursor-pointer text-primary">
                  <Plus className="size-3.5" />
                  <span>Add yourself / housemate</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <CopyLinkButton
              householdId={household.id}
              householdName={household.name}
              variant="ghost"
              size="icon"
              className="text-muted-foreground hover:text-foreground"
            />

            <Button
              asChild
              variant={isSettings ? "secondary" : "ghost"}
              size="icon"
              aria-label="Household settings"
              className="text-muted-foreground hover:text-foreground"
            >
              <Link href={`/h/${household.id}/settings`} id="settings-link">
                <Settings className="size-[18px]" />
              </Link>
            </Button>

            <ThemeToggle />
          </div>
        </div>
      </header>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Join {household.name}</DialogTitle>
            <DialogDescription>
              Add your name so expenses and chores can be assigned to you.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddSelf} className="space-y-3 pt-1">
            <Input
              placeholder="Your name (e.g. Jordan)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={40}
              autoFocus
              required
            />
            <Button type="submit" size="lg" className="w-full" disabled={isPending || !newName.trim()}>
              {isPending ? <Loader2 className="size-4 animate-spin" /> : "Add & select me"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
