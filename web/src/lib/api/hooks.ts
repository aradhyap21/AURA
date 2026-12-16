"use client";

import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { api } from "./client";
import type { FileRole } from "./types";
import type { Confidence } from "@/lib/learning/rules";

export const useUsage = () => useQuery({ queryKey: ["usage"], queryFn: api.usage });
export const useSubjects = () => useQuery({ queryKey: ["subjects"], queryFn: api.listSubjects });
export const useSubject = (id: string) => useQuery({ queryKey: ["subject", id], queryFn: () => api.getSubject(id), enabled: !!id });
export const useFiles = (id: string) =>
  useQuery({
    queryKey: ["files", id],
    queryFn: () => api.listFiles(id),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data?.some((f) => f.stage !== "done" && f.stage !== "failed") ? 2000 : false),
  });
export const useTopics = (id: string) => useQuery({ queryKey: ["topics", id], queryFn: () => api.listTopics(id), enabled: !!id });
export const useTopic = (id: string) => useQuery({ queryKey: ["topic", id], queryFn: () => api.getTopic(id), enabled: !!id });
export const useSource = (id: string) => useQuery({ queryKey: ["source", id], queryFn: () => api.getSource(id), enabled: !!id });
export const useQuiz = (id: string) => useQuery({ queryKey: ["quiz", id], queryFn: () => api.getQuiz(id), enabled: !!id });
export const useWritten = (id: string) => useQuery({ queryKey: ["written", id], queryFn: () => api.getWritten(id), enabled: !!id });
export const usePlan = (subjectId: string) => useQuery({ queryKey: ["plan", subjectId], queryFn: () => api.getPlan(subjectId), enabled: !!subjectId });
export const useRemediation = (id: string) => useQuery({ queryKey: ["remediation", id], queryFn: () => api.remediation(id), enabled: !!id });

function useInvalidating<V, R>(fn: (v: V) => Promise<R>, keys: (v: V, r: R) => QueryKey[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r, v) => Promise.all(keys(v, r).map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}

export const useCreateSubject = () =>
  useInvalidating(api.createSubject, () => [["subjects"], ["usage"]]);
export const useUpdateSubject = () =>
  useInvalidating(
    (v: { id: string; patch: Parameters<typeof api.updateSubject>[1] }) => api.updateSubject(v.id, v.patch),
    (v) => [["subjects"], ["subject", v.id]],
  );
export const useDeleteSubject = () =>
  useInvalidating((id: string) => api.deleteSubject(id), () => [["subjects"], ["usage"]]);
export const useUploadFiles = () =>
  useInvalidating(
    (v: { subjectId: string; items: { file: File; role: FileRole }[] }) => api.uploadFiles(v.subjectId, v.items),
    (v) => [["files", v.subjectId], ["subject", v.subjectId], ["subjects"], ["topics", v.subjectId]],
  );
export const useRetryFile = () =>
  useInvalidating((v: { fileId: string; subjectId: string }) => api.retryFile(v.fileId),
    (v) => [["files", v.subjectId], ["subject", v.subjectId], ["topics", v.subjectId]]);
export const useDeleteFile = () =>
  useInvalidating((v: { fileId: string; subjectId: string }) => api.deleteFile(v.fileId),
    (v) => [["files", v.subjectId], ["subject", v.subjectId], ["subjects"], ["topics", v.subjectId]]);
export const useStartQuiz = () =>
  useInvalidating((v: { topicId: string; mode: "quiz" | "placement" }) => api.startQuiz(v.topicId, v.mode),
    (v) => [["topic", v.topicId]]);
export const useAnswer = () =>
  useInvalidating(
    (v: { quizId: string; topicId: string; subjectId: string; questionId: string; optionIndex: number; confidence: Confidence }) =>
      api.answer(v.quizId, { questionId: v.questionId, optionIndex: v.optionIndex, confidence: v.confidence }),
    (v) => [["quiz", v.quizId], ["topic", v.topicId], ["topics", v.subjectId], ["subject", v.subjectId], ["subjects"]],
  );
export const useStartWritten = () =>
  useInvalidating((topicId: string) => api.startWritten(topicId), () => []);
export const useSubmitWritten = () =>
  useInvalidating((v: { writtenId: string; text: string; topicId: string; subjectId: string }) => api.submitWritten(v.writtenId, v.text),
    (v) => [["written", v.writtenId], ["topic", v.topicId], ["topics", v.subjectId], ["subject", v.subjectId], ["subjects"]]);
export const useCreatePlan = () =>
  useInvalidating((v: { subjectId: string; minutes: number }) => api.createPlan(v.subjectId, v.minutes),
    (v) => [["plan", v.subjectId]]);
export const useUpdatePlan = () =>
  useInvalidating((v: { planId: string; subjectId: string; steps: { id: string; done: boolean }[]; order: string[] }) =>
    api.updatePlan(v.planId, { steps: v.steps, order: v.order }), (v) => [["plan", v.subjectId]]);
export const useDeleteAccount = () => useInvalidating(() => api.deleteAccount(), () => []);
