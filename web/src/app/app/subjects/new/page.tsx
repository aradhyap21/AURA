"use client";

import { useState } from "react";
import Link from "next/link";
import { AppHeader } from "@/components/brand/AppHeader";
import { UsageMeter } from "@/components/common/UsageMeter";
import { DropZone } from "@/components/upload/DropZone";
import { FileRoleList } from "@/components/upload/FileRoleList";
import { ProcessingPanel } from "@/components/upload/ProcessingPanel";
import { RoleExplainer } from "@/components/upload/RoleExplainer";
import { RejectedList } from "@/components/upload/RejectedList";
import { useUploader } from "@/components/upload/useUploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/client";
import { useCreateSubject, useFiles, useSubject } from "@/lib/api/hooks";
import { LIMITS } from "@/lib/learning/limits";

export default function NewSubjectPage() {
  const [name, setName] = useState("");
  const [examDate, setExamDate] = useState("");
  const [examType, setExamType] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  // Reload-safe: the created subject id lives in the URL, everything else comes from the API.
  const [subjectId, setSubjectId] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("subject"));
  const create = useCreateSubject();
  const up = useUploader(subjectId);
  const { data: files } = useFiles(subjectId ?? "");
  // After a reload with ?subject= the form shows (and locks) the saved subject's details.
  const { data: saved } = useSubject(subjectId ?? "");
  const shown = subjectId && saved ? { name: saved.name, examDate: saved.examDate ?? "", examType: saved.examType ?? "" } : { name, examDate, examType };
  const fileCount = (files?.length ?? 0) + up.pending.length;
  const busy = create.isPending || up.uploading;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) { setNameError("Give your subject a name."); return; }
    setNameError(null);
    try {
      let id = subjectId;
      if (!id) {
        const s = await create.mutateAsync({ name: name.trim(), examDate: examDate || null, examType: examType.trim() || null });
        id = s.id;
        setSubjectId(id);
        window.history.replaceState(null, "", `?subject=${id}`);
      }
      await up.send(id);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    }
  };

  return (
    <>
      <AppHeader crumbs={[{ label: "My subjects", href: "/app" }, { label: "New subject" }]} />
      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_380px]">
        <form onSubmit={submit} noValidate className="space-y-6">
          <h1 className="font-display text-3xl font-bold text-ink">Add a <em className="text-accent">subject</em></h1>
          <div className="space-y-4">
            <div>
              <label htmlFor="subject-name" className="mb-1 block text-sm font-medium text-ink">Subject name</label>
              <Input id="subject-name" value={shown.name} disabled={!!subjectId} onChange={(e) => setName(e.target.value)} aria-invalid={!!nameError} aria-describedby={nameError ? "name-error" : undefined} placeholder="e.g. Operating Systems" />
              {nameError && <p id="name-error" role="alert" className="mt-1 text-sm text-bad">{nameError}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="exam-date" className="mb-1 block text-sm font-medium text-ink">Exam date</label>
                <Input id="exam-date" type="date" value={shown.examDate} disabled={!!subjectId} onChange={(e) => setExamDate(e.target.value)} />
              </div>
              <div>
                <label htmlFor="exam-type" className="mb-1 block text-sm font-medium text-ink">Exam type (optional)</label>
                <Input id="exam-type" value={shown.examType} disabled={!!subjectId} onChange={(e) => setExamType(e.target.value)} placeholder="e.g. End-sem" />
              </div>
            </div>
          </div>
          <DropZone onFiles={up.add} existingCount={fileCount} />
          <FileRoleList items={up.pending} onChange={up.setRole} onRemove={up.remove} onRetry={(k) => void up.retry(k, subjectId)} />
          <RejectedList items={up.rejected} />
          <RoleExplainer />
          <UsageMeter used={fileCount} limit={LIMITS.filesPerSubject} label="files" />
          {formError && <p role="alert" className="text-sm text-bad">{formError}</p>}
          <Button type="submit" disabled={busy || (!!subjectId && up.pending.length === 0)} className="bg-accent text-on-accent hover:bg-accent/90">
            {busy ? "Uploading…" : subjectId ? "Upload files" : "Create subject"}
          </Button>
        </form>
        <aside className="space-y-4">
          {subjectId ? (
            <>
              <ProcessingPanel subjectId={subjectId} />
              <Button asChild className="w-full bg-accent text-on-accent hover:bg-accent/90"><Link href={`/app/subjects/${subjectId}`}>Go to subject →</Link></Button>
            </>
          ) : (
            <p className="rounded-2xl border border-line bg-card p-5 text-sm text-ink">Once you create the subject, AURA reads your files here and topics start to appear.</p>
          )}
        </aside>
      </main>
    </>
  );
}
