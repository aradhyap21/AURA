import { act, render, screen } from '@testing-library/react';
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
import { loadState, saveState } from '@/mocks/db';

setupMockApi('demo-student');

const renderPage = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    render(
      <QueryClientProvider client={client}><AuthProvider>
        <Suspense fallback={null}><RevisePage params={Promise.resolve({ subjectId: 'sub_os' })} /></Suspense>
      </AuthProvider></QueryClientProvider>,
    );
  });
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
});
