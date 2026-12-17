import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => '/app/settings',
  useSearchParams: () => new URLSearchParams(),
}));

import { setupMockApi } from '../helpers/mockServer';
import { AuthProvider } from '@/lib/auth/auth';
import { api, ApiError } from '@/lib/api/client';
import SettingsPage from '@/app/app/settings/page';

setupMockApi('demo-student');

let client: QueryClient;
const renderPage = async () => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    render(
      <ThemeProvider attribute="class" defaultTheme="light">
        <QueryClientProvider client={client}><AuthProvider><SettingsPage /></AuthProvider></QueryClientProvider>
      </ThemeProvider>,
    );
  });
};

describe('Settings page', () => {
  beforeEach(() => {
    replace.mockClear();
    document.documentElement.className = '';
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
  });

  it('choosing Dark adds the dark class', async () => {
    await renderPage();
    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(true));
  });

  it('deletes a subject through the confirm dialog', async () => {
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Operating Systems' }));
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getAllByText("Delete Operating Systems? This removes its files, topics and progress. This can't be undone.").length).toBeGreaterThan(0);
    await userEvent.click(within(dlg).getByRole('button', { name: 'Delete subject' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete Operating Systems' })).not.toBeInTheDocument());
  });

  it('deleting the account needs DELETE, then signs out and goes home', async () => {
    await renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }));
    const dlg = await screen.findByRole('dialog');
    const confirm = within(dlg).getByRole('button', { name: 'Delete my account' });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dlg).getByLabelText(/Type DELETE/), 'DELETE');
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(window.localStorage.getItem('aura-demo-user')).toBeNull();
    expect(client.getQueryCache().getAll().every((q) => q.state.data === undefined)).toBe(true); // cleared (a still-mounted observer may recreate an empty entry)
  });

  it('the DELETE gate trims spaces but stays case-sensitive', async () => {
    await renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }));
    const dlg = await screen.findByRole('dialog');
    const confirm = within(dlg).getByRole('button', { name: 'Delete my account' });
    const input = within(dlg).getByLabelText(/Type DELETE/);
    await userEvent.type(input, 'delete');
    expect(confirm).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, 'DELETE ');
    expect(confirm).toBeEnabled();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(replace).not.toHaveBeenCalled();
  });

  it('clears the cache before sign-out starts and still goes home when storage throws during sign-out', async () => {
    await renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }));
    const dlg = await screen.findByRole('dialog');
    await userEvent.type(within(dlg).getByLabelText(/Type DELETE/), 'DELETE');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const real = window.localStorage.removeItem.bind(window.localStorage);
    let cachedWhenSignOutStarted = -1;
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation((k: string) => {
      cachedWhenSignOutStarted = client.getQueryCache().getAll().filter((q) => q.state.data !== undefined).length;
      real(k);
      throw new Error('sign-out boom');
    });
    await userEvent.click(within(dlg).getByRole('button', { name: 'Delete my account' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(cachedWhenSignOutStarted).toBe(0);
    expect(client.getQueryCache().getAll().every((q) => q.state.data === undefined)).toBe(true);
    vi.restoreAllMocks();
  });

  it('keeps the subject dialog open and shows the error when deletion fails', async () => {
    await renderPage();
    vi.spyOn(api, 'deleteSubject').mockRejectedValueOnce(new ApiError(500, 'server', 'Could not delete. Try again.'));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Operating Systems' }));
    const dlg = await screen.findByRole('dialog');
    await userEvent.click(within(dlg).getByRole('button', { name: 'Delete subject' }));
    expect(await within(dlg).findByRole('alert')).toHaveTextContent('Could not delete. Try again.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.click(within(dlg).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    vi.restoreAllMocks();
  });
});
