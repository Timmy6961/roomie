"use client";

import { useRouter } from "next/navigation";
import type { Member } from "@/lib/types";
import { ExpenseForm } from "@/components/expenses/expense-form";

export function AddExpensePageClient({
  householdId,
  currency,
  members,
  meId,
}: {
  householdId: string;
  currency: string;
  members: Member[];
  meId: string | null;
}) {
  const router = useRouter();
  return (
    <ExpenseForm
      householdId={householdId}
      currency={currency}
      members={members}
      meId={meId}
      onDone={() => {
        router.push(`/h/${householdId}`);
        router.refresh();
      }}
    />
  );
}
