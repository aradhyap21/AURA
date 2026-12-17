import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/x',
  useSearchParams: () => new URLSearchParams(),
}));

import { setupMockApi } from '../helpers/mockServer';
import { AuthProvider } from '@/lib/auth/auth';
import WrittenPage from '@/app/app/subjects/[subjectId]/topics/[topicId]/written/[writtenId]/page';
import { api } from '@/lib/api/client';
import { loadState, saveState } from '@/mocks/db';

setupMockApi('demo-student');

async function setup() {
  const s = loadState('demo-student');
  s.progress.top_paging = { level: 5, streakCorrect: 0, streakWrong: 0, unresolvedMisconception: false, answered: 8, complete: false };
  saveState(s);
  const w = await api.startWritten('top_paging');
  const keywords = loadState('demo-student').written.find((x) => x.topicId === 'top_paging' && x.level === w.level)!.modelAnswerKeywords;
  return { w, keywords };
}

async function renderWritten(writtenId: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let r!: ReturnType<typeof render>;
  await act(async () => {
    r = render(
      <QueryClientProvider client={client}><AuthProvider>
        <Suspense fallback={null}><WrittenPage params={Promise.resolve({ subjectId: 'sub_os', topicId: 'top_paging', writtenId })} /></Suspense>
      </AuthProvider></QueryClientProvider>,
    );
  });
  return r;
}

const type = (text: string) => fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: text } });

describe('Written question page', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
  });

  it('passes a full answer and moves to Create', async () => {
    const { w, keywords } = await setup();
    await renderWritten(w.id);
    await screen.findByText('Optional · about 5 min');
    const filler = Array.from({ length: 70 }, (_, i) => `word${i}`).join(' ');
    type(`${keywords.join(' ')} ${filler}`);
    expect(screen.getByText(/\d+ words/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Submit for marking' }));
    expect(await screen.findByText('Passed')).toBeInTheDocument();
    expect(screen.getByText(/Create/, { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try Create' })).toBeInTheDocument();
  });

  it('asks for more when the answer is too short', async () => {
    const { w } = await setup();
    await renderWritten(w.id);
    await screen.findByText('Optional · about 5 min');
    expect(screen.getByRole('button', { name: 'Submit for marking' })).toBeDisabled();
    type('one two three four five six seven eight nine ten');
    await userEvent.click(screen.getByRole('button', { name: 'Submit for marking' }));
    expect(await screen.findByText('Not yet')).toBeInTheDocument();
    expect(screen.getByText('Write a few more lines. Aim for 4–6 in exam style.')).toBeInTheDocument();
  });

  it('restores the draft after a remount', async () => {
    const { w } = await setup();
    const { unmount } = await renderWritten(w.id);
    await screen.findByText('Optional · about 5 min');
    type('my half finished answer');
    unmount();
    await renderWritten(w.id);
    expect(await screen.findByLabelText('Your answer')).toHaveValue('my half finished answer');
  });
});
