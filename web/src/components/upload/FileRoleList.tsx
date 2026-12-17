"use client";

import { X } from "lucide-react";
import { formatBytes } from "@/lib/format";
import type { FileRole } from "@/lib/api/types";
import { ROLE_LABELS, type PendingFile } from "./pending";

export function FileRoleList({ items, onChange, onRemove, onRetry }: {
  items: PendingFile[];
  onChange: (key: string, role: FileRole) => void;
  onRemove: (key: string) => void;
  onRetry?: (key: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <ul className="divide-y divide-line rounded-2xl border border-line bg-card">
      {items.map((it) => (
        <li key={it.key} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{it.file.name}</p>
            <p className="text-xs text-ink">{formatBytes(it.file.size)}{it.status === "uploading" && " · Uploading…"}</p>
            {it.status === "failed" && <p role="alert" className="mt-1 border-l-2 border-bad pl-2 text-sm text-ink">{it.error ?? "Upload failed."}</p>}
          </div>
          {it.status === "failed" && onRetry && (
            <button type="button" aria-label={`Retry ${it.file.name}`} onClick={() => onRetry(it.key)} className="rounded-lg border border-line px-2.5 py-1 text-sm font-medium text-ink hover:bg-chip focus-visible:outline-2 focus-visible:outline-accent">
              Retry
            </button>
          )}
          <label className="text-sm text-ink">
            <span className="sr-only">Role for {it.file.name}</span>
            <select
              value={it.role}
              disabled={it.status === "uploading"}
              onChange={(e) => onChange(it.key, e.target.value as FileRole)}
              className="rounded-lg border border-line bg-bg px-2 py-1.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent"
            >
              {(Object.keys(ROLE_LABELS) as FileRole[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
          </label>
          <button type="button" aria-label={`Remove ${it.file.name}`} disabled={it.status === "uploading"} onClick={() => onRemove(it.key)} className="rounded-md p-1 text-ink hover:bg-chip focus-visible:outline-2 focus-visible:outline-accent">
            <X className="size-4" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
