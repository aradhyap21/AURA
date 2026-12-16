"use client";

import { useState } from "react";
import { useUploadFiles } from "@/lib/api/hooks";
import { toPending, type PendingFile } from "./pending";
import type { FileRole } from "@/lib/api/types";

/** Pending (not yet uploaded) files; once uploaded they live in the API, not here. */
export function useUploader(subjectId: string | null) {
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [rejected, setRejected] = useState<{ name: string; reason: string }[]>([]);
  const upload = useUploadFiles();
  return {
    pending, rejected, uploading: upload.isPending,
    add: (files: File[]) => setPending((p) => [...p, ...files.map(toPending)]),
    setRole: (key: string, role: FileRole) => setPending((p) => p.map((x) => (x.key === key ? { ...x, role } : x))),
    remove: (key: string) => setPending((p) => p.filter((x) => x.key !== key)),
    send: async (id: string | null = subjectId) => {
      if (!id || pending.length === 0) return;
      const res = await upload.mutateAsync({ subjectId: id, items: pending.map((p) => ({ file: p.file, role: p.role })) });
      setRejected(res.rejected);
      setPending([]);
    },
  };
}
