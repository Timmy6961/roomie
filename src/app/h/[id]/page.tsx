import { getMeId, requireAccess } from "@/lib/access";
import {
  getActivity,
  getBalances,
  getChores,
  getExpenses,
  getMembers,
  getRecurring,
  getSettlements,
} from "@/lib/data";
import { HouseholdDashboard } from "@/components/household/household-dashboard";

export const dynamic = "force-dynamic";

export default async function HouseholdPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const { created } = await searchParams;
  const household = await requireAccess(id);

  const [
    members,
    meId,
    { balances, payments, totalSpentCents },
    { expenses, hasMore },
    { open: openChores, done: doneChores },
    settlements,
    recurring,
    activity,
  ] = await Promise.all([
    getMembers(id),
    getMeId(id),
    getBalances(id),
    getExpenses(id),
    getChores(id),
    getSettlements(id),
    getRecurring(id),
    getActivity(id),
  ]);

  return (
    <HouseholdDashboard
      household={household}
      members={members}
      meId={meId}
      balances={balances}
      payments={payments}
      totalSpentCents={totalSpentCents}
      expenses={expenses}
      hasMoreExpenses={hasMore}
      openChores={openChores}
      doneChores={doneChores}
      settlements={settlements}
      recurring={recurring}
      activity={activity}
      justCreated={created === "1"}
    />
  );
}
