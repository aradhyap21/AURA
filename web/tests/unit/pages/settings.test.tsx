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
import SettingsPage from '@/app/app/settings/page';

setupMockApi('demo-student');

const renderPage = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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
    expect(within(dlg).getByText(/This removes its files, topics and progress/)).toBeInTheDocument();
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
  });
});
