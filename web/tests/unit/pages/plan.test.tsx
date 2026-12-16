import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/app/subjects/sub_os/plan',
  useSearchParams: () => new URLSearchParams(),
}));

import { setupMockApi } from '../helpers/mockServer';
import { AuthProvider } from '@/lib/auth/auth';
import PlanPage from '@/app/app/subjects/[subjectId]/plan/page';

setupMockApi('demo-student');

const renderPage = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let r!: ReturnType<typeof render>;
  await act(async () => {
    r = render(
      <QueryClientProvider client={client}><AuthProvider>
        <Suspense fallback={null}><PlanPage params={Promise.resolve({ subjectId: 'sub_os' })} /></Suspense>
      </AuthProvider></QueryClientProvider>,
    );
  });
  return r;
};
const rows = () => screen.getAllByTestId('plan-step');

describe('Plan page', () => {
  beforeEach(() => {
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
  });

  const build = async () => {
    await userEvent.click(await screen.findByRole('button', { name: '2 h' }));
    await userEvent.click(screen.getByRole('button', { name: 'Build my plan' }));
    await screen.findByText(/planned of 2 h/);
  };

  it('builds a 2 h plan starting with the misconception fix', async () => {
    await renderPage();
    await build();
    expect(within(rows()[0]).getByText('CPU Scheduling Algorithms: fix misconception')).toBeInTheDocument();
    const mins = rows().reduce((a, r) => a + (/(?:(\d+) h)? ?(?:(\d+) min)?/.exec(r.querySelector('span.w-20')!.textContent!)!.slice(1).reduce((t, v, i) => t + Number(v ?? 0) * (i ? 1 : 60), 0)), 0);
    expect(mins).toBeLessThanOrEqual(120);
  });

  it('keeps a ticked step after remount', async () => {
    const first = await renderPage();
    await build();
    await userEvent.click(within(rows()[0]).getByRole('checkbox'));
    await waitFor(() => expect(within(rows()[0]).getByRole('checkbox')).toBeChecked());
    first.unmount();
    await renderPage();
    await screen.findByText(/planned of 2 h/);
    expect(within(rows()[0]).getByRole('checkbox')).toBeChecked();
  });

  it('persists reordering with the up button', async () => {
    const first = await renderPage();
    await build();
    const second = within(rows()[1]).getByText(/:/).textContent;
    await userEvent.click(within(rows()[1]).getByRole('button', { name: /Move up/ }));
    await waitFor(() => expect(within(rows()[0]).getByText(/:/).textContent).toBe(second));
    first.unmount();
    await renderPage();
    await screen.findByText(/planned of 2 h/);
    expect(within(rows()[0]).getByText(/:/).textContent).toBe(second);
  });
});
