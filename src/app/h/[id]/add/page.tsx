import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getMeId, requireAccess } from "@/lib/access";
import { getMembers } from "@/lib/data";
import { AddExpensePageClient } from "@/components/expenses/add-expense-page-client";
import { Button } from "@/components/ui/button";

export default async function AddExpensePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [household, members, meId] = await Promise.all([
    requireAccess(id),
    getMembers(id),
    getMeId(id),
  ]);

  return (
    <div className="space-y-4 max-w-lg mx-auto">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon-sm">
          <Link href={`/h/${id}`} aria-label="Back to household">
            <ArrowLeft className="size-4" />
          </Link>
        </Button>
        <h1 className="text-xl font-bold tracking-tight">Add expense</h1>
      </div>

      <div className="surface p-5">
        <AddExpensePageClient
          householdId={id}
          currency={household.currency}
          members={members}
          meId={meId}
        />
      </div>
    </div>
  );
}
