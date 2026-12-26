"use client";

import { useOptimistic, useState, useTransition } from "react";
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  RefreshCw,
  Repeat,
  Sparkles,
  Trash2,
  Undo2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import type { Chore, Member, Recurrence } from "@/lib/types";
import {
  completeChore,
  createChore,
  deleteChore,
  reopenChore,
  updateChore,
} from "@/lib/actions/chores";
import { addDaysIso, formatDueDate, formatRelativeTime, todayIso } from "@/lib/dates";
import { MemberAvatar } from "@/components/member-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const QUICK_CHORES = ["Take out trash", "Clean kitchen", "Vacuum living room", "Buy dish soap"];

export function ChoreSection({
  householdId,
  members,
  openChores,
  doneChores,
}: {
  householdId: string;
  members: Member[];
  openChores: Chore[];
  doneChores: Chore[];
}) {
  const activeMembers = members.filter((m) => !m.archived_at);
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const nameOf = (id: string | null) => (id ? memberMap.get(id)?.display_name ?? "Former member" : null);

  const [isPending, startTransition] = useTransition();
  const [optimisticCompletedIds, addOptimisticCompleted] = useOptimistic<string[], string>(
    [],
    (state, id) => [...state, id],
  );

  // Quick-add inline state
  const [quickTitle, setQuickTitle] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingChore, setEditingChore] = useState<Chore | null>(null);
  const [showDone, setShowDone] = useState(false);

  // Dialog form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState("");
  const [recurrence, setRecurrence] = useState<Recurrence>("none");
  const [rotate, setRotate] = useState(false);

  function openNewDialog(prefillTitle = "") {
    setEditingChore(null);
    setTitle(prefillTitle);
    setDescription("");
    setAssignedTo(null);
    setDueDate("");
    setRecurrence("none");
    setRotate(false);
    setDialogOpen(true);
  }

  function openEditDialog(chore: Chore) {
    setEditingChore(chore);
    setTitle(chore.title);
    setDescription(chore.description ?? "");
    setAssignedTo(chore.assigned_to);
    setDueDate(chore.due_date ?? "");
    setRecurrence(chore.recurrence);
    setRotate(chore.rotate);
    setDialogOpen(true);
  }

  function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    const clean = quickTitle.trim();
    if (!clean) return;
    setQuickTitle("");
    startTransition(async () => {
      const res = await createChore(householdId, { title: clean, recurrence: "none", rotate: false });
      if (!res.ok) {
        toast.error(res.error);
        setQuickTitle(clean);
        return;
      }
      toast.success(`Added “${clean}”`);
    });
  }

  function handleSaveDialog(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    startTransition(async () => {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        assigned_to: assignedTo,
        due_date: dueDate || null,
        recurrence,
        rotate: recurrence === "none" ? false : rotate,
      };
      const res = editingChore
        ? await updateChore(householdId, editingChore.id, payload)
        : await createChore(householdId, payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(editingChore ? "Chore updated" : `Added “${title.trim()}”`);
      setDialogOpen(false);
    });
  }

  function handleComplete(chore: Chore) {
    startTransition(async () => {
      addOptimisticCompleted(chore.id);
      const res = await completeChore(householdId, chore.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const nextId = res.data.nextId;
      toast.success(
        chore.recurrence !== "none"
          ? `Done! Next ${chore.recurrence} turn scheduled`
          : `Done: ${chore.title}`,
        {
          action: {
            label: "Undo",
            onClick: () => {
              startTransition(async () => {
                const undo = await reopenChore(householdId, chore.id, nextId);
                if (!undo.ok) toast.error(undo.error);
              });
            },
          },
        },
      );
    });
  }

  function handleReopen(chore: Chore) {
    startTransition(async () => {
      const res = await reopenChore(householdId, chore.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Moved “${chore.title}” back to open`);
    });
  }

  function handleDelete(chore: Chore) {
    startTransition(async () => {
      const res = await deleteChore(householdId, chore.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Chore deleted");
      setDialogOpen(false);
    });
  }

  const visibleOpen = openChores.filter((c) => !optimisticCompletedIds.includes(c.id));

  return (
    <div className="space-y-4">
      {/* Fast 3-second chore bar + full options button */}
      <form onSubmit={handleQuickAdd} className="surface p-3 flex items-center gap-2">
        <Input
          id="quick-chore-input"
          placeholder="Add a chore (e.g. Take out trash)…"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          maxLength={80}
          className="border-0 bg-transparent shadow-none focus-visible:ring-0 h-10 px-2"
        />
        {quickTitle.trim() ? (
          <Button type="submit" size="sm" disabled={isPending} id="quick-chore-submit">
            <Plus className="size-4" />
            Add
          </Button>
        ) : (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => openNewDialog("")}
            id="add-chore-options-btn"
          >
            <Plus className="size-4" />
            New chore
          </Button>
        )}
      </form>

      {/* Open chores */}
      {visibleOpen.length === 0 ? (
        <div className="surface p-8 text-center space-y-3">
          <div className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-positive-soft text-positive">
            <Sparkles className="size-5" />
          </div>
          <div className="space-y-1">
            <p className="font-semibold">All chores caught up</p>
            <p className="text-sm text-muted-foreground max-w-xs mx-auto">
              Add a one-off task or a weekly rotating chore so nobody has to nag in the group chat.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5 pt-1">
            {QUICK_CHORES.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => openNewDialog(suggestion)}
                className="rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                + {suggestion}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="surface overflow-hidden divide-y">
          {visibleOpen.map((chore) => {
            const assignee = nameOf(chore.assigned_to);
            const due = formatDueDate(chore.due_date);

            return (
              <div
                key={chore.id}
                className="px-4 py-3.5 flex items-start gap-3 hover:bg-muted/35 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => handleComplete(chore)}
                  disabled={isPending}
                  aria-label={`Mark ${chore.title} as done`}
                  className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground/35 text-transparent hover:border-positive hover:bg-positive-soft hover:text-positive transition-all active:scale-90"
                >
                  <Check className="size-3.5 stroke-[3]" />
                </button>

                <button
                  type="button"
                  onClick={() => openEditDialog(chore)}
                  className="flex-1 min-w-0 text-left space-y-1"
                >
                  <p className="text-sm font-semibold leading-snug">{chore.title}</p>
                  {chore.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2">{chore.description}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {assignee ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium">
                        <MemberAvatar name={assignee} size="xs" className="size-4 text-[9px]" />
                        {assignee}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                        <User className="size-3" />
                        Anyone
                      </span>
                    )}

                    {due && (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                          due.overdue
                            ? "bg-negative-soft text-negative"
                            : due.isToday
                              ? "bg-warning-soft text-warning"
                              : "bg-muted text-muted-foreground",
                        )}
                      >
                        <Calendar className="size-3" />
                        {due.label}
                      </span>
                    )}

                    {chore.recurrence !== "none" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground capitalize">
                        {chore.rotate ? (
                          <RefreshCw className="size-3" />
                        ) : (
                          <Repeat className="size-3" />
                        )}
                        {chore.recurrence}
                        {chore.rotate ? " · rotates" : ""}
                      </span>
                    )}
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Recently completed chores */}
      {doneChores.length > 0 && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowDone((v) => !v)}
            className="inline-flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
          >
            <CheckCircle2 className="size-3.5 text-positive" />
            <span>Completed recently ({doneChores.length})</span>
            {showDone ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>

          {showDone && (
            <div className="surface overflow-hidden divide-y opacity-85">
              {doneChores.map((chore) => {
                const who = nameOf(chore.completed_by) ?? nameOf(chore.assigned_to);
                return (
                  <div
                    key={chore.id}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium line-through text-muted-foreground truncate">
                        {chore.title}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {who ? `${who} · ` : ""}
                        {chore.completed_at ? formatRelativeTime(chore.completed_at) : "Done"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => handleReopen(chore)}
                      disabled={isPending}
                      className="text-muted-foreground"
                    >
                      <Undo2 className="size-3" />
                      Reopen
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit chore dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>{editingChore ? "Edit chore" : "New chore"}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveDialog} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="chore-title">Title</Label>
              <Input
                id="chore-title"
                placeholder="e.g. Take out recycling"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={80}
                autoFocus
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="chore-notes">
                Notes <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="chore-notes"
                placeholder="Bins go out before 7am Tuesday…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={500}
                rows={2}
              />
            </div>

            {/* Assignee pills */}
            <div className="space-y-2">
              <Label>Assigned to</Label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setAssignedTo(null)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors",
                    assignedTo === null
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  Anyone
                </button>
                {activeMembers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAssignedTo(m.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full pl-1.5 pr-3 py-1.5 text-xs font-medium border transition-colors",
                      assignedTo === m.id
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-foreground hover:bg-muted",
                    )}
                  >
                    <MemberAvatar name={m.display_name} size="xs" />
                    <span>{m.display_name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Due date + quick shortcuts */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="chore-due">Due date</Label>
                <div className="flex items-center gap-1">
                  {[
                    { label: "Today", value: todayIso() },
                    { label: "Tomorrow", value: addDaysIso(1) },
                    { label: "Next week", value: addDaysIso(7) },
                  ].map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => setDueDate(s.value)}
                      className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                    >
                      {s.label}
                    </button>
                  ))}
                  {dueDate && (
                    <button
                      type="button"
                      onClick={() => setDueDate("")}
                      className="text-[11px] text-muted-foreground hover:text-foreground px-1"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <Input
                id="chore-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>

            {/* Recurrence + Rotation */}
            <div className="space-y-3 rounded-xl bg-muted/55 p-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs">Repeats</Label>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-background/70 p-1">
                  {(
                    [
                      { value: "none", label: "Never" },
                      { value: "weekly", label: "Weekly" },
                      { value: "monthly", label: "Monthly" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setRecurrence(opt.value);
                        if (opt.value === "none") setRotate(false);
                      }}
                      className={cn(
                        "rounded-md py-1.5 text-xs font-medium transition-colors",
                        recurrence === opt.value
                          ? "bg-card text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {recurrence !== "none" && activeMembers.length > 1 && (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="space-y-0.5">
                    <Label htmlFor="chore-rotate" className="text-sm font-medium">
                      Rotate automatically
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Pass to the next housemate each time it’s marked done
                    </p>
                  </div>
                  <Switch id="chore-rotate" checked={rotate} onCheckedChange={setRotate} />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              {editingChore && (
                <Button
                  type="button"
                  variant="destructive"
                  size="lg"
                  onClick={() => handleDelete(editingChore)}
                  disabled={isPending}
                  aria-label="Delete chore"
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
              <Button type="submit" size="lg" className="flex-1" disabled={isPending} id="chore-save-btn">
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : editingChore ? (
                  "Save changes"
                ) : (
                  "Add chore"
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
