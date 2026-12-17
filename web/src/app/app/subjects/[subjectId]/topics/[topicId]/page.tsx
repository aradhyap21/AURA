"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { X } from "lucide-react";
import { AppHeader } from "@/components/brand/AppHeader";
import { ErrorState } from "@/components/common/ErrorState";
import { AskAura } from "@/components/topic/AskAura";
import { DefinitionsTab } from "@/components/topic/DefinitionsTab";
import { LevelCard } from "@/components/topic/LevelCard";
import { NotesTab } from "@/components/topic/NotesTab";
import { PastPapersTab } from "@/components/topic/PastPapersTab";
import { SlideViewer } from "@/components/topic/SlideViewer";
import { TopicHeader } from "@/components/topic/TopicHeader";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "@/lib/api/client";
import { useFiles, useStartQuiz, useSubject, useTopic, useTopics } from "@/lib/api/hooks";

const TABS = ["notes", "definitions", "past-papers", "ask"] as const;
type Tab = (typeof TABS)[number];

export default function TopicPage({ params }: { params: Promise<{ subjectId: string; topicId: string }> }) {
  const { subjectId, topicId } = use(params);
  const topic = useTopic(topicId);
  const subject = useSubject(subjectId);
  const topics = useTopics(subjectId);
  const files = useFiles(subjectId);
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const qc = useQueryClient();
  const start = useStartQuiz();
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [bannerGone, setBannerGone] = useState(() => {
    try { return window.localStorage.getItem(`aura-placement-banner-${topicId}`) === "1"; } catch { return false; }
  });

  const q = search.get("tab");
  const current: Tab = tab ?? (TABS.includes(q as Tab) ? (q as Tab) : "notes");
  // On narrow screens the tab strip scrolls: keep the active tab visible on mount and when it changes.
  const tabsRef = useRef<HTMLDivElement>(null);
  const loaded = Boolean(topic.data);
  useEffect(() => {
    tabsRef.current?.querySelector<HTMLElement>('[role="tab"][data-state="active"]')
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [current, loaded]);
  function changeTab(v: string) {
    setTab(v as Tab);
    const sp = new URLSearchParams(search.toString());
    sp.set("tab", v);
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  }
  function dismiss() {
    setBannerGone(true);
    try { window.localStorage.setItem(`aura-placement-banner-${topicId}`, "1"); } catch { /* ignore */ }
  }
  async function placement() {
    try {
      const s = await start.mutateAsync({ topicId, mode: "placement" });
      await qc.invalidateQueries({ queryKey: ["activeQuiz", topicId] });
      router.push(`/app/subjects/${subjectId}/topics/${topicId}/quiz/${s.id}`);
    } catch (e) { toast.error(e instanceof ApiError ? e.message : "Couldn't start the placement test. Try again."); }
  }

  const header = <AppHeader crumbs={[{ label: "My subjects", href: "/app" }, { label: subject.data?.name ?? "Subject", href: `/app/subjects/${subjectId}` }, { label: topic.data?.title ?? "Topic" }]} />;
  if (topic.error) return <>{header}<main className="mx-auto max-w-6xl px-4 py-8"><ErrorState error={topic.error} onRetry={() => void topic.refetch()} /></main></>;
  const t = topic.data;
  if (!t) return <>{header}<main className="mx-auto max-w-6xl px-4 py-8"><div role="status" aria-label="Loading topic" className="h-40 animate-pulse rounded-2xl bg-chip" /></main></>;

  const unit = topics.data?.units.find((u) => u.id === t.unitId) ?? null;
  const paperCount = files.data?.filter((f) => f.role === "past_paper").length ?? 0;
  const showBanner = t.progress.answered === 0 && !bannerGone;

  return (
    <>
      {header}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <TopicHeader topic={t} unit={unit} paperCount={paperCount} />
        {showBanner && (
          <div role="region" aria-label="Placement test" className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-chip p-4 text-ink">
            <p className="flex-1 font-medium">Know this already? Take a 2-minute placement test.</p>
            <Button onClick={() => void placement()} disabled={start.isPending}>Take placement test</Button>
            <button type="button" onClick={dismiss} aria-label="Dismiss" className="rounded-md p-1 text-ink focus-visible:outline-2 focus-visible:outline-accent"><X className="size-4" aria-hidden /></button>
          </div>
        )}
        <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0 space-y-6">
            <Tabs value={current} onValueChange={changeTab}>
              <TabsList ref={tabsRef} className="max-w-full justify-start overflow-x-auto">
                <TabsTrigger value="notes">Exam notes</TabsTrigger>
                <TabsTrigger value="definitions">Key definitions</TabsTrigger>
                <TabsTrigger value="past-papers">Past-paper questions</TabsTrigger>
                <TabsTrigger value="ask">Ask AURA</TabsTrigger>
              </TabsList>
              <TabsContent value="notes"><NotesTab topic={t} selectedId={picked} onSelect={setPicked} /></TabsContent>
              <TabsContent value="definitions"><DefinitionsTab topic={t} selectedId={picked} onSelect={setPicked} /></TabsContent>
              <TabsContent value="past-papers"><PastPapersTab questions={t.pastPaperQuestions} /></TabsContent>
              <TabsContent value="ask"><AskAura topicId={topicId} /></TabsContent>
            </Tabs>
          </div>
          <aside className="space-y-4">
            <LevelCard topic={t} subjectId={subjectId} />
            <SlideViewer sources={t.sources} selectedId={picked} onSelect={setPicked} />
          </aside>
        </div>
      </main>
    </>
  );
}
