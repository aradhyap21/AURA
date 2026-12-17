"use client";

import { useRef, useState } from "react";
import { useUploadFiles } from "@/lib/api/hooks";
import { ApiError } from "@/lib/api/client";
import { toPending, type PendingFile } from "./pending";
import type { FileRole } from "@/lib/api/types";

const MAX_IN_FLIGHT = 2;

/**
 * Pending (not yet uploaded) files; once uploaded they live in the API, not here.
 * Each file goes in its own request (the backend caps one request at 200 MB), at most 2 at a time across
 * every Send and Retry, so a failure of one file never fails the others.
 *
 * A file is "claimed" synchronously the moment a Send or Retry picks it up, in a ref rather than state, so a
 * second click (whose closure still sees the old list) can never send it again. A failure releases the claim
 * so Retry can pick it up; an upload that succeeded keeps it for good.
 */
export function useUploader(subjectId: string | null) {
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [rejected, setRejected] = useState<{ name: string; reason: string }[]>([]);
  const [active, setActive] = useState(0);
  const upload = useUploadFiles();
  const claimed = useRef(new Set<string>());
  const queue = useRef<{ id: string; item: PendingFile }[]>([]);
  const workers = useRef(0);
  const idle = useRef<(() => void)[]>([]);

  const patch = (key: string, p: Partial<PendingFile>) =>
    setPending((list) => list.map((x) => (x.key === key ? { ...x, ...p } : x)));

  const sendOne = async (id: string, item: PendingFile) => {
    patch(item.key, { status: "uploading", error: null });
    try {
      const res = await upload.mutateAsync({ subjectId: id, items: [{ file: item.file, role: item.role }] });
      setPending((list) => list.filter((x) => x.key !== item.key)); // accepted or rejected: either way it is decided
      if (res.rejected.length) setRejected((r) => [...r, ...res.rejected]);
    } catch (err) {
      claimed.current.delete(item.key); // released, so Retry can pick it up
      patch(item.key, { status: "failed", error: err instanceof ApiError ? err.message : "Something went wrong. Try again." });
    }
  };

  /** Claims the files, queues them, and resolves once the shared queue has fully drained. */
  const run = (id: string, items: PendingFile[]): Promise<void> => {
    for (const item of items) {
      if (claimed.current.has(item.key)) continue;
      claimed.current.add(item.key);
      queue.current.push({ id, item });
      patch(item.key, { status: "uploading", error: null });
    }
    const done = new Promise<void>((resolve) => idle.current.push(resolve));
    while (workers.current < MAX_IN_FLIGHT && queue.current.length > 0) {
      workers.current += 1;
      setActive(workers.current);
      void (async () => {
        try {
          for (let next = queue.current.shift(); next; next = queue.current.shift()) await sendOne(next.id, next.item);
        } finally {
          workers.current -= 1;
          setActive(workers.current);
          if (workers.current === 0) idle.current.splice(0).forEach((r) => r());
        }
      })();
    }
    if (workers.current === 0) idle.current.splice(0).forEach((r) => r());
    return done;
  };

  return {
    pending, rejected, uploading: active > 0,
    add: (files: File[]) => setPending((p) => [...p, ...files.map(toPending)]),
    setRole: (key: string, role: FileRole) => setPending((p) => p.map((x) => (x.key === key ? { ...x, role } : x))),
    remove: (key: string) => setPending((p) => p.filter((x) => x.key !== key)),
    /** Uploads every file that has not been sent yet or failed earlier. */
    send: async (id: string | null = subjectId) => {
      const todo = pending.filter((p) => !claimed.current.has(p.key));
      if (!id || todo.length === 0) return;
      if (workers.current === 0) setRejected([]); // a fresh round; a Send during an upload keeps earlier rejections
      await run(id, todo);
    },
    /** Retries one failed file. */
    retry: async (key: string, id: string | null = subjectId) => {
      const item = pending.find((p) => p.key === key && p.status === "failed" && !claimed.current.has(p.key));
      if (id && item) await run(id, [item]);
    },
  };
}
