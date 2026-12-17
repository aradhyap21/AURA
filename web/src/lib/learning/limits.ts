export const LIMITS = {
  subjects: 10, filesPerSubject: 30, pagesPerSubject: 300, fileSizeBytes: 50 * 1024 * 1024, askPerDay: 50,
} as const;

export const ACCEPTED_EXTENSIONS = ['.pdf', '.ppt', '.pptx', '.doc', '.docx', '.txt', '.jpg', '.jpeg', '.png'] as const;

export type FileRejection = 'unsupported_type' | 'too_large' | 'too_many_files';

export function checkFile(name: string, sizeBytes: number, existingFileCount: number): FileRejection | null {
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';
  if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(ext)) return 'unsupported_type';
  if (sizeBytes > LIMITS.fileSizeBytes) return 'too_large';
  if (existingFileCount >= LIMITS.filesPerSubject) return 'too_many_files';
  return null;
}

const MESSAGES: Record<FileRejection | 'too_many_pages' | 'too_many_subjects' | 'ask_limit', string> = {
  unsupported_type: "AURA can't read this file type yet. Use PDF, PowerPoint, Word, text or JPG/PNG.",
  too_large: 'This file is over 50 MB. Try splitting it or exporting a smaller PDF.',
  too_many_files: 'A subject can hold up to 30 files.',
  too_many_pages: 'This subject has reached 300 pages/slides.',
  too_many_subjects: 'You can have up to 10 subjects. Delete one to add another.',
  ask_limit: "You've used today's 50 questions. Ask AURA resets at midnight.",
};

export function rejectionMessage(r: FileRejection | 'too_many_pages' | 'too_many_subjects' | 'ask_limit'): string {
  return MESSAGES[r];
}

/** One file that would push the subject over the page cap, while the subject is not yet full. */
export function pageRoomMessage(filePages: number, left: number): string {
  return `This file has ${filePages} pages/slides, but this subject only has room for ${left} more (limit ${LIMITS.pagesPerSubject}).`;
}

/** Rejection text for a file over the page cap: "reached 300" only when the subject is already full. */
export function pageCapMessage(filePages: number, usedPages: number): string {
  const left = LIMITS.pagesPerSubject - usedPages;
  return left <= 0 ? rejectionMessage('too_many_pages') : pageRoomMessage(filePages, left);
}
