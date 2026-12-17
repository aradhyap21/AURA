import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/app/subjects/sub_os/revise',
  useSearchParams: () => new URLSearchParams(),
}));

import { setupMockApi } from '../helpers/mockServer';
import { AuthProvider } from '@/lib/auth/auth';
import RevisePage from '@/app/app/subjects/[subjectId]/revise/page';
import { api, ApiError } from '@/lib/api/client';
import userEvent from '@testing-library/user-event';
import { loadState, saveState } from '@/mocks/db';

setupMockApi('demo-student');

const renderPage = async () => {
  let r!: ReturnType<typeof render>;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    r = render(
      <QueryClientProvider client={client}><AuthProvider>
        <Suspense fallback={null}><RevisePage params={Promise.resolve({ subjectId: 'sub_os' })} /></Suspense>
      </AuthProvider></QueryClientProvider>,
    );
  });
  return r;
};

describe('Revise page', () => {
  beforeEach(() => {
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
  });

  it('lists CPU Scheduling first with its misconception quote', async () => {
    await renderPage();
    expect(await screen.findByText('1 of 2')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'CPU Scheduling Algorithms' })).toBeInTheDocument();
    expect(await screen.findByText(/You answered:/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Re-quiz at/ })).toBeInTheDocument();
  });

  it('drops a topic once it is no longer weak', async () => {
    const s = loadState('demo-student');
    s.progress['top_cpu_scheduling'] = { ...s.progress['top_cpu_scheduling'], level: 3, unresolvedMisconception: false };
    saveState(s);
    await renderPage();
    expect(await screen.findByText('1 of 1')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /Semaphores/ })).toBeInTheDocument();
  });

  it('shows the empty state with no weak topics', async () => {
    const s = loadState('demo-student');
    for (const k of Object.keys(s.progress)) s.progress[k] = { ...s.progress[k], level: 3, unresolvedMisconception: false };
    saveState(s);
    await renderPage();
    expect(await screen.findByText('Nothing weak right now. Nice.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to subject' })).toBeInTheDocument();
  });

  it('shows the severity pill and keeps ticks across reloads', async () => {
    window.sessionStorage.clear();
    const first = await renderPage();
    await screen.findByRole('heading', { name: 'CPU Scheduling Algorithms' });
    expect(screen.getAllByText(/^(Critical|Weak|Moderate)$/).length).toBe(1);
    const box = (await screen.findAllByRole('checkbox'))[0];
    await userEvent.click(box);
    expect(box).toBeChecked();
    first.unmount();
    await renderPage();
    await waitFor(async () => expect((await screen.findAllByRole('checkbox'))[0]).toBeChecked());
  });

  it('shows the error and re-enables the button when starting the re-quiz fails', async () => {
    await renderPage();
    const btn = await screen.findByRole('button', { name: /Re-quiz at/ });
    vi.spyOn(api, 'startQuiz').mockRejectedValueOnce(new ApiError(500, 'server', 'Could not start the quiz.'));
    await userEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not start the quiz.');
    expect(screen.getByRole('button', { name: /Re-quiz at/ })).toBeEnabled();
    vi.restoreAllMocks();
  });
});
