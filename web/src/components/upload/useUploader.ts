"use client";

import { useState } from "react";
import { useUploadFiles } from "@/lib/api/hooks";
import { ApiError } from "@/lib/api/client";
import { toPending, type PendingFile } from "./pending";
import type { FileRole } from "@/lib/api/types";

const MAX_IN_FLIGHT = 2;

/**
 * Pending (not yet uploaded) files; once uploaded they live in the API, not here.
 * Each file goes in its own request (the backend caps one request at 200 MB), at most 2 at a time,
 * so a failure of one file never fails the others.
 */
export function useUploader(subjectId: string | null) {
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [rejected, setRejected] = useState<{ name: string; reason: string }[]>([]);
  const [active, setActive] = useState(0);
  const upload = useUploadFiles();

  const patch = (key: string, p: Partial<PendingFile>) =>
    setPending((list) => list.map((x) => (x.key === key ? { ...x, ...p } : x)));

  const sendOne = async (id: string, item: PendingFile) => {
    patch(item.key, { status: "uploading", error: null });
    try {
      const res = await upload.mutateAsync({ subjectId: id, items: [{ file: item.file, role: item.role }] });
      setPending((list) => list.filter((x) => x.key !== item.key)); // accepted or rejected: either way it is decided
      if (res.rejected.length) setRejected((r) => [...r, ...res.rejected]);
    } catch (err) {
      patch(item.key, { status: "failed", error: err instanceof ApiError ? err.message : "Something went wrong. Try again." });
    }
  };

  const run = async (id: string, items: PendingFile[]) => {
    const queue = [...items];
    setActive((n) => n + 1);
    try {
      const worker = async () => { for (let it = queue.shift(); it; it = queue.shift()) await sendOne(id, it); };
      await Promise.all(Array.from({ length: Math.min(MAX_IN_FLIGHT, queue.length) }, worker));
    } finally {
      setActive((n) => n - 1);
    }
  };

  return {
    pending, rejected, uploading: active > 0,
    add: (files: File[]) => setPending((p) => [...p, ...files.map(toPending)]),
    setRole: (key: string, role: FileRole) => setPending((p) => p.map((x) => (x.key === key ? { ...x, role } : x))),
    remove: (key: string) => setPending((p) => p.filter((x) => x.key !== key)),
    /** Uploads every file that has not been sent yet or failed earlier. */
    send: async (id: string | null = subjectId) => {
      const todo = pending.filter((p) => p.status !== "uploading");
      if (!id || todo.length === 0) return;
      setRejected([]);
      await run(id, todo);
    },
    /** Retries one failed file. */
    retry: async (key: string, id: string | null = subjectId) => {
      const item = pending.find((p) => p.key === key && p.status === "failed");
      if (id && item) await run(id, [item]);
    },
  };
}
