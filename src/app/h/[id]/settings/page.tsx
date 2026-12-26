import { requireAccess } from "@/lib/access";
import { getMembers, getRecurring } from "@/lib/data";
import { SettingsView } from "@/components/household/settings-view";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [household, members, recurring] = await Promise.all([
    requireAccess(id),
    getMembers(id),
    getRecurring(id),
  ]);

  return <SettingsView household={household} members={members} recurring={recurring} />;
}
