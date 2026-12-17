import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api/client';
import { defaultHours } from '@/components/plan/HoursPicker';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/app/subjects/sub_os/plan',
  useSearchParams: () => new URLSearchParams(),
}));

import { setupMockApi } from '../helpers/mockServer';
import { AuthProvider } from '@/lib/auth/auth';
import { loadState, saveState } from '@/mocks/db';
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
    const mins = Number(screen.getByTestId('plan-total-minutes').getAttribute('data-planned'));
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

  it('keeps focus on a move button after pressing up', async () => {
    await renderPage();
    await build();
    const id = rows()[1].getAttribute('data-step-id');
    await userEvent.click(within(rows()[1]).getByRole('button', { name: /Move up/ }));
    await waitFor(() => expect(rows()[0].getAttribute('data-step-id')).toBe(id));
    await waitFor(() => expect(document.activeElement?.getAttribute('data-move')).toBeTruthy());
    expect(rows()[0].contains(document.activeElement)).toBe(true);
    // now first: focus moved to the opposite (down) button
    expect(document.activeElement?.getAttribute('data-move')).toBe('down');
    expect(screen.getByText(/Moved to position 1 of/)).toBeInTheDocument();
  });

  it('persists two ticks on different steps', async () => {
    const first = await renderPage();
    await build();
    await userEvent.click(within(rows()[0]).getByRole('checkbox'));
    await waitFor(() => expect(within(rows()[0]).getByRole('checkbox')).toBeChecked());
    await userEvent.click(within(rows()[1]).getByRole('checkbox'));
    await waitFor(() => expect(within(rows()[1]).getByRole('checkbox')).toBeChecked());
    first.unmount();
    await renderPage();
    await screen.findByText(/planned of 2 h/);
    expect(within(rows()[0]).getByRole('checkbox')).toBeChecked();
    expect(within(rows()[1]).getByRole('checkbox')).toBeChecked();
  });

  it('moves down and marks the ends as aria-disabled', async () => {
    await renderPage();
    await build();
    expect(within(rows()[0]).getByRole('button', { name: /Move up/ })).toHaveAttribute('aria-disabled', 'true');
    const last = rows()[rows().length - 1];
    expect(within(last).getByRole('button', { name: /Move down/ })).toHaveAttribute('aria-disabled', 'true');
    const id = rows()[0].getAttribute('data-step-id');
    await userEvent.click(within(rows()[0]).getByRole('button', { name: /Move down/ }));
    await waitFor(() => expect(rows()[1].getAttribute('data-step-id')).toBe(id));
  });

  it('rebuilds through a dialog with hours, and Cancel/Escape keep the plan', async () => {
    await renderPage();
    await build();
    await userEvent.click(within(rows()[0]).getByRole('checkbox'));
    await waitFor(() => expect(within(rows()[0]).getByRole('checkbox')).toBeChecked());
    await userEvent.click(screen.getByRole('button', { name: 'Rebuild plan' }));
    let dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText(/Some steps are ticked/)).toBeInTheDocument();
    await userEvent.click(within(dlg).getByRole('button', { name: 'Keep current plan' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: 'Rebuild plan' }));
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(within(rows()[0]).getByRole('checkbox')).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Rebuild plan' }));
    dlg = await screen.findByRole('dialog');
    await userEvent.click(within(dlg).getByRole('button', { name: '3 h' }));
    await userEvent.click(within(dlg).getByRole('button', { name: 'Rebuild' }));
    await screen.findByText(/planned of 3 h/);
    expect(within(rows()[0]).getByRole('checkbox')).not.toBeChecked();
  });

  it('shows an ErrorState when the save is rejected with 400', async () => {
    await renderPage();
    await build();
    vi.spyOn(api, 'updatePlan').mockRejectedValueOnce(new ApiError(400, 'invalid', 'The plan changed. Reload and try again.'));
    await userEvent.click(within(rows()[0]).getByRole('checkbox'));
    expect(await screen.findByRole('alert')).toHaveTextContent('The plan changed. Reload and try again.');
    vi.restoreAllMocks();
  });

  it('rejects non quarter-hour custom values', async () => {
    await renderPage();
    const input = await screen.findByLabelText('Custom hours');
    await userEvent.clear(input);
    await userEvent.type(input, '1.3');
    expect(screen.getByText('Use quarter-hour steps, e.g. 1.25')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Build my plan' })).toBeDisabled();
  });

  it('queues two quick ticks instead of dropping the second', async () => {
    const first = await renderPage();
    await build();
    const boxes = rows().map((r) => within(r).getByRole('checkbox'));
    await userEvent.click(boxes[0]);
    await userEvent.click(boxes[1]);
    await waitFor(() => {
      expect(within(rows()[0]).getByRole('checkbox')).toBeChecked();
      expect(within(rows()[1]).getByRole('checkbox')).toBeChecked();
    });
    first.unmount();
    await renderPage();
    await screen.findByText(/planned of 2 h/);
    expect(within(rows()[0]).getByRole('checkbox')).toBeChecked();
    expect(within(rows()[1]).getByRole('checkbox')).toBeChecked();
  });

  it('Retry rebuilds the payload from the latest plan after a failed save', async () => {
    await renderPage();
    await build();
    const real = api.updatePlan;
    const spy = vi.spyOn(api, 'updatePlan').mockRejectedValueOnce(new ApiError(400, 'invalid', 'The plan changed. Reload and try again.'));
    await userEvent.click(within(rows()[0]).getByRole('checkbox'));
    await screen.findByRole('alert');
    // the plan changes on the server meanwhile: step 3 gets ticked
    const st = loadState('demo-student');
    st.plans[0].steps[2].done = true;
    saveState(st);
    const step3 = st.plans[0].steps[2].id;
    spy.mockImplementation(real);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    const payload = spy.mock.calls[1][1];
    expect(payload.steps.find((x) => x.id === step3)?.done).toBe(true);
    expect(payload.steps[0].done).toBe(true);
    vi.restoreAllMocks();
  });

  it('announces the failure and shows no false Moved message when a move fails', async () => {
    await renderPage();
    await build();
    vi.spyOn(api, 'updatePlan').mockRejectedValueOnce(new ApiError(400, 'invalid', 'The plan changed. Reload and try again.'));
    await userEvent.click(within(rows()[1]).getByRole('button', { name: /Move up/ }));
    await screen.findByRole('alert');
    expect(screen.queryByText(/Moved to position/)).not.toBeInTheDocument();
    expect(screen.getByText("Couldn't move the step.")).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('pauses the queue on failure and persists all changes after Retry', async () => {
    const first = await renderPage();
    await build();
    const real = api.updatePlan;
    let calls = 0;
    const spy = vi.spyOn(api, 'updatePlan').mockImplementation((id, b) => {
      calls++;
      return calls === 1 ? Promise.reject(new ApiError(500, 'server', 'Could not save.')) : real(id, b);
    });
    const boxes = rows().map((r) => within(r).getByRole('checkbox'));
    await userEvent.click(boxes[0]);
    await screen.findByRole('alert');
    await userEvent.click(boxes[1]);
    await userEvent.click(boxes[2]);
    expect(screen.getByText("Couldn't save. 3 changes waiting.")).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(4));
    first.unmount();
    await renderPage();
    await screen.findByText(/planned of 2 h/);
    for (let i = 0; i < 3; i++) expect(within(rows()[i]).getByRole('checkbox')).toBeChecked();
    vi.restoreAllMocks();
  });

  it('resets the drag source on dragend so a later drop does nothing', async () => {
    await renderPage();
    await build();
    const ids = rows().map((r) => r.getAttribute('data-step-id'));
    const { fireEvent } = await import('@testing-library/react');
    fireEvent.dragStart(rows()[0]);
    fireEvent.dragEnd(rows()[0]);
    fireEvent.drop(rows()[1]);
    await act(async () => {});
    expect(rows().map((r) => r.getAttribute('data-step-id'))).toEqual(ids);
  });

  it('reorders by drag and drop', async () => {
    await renderPage();
    await build();
    const ids = rows().map((r) => r.getAttribute('data-step-id'));
    const { fireEvent } = await import('@testing-library/react');
    fireEvent.dragStart(rows()[0]);
    fireEvent.dragOver(rows()[1]);
    fireEvent.drop(rows()[1]);
    await waitFor(() => expect(rows()[1].getAttribute('data-step-id')).toBe(ids[0]));
  });
});

describe('defaultHours', () => {
  const at = (h: number, m = 0) => new Date(2026, 5, 1, h, m);
  it('clamps to 1 at the late end and 6 at the early end', () => {
    expect(defaultHours(at(23, 30))).toBe(1);
    expect(defaultHours(at(2))).toBe(6);
  });
  it('rounds down to the nearest half hour', () => {
    expect(defaultHours(at(19, 10))).toBe(4.5); // 4h50 left
    expect(defaultHours(at(20, 0))).toBe(4);
  });
});
