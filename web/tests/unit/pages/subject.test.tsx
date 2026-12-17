import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/app/subjects/x',
  useSearchParams: () => new URLSearchParams(),
}));

import { setupNodeFormData } from '../helpers/formdata';
import { advance, setupMockApi } from '../helpers/mockServer';
import { AuthProvider } from '@/lib/auth/auth';
import SubjectPage from '@/app/app/subjects/[subjectId]/page';
import { api } from '@/lib/api/client';

setupMockApi('demo-student');

let client: QueryClient;
const renderSubject = async (id: string) => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    render(
      <QueryClientProvider client={client}><AuthProvider>
        <Suspense fallback={null}><SubjectPage params={Promise.resolve({ subjectId: id })} /></Suspense>
      </AuthProvider></QueryClientProvider>,
    );
  });
};
const file = setupNodeFormData();

describe('Subject page', () => {
  beforeEach(() => {
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
  });

  it('lists 6 high-priority rows with the misconception detail', async () => {
    await renderSubject('sub_os');
    const group = await screen.findByRole('region', { name: /High priority · 6/ });
    expect(within(group).getAllByRole('listitem')).toHaveLength(6);
    const row = within(group).getByText(/^CPU Scheduling/).closest('li')!;
    expect(within(row).getByText('Misconception')).toBeInTheDocument();
    expect(within(row).getByRole('img', { name: 'At Understand · next Apply' })).toBeInTheDocument();
  });

  it('by unit shows missing syllabus topics', async () => {
    await renderSubject('sub_os');
    await userEvent.click(await screen.findByRole('button', { name: 'By unit' }));
    expect(screen.getByText('Disk scheduling (Unit 5) — No material found')).toBeInTheDocument();
  });

  it('needs-work card lists reasons', async () => {
    await renderSubject('sub_os');
    const card = await screen.findByRole('region', { name: 'Needs work' });
    expect(within(card).getByText(/^CPU Scheduling/).closest('li')).toHaveTextContent('Misconception');
    expect(within(card).getByText(/Semaphores/).closest('li')).toHaveTextContent('Stuck at Remember');
    expect(within(card).getByText(/Revise weak topics \(\d+\)/)).toBeInTheDocument();
  });

  it('shows the processing message while the only file is processing', async () => {
    const s = await api.createSubject({ name: 'Networks', examDate: null, examType: null });
    await api.uploadFiles(s.id, [{ file: file('a.pdf'), role: 'material' }]);
    await renderSubject(s.id);
    expect(await screen.findByText(/Reading your files… topics will appear here/)).toBeInTheDocument();
  });

  it('shows the all-failed state for corrupt.pdf', async () => {
    const s = await api.createSubject({ name: 'Networks', examDate: null, examType: null });
    await api.uploadFiles(s.id, [{ file: file('corrupt.pdf'), role: 'material' }]);
    advance(10);
    await renderSubject(s.id);
    expect(await screen.findByText("We couldn't read any of your files")).toBeInTheDocument();
  });

  it('keeps order until Refresh is clicked after the ranking changes', async () => {
    const s = await api.createSubject({ name: 'Networks', examDate: null, examType: null });
    await api.uploadFiles(s.id, [{ file: file('a.pdf'), role: 'material' }]);
    advance(10);
    await renderSubject(s.id);
    await screen.findByRole('region', { name: /High priority/ });
    const titles = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    const before = titles();
    expect(screen.queryByText('Ranking updated')).not.toBeInTheDocument();
    await api.uploadFiles(s.id, [{ file: file('b.pdf'), role: 'material' }]);
    advance(20);
    await act(async () => { await client.invalidateQueries({ queryKey: ['topics', s.id] }); });
    expect(await screen.findByText('Ranking updated')).toBeInTheDocument();
    expect(titles()).toEqual(before);
    fireEvent.click(screen.getByRole('button', { name: /Refresh/ }));
    expect(screen.queryByText('Ranking updated')).not.toBeInTheDocument();
  });

  it('reorders only after Refresh when the ranking version changes', async () => {
    const real = await api.listTopics('sub_os');
    const [a, b] = real.topics.filter((t) => t.priority === 'high');
    const mk = (version: number, order: typeof real.topics) => ({ ...real, rankingVersion: version, topics: order });
    const spy = vi.spyOn(api, 'listTopics').mockResolvedValue(mk(1, [a, b]));
    await renderSubject('sub_os');
    const titles = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    await screen.findByRole('region', { name: /High priority · 2/ });
    expect(titles()).toEqual([a.title, b.title]);
    spy.mockResolvedValue(mk(2, [b, a]));
    await act(async () => { await client.invalidateQueries({ queryKey: ['topics', 'sub_os'] }); });
    expect(await screen.findByText('Ranking updated')).toBeInTheDocument();
    expect(titles()).toEqual([a.title, b.title]);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(titles()).toEqual([b.title, a.title]);
    spy.mockRestore();
  });

  it('edits the subject name and exam date in a dialog', async () => {
    await renderSubject('sub_os');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit subject' }));
    const dialog = await screen.findByRole('dialog');
    const name = within(dialog).getByLabelText('Subject name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Operating Systems II');
    fireEvent.change(within(dialog).getByLabelText('Exam date'), { target: { value: '2027-01-15' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await vi.waitFor(async () => {
      const s = await api.getSubject('sub_os');
      expect(s.name).toBe('Operating Systems II');
      expect(s.examDate).toBe('2027-01-15');
    });
    expect(await screen.findByText('Operating Systems II')).toBeInTheDocument();
  });
});
