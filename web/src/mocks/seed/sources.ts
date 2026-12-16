import type { FileRole, SubjectFile } from '@/lib/api/types';

export interface SourceDef {
  id: string; label: string; fileName: string; locator: string; svg: string; caption: string | null;
}

const L = {
  1: 'Lecture 1 — Intro & Processes.pptx',
  2: 'Lecture 2 — Threads.pptx',
  3: 'Lecture 3 — Scheduling.pptx',
  4: 'Lecture 4 — Synchronization.pptx',
  5: 'Lecture 5 — Deadlocks.pptx',
  6: 'Lecture 6 — Main Memory.pptx',
  7: 'Lecture 7 — Virtual Memory.pptx',
  8: 'Lecture 8 — File Systems.pptx',
  9: 'Lecture 9 — I/O, Protection & Virtualization.pptx',
} as const;
const G1 = 'Galvin Ch 5–7 (scanned).pdf';
const G2 = 'Galvin Ch 8–10.pdf';
const QR = 'OS Quick Revision Notes.pdf';

function slide(n: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9, s: number, svg: string, caption: string | null): SourceDef {
  return { id: `src_l${n}_s${s}`, label: `L${n} · s${s}`, fileName: L[n], locator: `slide ${s}`, svg, caption };
}
function page(file: string, p: number, svg: string, caption: string | null): SourceDef {
  return { id: `src_${file === G1 ? 'g1' : file === G2 ? 'g2' : 'qr'}_p${p}`, label: file === QR ? `Notes p. ${p}` : `Galvin p. ${p}`, fileName: file, locator: `page ${p}`, svg, caption };
}

/** Every slide or page the seed content cites. Keys are used by topic specs. */
export const SOURCE_DEFS: Record<string, SourceDef> = {
  L1s4: slide(1, 4, 'os-structure', 'AURA read this diagram: layers from user applications through the system-call interface and kernel to hardware. System calls move the CPU from user mode to kernel mode.'),
  L1s9: slide(1, 9, 'os-structure', null),
  L1s12: slide(1, 12, 'process-states', 'AURA read this diagram: process state diagram with New, Ready, Running, Waiting and Terminated, and the events that cause each transition.'),
  L1s15: slide(1, 15, 'pcb', 'AURA read this diagram: the fields of a process control block, and a context switch that saves one process and loads another.'),
  L1s22: slide(1, 22, 'ipc', 'AURA read this diagram: shared memory (a shared region both processes map) compared with message passing through the kernel.'),
  L2s7: slide(2, 7, 'threads', 'AURA read this diagram: many-to-one, one-to-one and many-to-many mappings of user threads to kernel threads.'),
  L2s12: slide(2, 12, 'threads', null),
  L3s4: slide(3, 4, 'sched-criteria', null),
  L3s9: slide(3, 9, 'fcfs-gantt', 'AURA read this diagram: an FCFS Gantt chart where P1 (burst 24) runs before P2 and P3 (burst 3 each), giving an average waiting time of 17 ms: the convoy effect.'),
  L3s11: slide(3, 11, 'sched-criteria', null),
  L3s14: slide(3, 14, 'rr-gantt', 'AURA read this diagram: a Gantt chart showing RR with quantum 4. P1 is preempted twice; average waiting time is 5.66 ms.'),
  G1p212: page(G1, 212, 'sched-criteria', null),
  L4s6: slide(4, 6, 'semaphore', null),
  L4s8: slide(4, 8, 'semaphore', 'AURA read this diagram: wait() and signal() on a semaphore, and the wait(mutex) / signal(mutex) pattern around a critical section.'),
  L4s14: slide(4, 14, 'classic-problems', null),
  L4s19: slide(4, 19, 'classic-problems', 'AURA read this diagram: five philosophers around a table with one chopstick between each pair. If all pick up their left chopstick, no one can eat: deadlock.'),
  L5s6: slide(5, 6, 'deadlock-rag', null),
  L5s10: slide(5, 10, 'deadlock-rag', 'AURA read this diagram: a resource allocation graph with processes P1 and P2 and resources R1 and R2 forming a cycle, which means deadlock for single-instance resources.'),
  L5s17: slide(5, 17, 'bankers', 'AURA read this diagram: the Banker\'s algorithm tables (Allocation and Need) with Available = (3, 3, 2) and the safe sequence P1, P3, P4, P0, P2.'),
  L5s21: slide(5, 21, 'deadlock-rag', null),
  L6s6: slide(6, 6, 'contiguous', 'AURA read this diagram: contiguous memory with two small holes between processes. 30K is free in total, but not in one block: external fragmentation.'),
  L6s15: slide(6, 15, 'paging', 'AURA read this diagram: a logical address split into page number p and offset d. The page table maps p to frame f, and the physical address is f with the same offset d.'),
  L6s19: slide(6, 19, 'paging', null),
  L7s4: slide(7, 4, 'paging', null),
  L7s11: slide(7, 11, 'page-replacement', 'AURA read this diagram: fault counts for the reference string 1 2 3 4 1 2 5 1 2 3 4 5. FIFO gives 9 faults with 3 frames but 10 with 4 frames: Belady\'s anomaly.'),
  L7s20: slide(7, 20, 'thrashing', 'AURA read this diagram: CPU utilisation rises with multiprogramming, then collapses once processes spend more time paging than executing: thrashing.'),
  L8s9: slide(8, 9, 'file-inode', 'AURA read this diagram: a UNIX inode with direct blocks and single, double and triple indirect pointers leading to data blocks.'),
  L8s5: slide(8, 5, 'file-inode', null),
  L8s14: slide(8, 14, 'file-inode', null),
  L9s6: slide(9, 6, 'io-protection', null),
  L9s12: slide(9, 12, 'io-protection', null),
  L9s18: slide(9, 18, 'io-protection', null),
  G2p341: page(G2, 341, 'file-inode', null),
  QRp3: page(QR, 3, 'process-states', null),
};

