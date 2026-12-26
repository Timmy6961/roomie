import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAccess, getMeId } from "@/lib/access";
import { getMembers } from "@/lib/data";
import { PasswordGate } from "@/components/household/password-gate";
import { HouseholdHeader } from "@/components/household/household-header";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const state = await getAccess(id);
  if (state.status === "not_found") return { title: "Household not found" };
  return { title: state.household.name };
}

export default async function HouseholdLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const state = await getAccess(id);

  if (state.status === "not_found") {
    notFound();
  }

  if (state.status === "locked") {
    return <PasswordGate householdId={id} householdName={state.household.name} />;
  }

  const [members, meId] = await Promise.all([getMembers(id), getMeId(id)]);

  return (
    <div className="min-h-dvh flex flex-col">
      <HouseholdHeader household={state.household} members={members} meId={meId} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-28 sm:pb-16">{children}</main>
    </div>
  );
}
