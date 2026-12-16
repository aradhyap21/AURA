import { cn } from "@/lib/utils";

export function UsageMeter({ used, limit, label }: { used: number; limit: number; label: string }) {
  const hot = limit > 0 && used / limit >= 0.8;
  return (
    <p className={cn("text-sm", hot ? "text-hot" : "text-ink")}>
      <span className="font-medium">{used} / {limit} {label}</span>
      {used >= limit && <span className="ml-2 font-semibold">Limit reached</span>}
    </p>
  );
}
