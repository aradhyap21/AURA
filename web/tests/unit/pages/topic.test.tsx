import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/app/subjects/sub_os/topics/x',
  useSearchParams: () => new URLSearchParams(),
}));

import { setupMockApi } from '../helpers/mockServer';
import { AuthProvider } from '@/lib/auth/auth';
import TopicPage from '@/app/app/subjects/[subjectId]/topics/[topicId]/page';
import { sanitizeNote } from '@/components/topic/NotesTab';
import { api } from '@/lib/api/client';

setupMockApi('demo-student');

const renderTopic = async (topicId: string) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let r!: ReturnType<typeof render>;
  await act(async () => {
    r = render(
      <QueryClientProvider client={client}><AuthProvider>
        <Suspense fallback={null}><TopicPage params={Promise.resolve({ subjectId: 'sub_os', topicId })} /></Suspense>
      </AuthProvider></QueryClientProvider>,
    );
  });
  return r;
};

describe('Topic page', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
  });

  it('shows notes with chips and switches the viewer caption', async () => {
    await renderTopic('top_cpu_scheduling');
    await screen.findByRole('heading', { level: 1, name: /CPU Scheduling/ });
    const list = (await screen.findByRole('region', { name: /30-second/ }).catch(() => null)) ?? (await screen.findByText('The 30-second version')).closest('section')!;
    const items = within(list).getAllByRole('listitem');
    expect(items.length).toBeGreaterThanOrEqual(4);
    const chips = within(list).getAllByRole('button', { name: /^L\d · s\d+$/ });
    expect(chips.length).toBeGreaterThanOrEqual(4);
    const viewer = screen.getByRole('region', { name: 'Slide viewer' });
    const captions: string[] = [];
    for (const chip of chips) {
      await userEvent.click(chip);
      await act(async () => {});
      const cap = await within(viewer).findByText((_, el) => el?.getAttribute('data-testid') === 'slide-caption').catch(() => null);
      if (cap?.textContent) captions.push(cap.textContent);
    }
    expect(captions.length).toBeGreaterThan(0);
    expect(new Set(captions).size).toBeGreaterThan(1);
    expect(screen.getByText(/How it's usually asked/)).toBeInTheDocument();
  });

  it('lists past-paper questions', async () => {
    await renderTopic('top_cpu_scheduling');
    await userEvent.click(await screen.findByRole('tab', { name: 'Past-paper questions' }));
    expect((await screen.findAllByText(/marks/)).length).toBeGreaterThan(0);
  });

  it('level card continues at the current level with no placement button', async () => {
    await renderTopic('top_cpu_scheduling');
    expect(await screen.findByRole('button', { name: 'Quiz me: continue at Understand' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Placement test/ })).toBeNull();
    expect(screen.getByText('One misconception to fix.')).toBeInTheDocument();
  });

  it('untested topic shows the placement banner and button', async () => {
    await renderTopic('top_paging');
    expect(await screen.findByText(/Know this already\?/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Placement test' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start quiz' })).toBeInTheDocument();
  });

  it('shows Resume quiz (1/10) after starting a quiz and remounting', async () => {
    const { unmount } = await renderTopic('top_paging');
    await screen.findByRole('button', { name: 'Start quiz' });
    await act(async () => { await api.startQuiz('top_paging', 'quiz'); });
    unmount();
    await renderTopic('top_paging');
    expect(await screen.findByRole('button', { name: 'Resume quiz (1/10)' })).toBeInTheDocument();
  });

  it('sanitises note html to b and i only', () => {
    const out = sanitizeNote('<b>ok</b> <i>x</i><img src=x onerror=alert(1)><script>bad()</script>');
    expect(out).not.toMatch(/<img|<script/);
    expect(out).toContain('<b>ok</b>');
    expect(out).toContain('<i>x</i>');
  });
});
