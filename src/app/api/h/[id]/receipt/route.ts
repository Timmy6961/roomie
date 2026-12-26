import { NextRequest, NextResponse } from "next/server";
import { getAccess } from "@/lib/access";
import { db, RECEIPTS_BUCKET } from "@/lib/supabase/server";

/**
 * Serves a private receipt photo after checking household access.
 * Validates that the requested object path is strictly inside `<householdId>/`.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const access = await getAccess(id);
  if (access.status !== "ok") {
    return NextResponse.json({ error: "Unauthorized" }, { status: access.status === "locked" ? 401 : 404 });
  }

  const path = req.nextUrl.searchParams.get("path");
  if (!path || !path.startsWith(`${id}/`) || path.includes("..")) {
    return NextResponse.json({ error: "Invalid receipt path" }, { status: 400 });
  }

  const { data, error } = await db().storage.from(RECEIPTS_BUCKET).download(path);
  if (error || !data) {
    return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
  }

  const bytes = await data.arrayBuffer();
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": data.type || "image/jpeg",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
