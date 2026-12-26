"use client";

import { useState } from "react";
import { Check, Link2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function CopyLinkButton({
  householdId,
  householdName,
  variant = "outline",
  size = "default",
  label = "Copy invite link",
  id,
  className,
}: {
  householdId: string;
  householdName: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
  size?: "default" | "sm" | "lg" | "xl" | "icon";
  label?: string;
  id?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    const url = `${window.location.origin}/h/${householdId}`;

    // Prefer clipboard for instant feedback; fall back cleanly if needed.
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Invite link copied — paste it in your group chat");
      setTimeout(() => setCopied(false), 2200);
      return;
    } catch {
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          await navigator.share({ title: householdName, url });
          return;
        } catch {
          // user cancelled
        }
      }
      toast.info(url);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={onCopy}
      className={cn(className)}
      aria-label={size === "icon" ? label : undefined}
      title={size === "icon" ? label : undefined}
      id={id}
    >
      {copied ? (
        <>
          <Check className="size-4 text-positive" />
          {size !== "icon" && <span>Copied!</span>}
        </>
      ) : (
        <>
          {size === "icon" ? <Share2 className="size-4" /> : <Link2 className="size-4" />}
          {size !== "icon" && <span>{label}</span>}
        </>
      )}
    </Button>
  );
}
