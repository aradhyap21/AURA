"use client";

import { useRef, useState } from "react";
import { UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { checkFile, rejectionMessage, ACCEPTED_EXTENSIONS } from "@/lib/learning/limits";
import { cn } from "@/lib/utils";

export function DropZone({ onFiles, existingCount }: { onFiles: (files: File[]) => void; existingCount: number }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [rejected, setRejected] = useState<{ name: string; message: string }[]>([]);

  const handle = (list: FileList | File[] | null | undefined) => {
    const files = Array.from(list ?? []);
    if (files.length === 0) return;
    const accepted: File[] = [];
    const bad: { name: string; message: string }[] = [];
    for (const f of files) {
      const r = checkFile(f.name, f.size, existingCount + accepted.length);
      if (r) bad.push({ name: f.name, message: rejectionMessage(r) });
      else accepted.push(f);
    }
    setRejected(bad);
    if (accepted.length > 0) onFiles(accepted);
  };

  return (
    <div>
      <div
        data-testid="dropzone"
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); handle(e.dataTransfer?.files); }}
        className={cn("flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-line bg-card px-6 py-8 text-center", over && "border-accent bg-chip")}
      >
        <UploadCloud className="size-8 text-accent" aria-hidden />
        <p className="font-medium text-ink">Drag and drop your files here</p>
        <p className="text-sm text-ink">PDF, PowerPoint, Word, text or JPG/PNG · up to 50 MB each</p>
        <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>Browse files</Button>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          data-testid="file-input"
          accept={ACCEPTED_EXTENSIONS.join(",")}
          onChange={(e) => { handle(e.target.files); e.target.value = ""; }}
        />
      </div>
      {rejected.length > 0 && (
        <ul role="alert" className="mt-3 space-y-1.5">
          {rejected.map((r, i) => (
            <li key={`${r.name}-${i}`} className="rounded-lg bg-bad-bg px-3 py-2 text-sm text-bad">
              <b>{r.name}</b>: <span>{r.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
