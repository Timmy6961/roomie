"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Download,
  Loader2,
  Lock,
  Mail,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Household, Member, RecurringExpense } from "@/lib/types";
import {
  addMember,
  removeMember,
  renameMember,
  setHouseholdPassword,
  updateHousehold,
} from "@/lib/actions/household";
import { logRecurring, stopRecurring } from "@/lib/actions/expenses";
import { sendReminderEmail } from "@/lib/actions/reminders";
import { CURRENCIES, formatMoney, type CurrencyCode } from "@/lib/money";
import { formatShortDate } from "@/lib/dates";
import { MemberAvatar } from "@/components/member-avatar";
import { CopyLinkButton } from "@/components/household/copy-link-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function SettingsView({
  household,
  members,
  recurring,
}: {
  household: Household;
  members: Member[];
  recurring: RecurringExpense[];
}) {
  const [isPending, startTransition] = useTransition();

  const [name, setName] = useState(household.name);
  const [currency, setCurrency] = useState<CurrencyCode>(household.currency as CurrencyCode);

  const [newMemberName, setNewMemberName] = useState("");
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editingMemberName, setEditingMemberName] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [reminderEmail, setReminderEmail] = useState("");

  const activeMembers = members.filter((m) => !m.archived_at);
  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? "Former member";

  function handleSaveDetails(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateHousehold(household.id, { name, currency });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Household settings saved");
    });
  }

  function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    startTransition(async () => {
      const res = await addMember(household.id, newMemberName);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Added ${res.data.display_name}`);
      setNewMemberName("");
    });
  }

  function handleRenameMember(memberId: string) {
    if (!editingMemberName.trim()) return;
    startTransition(async () => {
      const res = await renameMember(household.id, memberId, editingMemberName);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Renamed");
      setEditingMemberId(null);
    });
  }

  function handleRemoveMember(member: Member) {
    startTransition(async () => {
      const res = await removeMember(household.id, member.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Removed ${member.display_name}`);
    });
  }

  function handleSetPassword(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await setHouseholdPassword(household.id, newPassword);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Household password updated");
      setNewPassword("");
    });
  }

  function handleRemovePassword() {
    startTransition(async () => {
      const res = await setHouseholdPassword(household.id, null);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Password removed");
    });
  }

  function handleSendReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!reminderEmail.trim()) return;
    startTransition(async () => {
      const res = await sendReminderEmail(household.id, reminderEmail);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Reminder sent to ${reminderEmail.trim()}`);
      setReminderEmail("");
    });
  }

  return (
    <div className="space-y-5 max-w-xl mx-auto">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon-sm">
          <Link href={`/h/${household.id}`} aria-label="Back to household">
            <ArrowLeft className="size-4" />
          </Link>
        </Button>
        <h1 className="text-xl font-bold tracking-tight">Household settings</h1>
      </div>

      {/* Share invite */}
      <section className="surface p-5 space-y-3">
        <div>
          <h2 className="font-semibold">Invite link</h2>
          <p className="text-sm text-muted-foreground">
            Anyone with this link can view balances, add expenses, and check off chores.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CopyLinkButton
            householdId={household.id}
            householdName={household.name}
            variant="default"
            size="lg"
          />
          <div className="rounded-xl bg-muted px-3.5 py-2.5 text-sm">
            <span className="text-muted-foreground mr-2">Code:</span>
            <span className="font-mono font-bold tracking-wider">{household.invite_code}</span>
          </div>
        </div>
      </section>

      {/* Household name & currency */}
      <form onSubmit={handleSaveDetails} className="surface p-5 space-y-4">
        <h2 className="font-semibold">Details</h2>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_120px] gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="settings-name">Household name</Label>
            <Input
              id="settings-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="settings-currency">Currency</Label>
            <Select value={currency} onValueChange={(v) => setCurrency(v as CurrencyCode)}>
              <SelectTrigger id="settings-currency" className="h-11 rounded-xl bg-card w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    {c.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button type="submit" disabled={isPending} id="save-details-btn">
          {isPending ? <Loader2 className="size-4 animate-spin" /> : "Save details"}
        </Button>
      </form>

      {/* Members */}
      <section className="surface p-5 space-y-4">
        <div>
          <h2 className="font-semibold">People ({activeMembers.length})</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Removing someone requires their balance to be settled first so no money is lost.
          </p>
        </div>

        <div className="divide-y rounded-xl border overflow-hidden">
          {activeMembers.map((m) => {
            const isEditing = editingMemberId === m.id;
            return (
              <div key={m.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleRenameMember(m.id);
                    }}
                    className="flex flex-1 items-center gap-2"
                  >
                    <Input
                      value={editingMemberName}
                      onChange={(e) => setEditingMemberName(e.target.value)}
                      maxLength={40}
                      className="h-9"
                      autoFocus
                    />
                    <Button type="submit" size="icon-sm" disabled={isPending} aria-label="Save name">
                      <Check className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setEditingMemberId(null)}
                      aria-label="Cancel"
                    >
                      <X className="size-4" />
                    </Button>
                  </form>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MemberAvatar name={m.display_name} size="sm" />
                      <span className="text-sm font-medium truncate">{m.display_name}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => {
                          setEditingMemberId(m.id);
                          setEditingMemberName(m.display_name);
                        }}
                        aria-label={`Rename ${m.display_name}`}
                      >
                        <Pencil className="size-3.5 text-muted-foreground" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={isPending || activeMembers.length <= 1}
                        onClick={() => handleRemoveMember(m)}
                        aria-label={`Remove ${m.display_name}`}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <form onSubmit={handleAddMember} className="flex gap-2">
          <Input
            id="add-member-input"
            placeholder="Add a housemate…"
            value={newMemberName}
            onChange={(e) => setNewMemberName(e.target.value)}
            maxLength={40}
          />
          <Button type="submit" variant="secondary" disabled={isPending || !newMemberName.trim()} id="add-member-btn">
            <Plus className="size-4" />
            Add
          </Button>
        </form>
      </section>

      {/* Recurring expenses */}
      <section className="surface p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Repeat className="size-4 text-primary" />
          <h2 className="font-semibold">Recurring expenses</h2>
        </div>
        {recurring.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            None yet. Pick “Weekly” or “Monthly” when adding rent, internet, or any recurring bill.
          </p>
        ) : (
          <div className="divide-y rounded-xl border overflow-hidden">
            {recurring.map((r) => (
              <div key={r.id} className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">
                    {r.description} ·{" "}
                    <span className="tabular">{formatMoney(r.amount_cents, household.currency)}</span>
                  </p>
                  <p className="text-xs text-muted-foreground capitalize">
                    {r.interval} · next due {formatShortDate(r.next_due_date)} · paid by{" "}
                    {nameOf(r.paid_by)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="xs"
                    variant="secondary"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await logRecurring(household.id, r.id);
                        if (!res.ok) toast.error(res.error);
                        else toast.success(`Logged ${r.description}`);
                      })
                    }
                  >
                    Log now
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await stopRecurring(household.id, r.id);
                        if (!res.ok) toast.error(res.error);
                        else toast.success(`Stopped repeating ${r.description}`);
                      })
                    }
                    className="text-destructive hover:text-destructive"
                  >
                    Stop
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Export & Email reminders */}
      <section className="surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Export &amp; reminders</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Download all expenses &amp; balances as CSV, or email a check-in summary.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <a href={`/api/h/${household.id}/export`} download>
              <Download className="size-4" />
              Export CSV
            </a>
          </Button>
        </div>

        <form onSubmit={handleSendReminder} className="pt-3 border-t space-y-2">
          <Label htmlFor="reminder-email" className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
            <Mail className="size-3.5" />
            Email balances &amp; overdue chores reminder (Resend)
          </Label>
          <div className="flex gap-2">
            <Input
              id="reminder-email"
              type="email"
              placeholder="housemate@example.com"
              value={reminderEmail}
              onChange={(e) => setReminderEmail(e.target.value)}
            />
            <Button type="submit" variant="secondary" disabled={isPending || !reminderEmail.trim()}>
              Send
            </Button>
          </div>
        </form>
      </section>

      {/* Optional household password */}
      <section className="surface p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="size-4 text-primary" />
            <h2 className="font-semibold">Household password</h2>
          </div>
          <span className="text-xs font-medium text-muted-foreground">
            {household.has_password ? "Enabled" : "Off"}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {household.has_password
            ? "Housemates need this password once per device. Changing it logs other devices out."
            : "Optional light protection on top of your private invite link."}
        </p>

        <form onSubmit={handleSetPassword} className="flex gap-2">
          <Input
            id="settings-password"
            type="password"
            placeholder={household.has_password ? "New password (min 4 chars)" : "Set password (min 4 chars)"}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={4}
            maxLength={100}
          />
          <Button type="submit" variant="secondary" disabled={isPending || newPassword.trim().length < 4}>
            {household.has_password ? "Update" : "Enable"}
          </Button>
        </form>

        {household.has_password && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleRemovePassword}
            disabled={isPending}
            className="text-destructive hover:text-destructive px-0"
          >
            Remove password protection
          </Button>
        )}
      </section>
    </div>
  );
}
