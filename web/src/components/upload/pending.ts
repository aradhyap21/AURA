import type { FileRole } from "@/lib/api/types";

export interface PendingFile {
  key: string; file: File; role: FileRole;
  /** 'uploading' while its own request is in flight; 'failed' after a network or server error (Retry is offered). */
  status: "pending" | "uploading" | "failed";
  error: string | null;
}

export const ROLE_LABELS: Record<FileRole, string> = {
  material: "Study material",
  past_paper: "Past paper",
  syllabus: "Syllabus",
};

export function defaultRole(name: string): FileRole {
  if (/paper|pyq|end-?sem|mid-?sem|question/i.test(name)) return "past_paper";
  if (/syllabus|curriculum/i.test(name)) return "syllabus";
  return "material";
}

let seq = 0;
export const toPending = (file: File): PendingFile => ({ key: `${file.name}-${file.size}-${seq++}`, file, role: defaultRole(file.name), status: "pending", error: null });