const base = { subjectId: '', error: null as string | null };
type F = Pick<SubjectFile, 'name' | 'sizeBytes' | 'role' | 'kind' | 'pages'> & { detail: string };
const MB = 1024 * 1024;
const files: F[] = [
  ...(Object.values(L) as string[]).map((name, i): F => ({ name, sizeBytes: Math.round((2.2 + i * 0.7) * MB), role: 'material', kind: 'pptx', pages: [34, 28, 26, 31, 29, 33, 36, 30, 27][i], detail: 'Done' })),
  { name: G1, sizeBytes: Math.round(18.4 * MB), role: 'material', kind: 'pdf', pages: 96, detail: 'Done · scanned pages read with OCR' },
  { name: G2, sizeBytes: Math.round(6.1 * MB), role: 'material', kind: 'pdf', pages: 84, detail: 'Done' },
  { name: QR, sizeBytes: Math.round(1.3 * MB), role: 'material', kind: 'pdf', pages: 22, detail: 'Done' },
  { name: 'OS End-sem 2024.pdf', sizeBytes: Math.round(0.6 * MB), role: 'past_paper', kind: 'pdf', pages: 4, detail: 'Done · 31 questions found' },
  { name: 'OS Mid-sem 2024.pdf', sizeBytes: Math.round(0.4 * MB), role: 'past_paper', kind: 'pdf', pages: 3, detail: 'Done · 18 questions found' },
  { name: 'OS End-sem 2023.pdf', sizeBytes: Math.round(0.6 * MB), role: 'past_paper', kind: 'pdf', pages: 4, detail: 'Done · 29 questions found' },
  { name: 'OS Mid-sem 2023.pdf', sizeBytes: Math.round(0.4 * MB), role: 'past_paper', kind: 'pdf', pages: 3, detail: 'Done · 16 questions found' },
  { name: 'Syllabus — CS301.docx', sizeBytes: Math.round(0.05 * MB), role: 'syllabus', kind: 'docx', pages: 2, detail: 'Done · 5 units found' },
];

/** The 18 readable seed files (all done) plus one failed scan. `subjectId` and ids are set by the caller. */
export function seedFiles(subjectId: string, createdAt: string): SubjectFile[] {
  const done = files.map((f, i): SubjectFile => ({
    ...base, ...f, id: `file_${subjectId}_${String(i + 1).padStart(2, '0')}`, subjectId, stage: 'done',
    progress: null, createdAt,
  }));
  const failed: SubjectFile = {
    ...base, id: `file_${subjectId}_${String(files.length + 1).padStart(2, '0')}`, subjectId, name: 'Lab-manual-scan.pdf',
    sizeBytes: Math.round(9.8 * MB), role: 'material' as FileRole, kind: 'pdf', pages: 40, stage: 'failed', progress: null,
    detail: 'Failed', error: "We couldn't read this scan. The pages may be too blurry.", createdAt,
  };
  return [...done, failed];
}
