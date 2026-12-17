import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/app/subjects/sub_os/files',
  useSearchParams: () => new URLSearchParams(),
}));

import { setupNodeFormData } from '../helpers/formdata';
import { setupMockApi } from '../helpers/mockServer';
import { AuthProvider } from '@/lib/auth/auth';
import { api, ApiError } from '@/lib/api/client';
import AddFilesPage from '@/app/app/subjects/[subjectId]/files/page';

setupMockApi('demo-student');
const file = setupNodeFormData();

const renderPage = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    render(<QueryClientProvider client={client}><AuthProvider>
      <Suspense fallback={null}><AddFilesPage params={Promise.resolve({ subjectId: 'sub_os' })} /></Suspense>
    </AuthProvider></QueryClientProvider>);
  });
};

describe('Add files page', () => {
  beforeEach(() => {
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows the API error message when an upload fails, and Retry uploads it', async () => {
    const real = api.uploadFiles;
    const spy = vi.spyOn(api, 'uploadFiles').mockRejectedValueOnce(new ApiError(500, 'server', 'The server hiccupped. Try again.'));
    await renderPage();
    fireEvent.drop(await screen.findByTestId('dropzone'), { dataTransfer: { files: [file('new-notes.pdf')] } });
    await userEvent.click(screen.getByRole('button', { name: 'Upload files' }));
    expect(await screen.findByText('The server hiccupped. Try again.')).toBeInTheDocument();
    spy.mockImplementation(real);
    await userEvent.click(screen.getByRole('button', { name: 'Retry new-notes.pdf' }));
    await waitFor(() => expect(screen.queryByText('The server hiccupped. Try again.')).not.toBeInTheDocument());
    expect(await screen.findByText('new-notes.pdf', { selector: 'p' })).toBeInTheDocument();
  });

  it('removes a file after a confirm', async () => {
    await renderPage();
    const panel = await screen.findByRole('region', { name: 'Processing' });
    const before = (await within(panel).findAllByTestId('file-row')).length;
    const name = (await api.listFiles('sub_os'))[0].name;
    await userEvent.click(within(panel).getByRole('button', { name: `Remove ${name}` }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(`Remove ${name}?`)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove file' }));
    await waitFor(() => expect(within(panel).getAllByTestId('file-row')).toHaveLength(before - 1));
    expect((await api.listFiles('sub_os')).some((f) => f.name === name)).toBe(false);
  });
});
