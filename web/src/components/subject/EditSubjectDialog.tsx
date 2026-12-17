"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/client";
import { useUpdateSubject } from "@/lib/api/hooks";
import type { Subject } from "@/lib/api/types";

/** A small dialog to edit the subject name and exam date. */
export function EditSubjectDialog({ subject }: { subject: Subject }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(subject.name);
  const [examDate, setExamDate] = useState(subject.examDate ?? "");
  const [error, setError] = useState<string | null>(null);
  const update = useUpdateSubject();

  const onOpenChange = (o: boolean) => {
    setOpen(o);
    if (o) { setName(subject.name); setExamDate(subject.examDate ?? ""); setError(null); }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Give your subject a name."); return; }
    try {
      await update.mutateAsync({ id: subject.id, patch: { name: name.trim(), examDate: examDate || null } });
      setOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <button type="button" className="text-sm font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-accent">Edit subject</button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={save} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Edit subject</DialogTitle>
            <DialogDescription>Change the name or the exam date.</DialogDescription>
          </DialogHeader>
          <div>
            <label htmlFor="edit-subject-name" className="mb-1 block text-sm font-medium text-ink">Subject name</label>
            <Input id="edit-subject-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="edit-exam-date" className="mb-1 block text-sm font-medium text-ink">Exam date</label>
            <Input id="edit-exam-date" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
          </div>
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={update.isPending} className="bg-accent text-on-accent hover:bg-accent/90">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
