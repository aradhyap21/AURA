"use client";

import { use, useState } from "react";
import { AppHeader } from "@/components/brand/AppHeader";
import { UsageMeter } from "@/components/common/UsageMeter";
import { ErrorState } from "@/components/common/ErrorState";
import { DropZone } from "@/components/upload/DropZone";
import { FileRoleList } from "@/components/upload/FileRoleList";
import { ProcessingPanel } from "@/components/upload/ProcessingPanel";
import { RoleExplainer } from "@/components/upload/RoleExplainer";
import { RejectedList } from "@/components/upload/RejectedList";
import { useUploader } from "@/components/upload/useUploader";
import { Button } from "@/components/ui/button";
import { useFiles, useSubject } from "@/lib/api/hooks";
import { ApiError } from "@/lib/api/client";
import { LIMITS } from "@/lib/learning/limits";

export default function AddFilesPage({ params }: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = use(params);
  const { data: subject, error, refetch } = useSubject(subjectId);
  const { data: files } = useFiles(subjectId);
  const up = useUploader(subjectId);
  const [formError, setFormError] = useState<string | null>(null);
  const fileCount = (files?.length ?? 0) + up.pending.length;

  const send = async () => {
    setFormError(null);
    try { await up.send(); } catch (err) { setFormError(err instanceof ApiError ? err.message : "Something went wrong. Try again."); }
  };

  return (
    <>
      <AppHeader crumbs={[
        { label: "My subjects", href: "/app" },
        { label: subject?.name ?? "Subject", href: `/app/subjects/${subjectId}` },
        { label: "Add files" },
      ]} />
      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_380px]">
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-bold text-ink">Add <em className="text-accent">files</em></h1>
            <DropZone onFiles={up.add} existingCount={fileCount} />
            <FileRoleList items={up.pending} onChange={up.setRole} onRemove={up.remove} onRetry={(k) => void up.retry(k)} />
            <RejectedList items={up.rejected} />
            <RoleExplainer />
            <UsageMeter used={fileCount} limit={LIMITS.filesPerSubject} label="files" />
            {formError && <p role="alert" className="text-sm text-bad">{formError}</p>}
            <Button disabled={up.uploading || up.pending.length === 0} onClick={() => void send()} className="bg-accent text-on-accent hover:bg-accent/90">
              {up.uploading ? "Uploading…" : "Upload files"}
            </Button>
          </div>
        )}
        <aside><ProcessingPanel subjectId={subjectId} /></aside>
      </main>
    </>
  );
}
