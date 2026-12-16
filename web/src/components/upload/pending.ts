import type { FileRole } from "@/lib/api/types";

export interface PendingFile { key: string; file: File; role: FileRole }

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
export const toPending = (file: File): PendingFile => ({ key: `${file.name}-${file.size}-${seq++}`, file, role: defaultRole(file.name) });
