import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** The title block at the top of an auth panel. It is the page's h1. */
export function AuthHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <h1 className="text-2xl font-bold leading-tight text-foreground">{title}</h1>
      {children && <p className="text-sm leading-relaxed text-muted-foreground">{children}</p>}
    </div>
  );
}

/** A "that is done" / "that did not work" screen: mark, title, words, actions. */
export function AuthStatus({
  icon: Icon,
  tone = "ok",
  title,
  children,
}: {
  icon: LucideIcon;
  tone?: "ok" | "problem";
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div
        aria-hidden="true"
        className={cn(
          "flex h-12 w-12 items-center justify-center",
          tone === "ok" ? "bg-primary text-primary-foreground" : "bg-destructive/10 text-destructive",
        )}
      >
        <Icon className="h-6 w-6" />
      </div>
      <h1 className="text-2xl font-bold leading-tight text-foreground">{title}</h1>
      {children}
    </div>
  );
}
