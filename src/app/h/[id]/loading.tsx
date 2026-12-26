import { Skeleton } from "@/components/ui/skeleton";

export default function HouseholdLoading() {
  return (
    <div className="space-y-4">
      <div className="surface p-5 space-y-3">
        <div className="flex justify-between items-center">
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-4 w-44" />
          </div>
          <Skeleton className="h-9 w-24 rounded-xl" />
        </div>
        <Skeleton className="h-14 w-full rounded-xl" />
      </div>

      <Skeleton className="h-11 w-full sm:w-72 rounded-xl" />

      <div className="surface p-4 space-y-3">
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
      </div>
    </div>
  );
}
