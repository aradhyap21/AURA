import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/app/subjects/new',
  useSearchParams: () => new URLSearchParams(),
}));

import { FormData as NodeFormData } from 'undici';
import { File as NodeFile } from 'node:buffer';
import { setupMockApi } from '../helpers/mockServer';
import { AuthProvider } from '@/lib/auth/auth';
import NewSubjectPage from '@/app/app/subjects/new/page';

setupMockApi('demo-student');

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><AuthProvider><NewSubjectPage /></AuthProvider></QueryClientProvider>);
};
// jsdom's FormData/File cannot be serialised by Node's fetch, so use Node's own in this suite.
vi.stubGlobal('FormData', NodeFormData);
const file = (name: string) => new NodeFile(['hello world'], name, { type: 'application/pdf' }) as unknown as File;

describe('New subject page', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
  });
  it('validates the name without calling the API', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Create subject' }));
    expect(await screen.findByText('Give your subject a name.')).toBeInTheDocument();
    expect(screen.queryByText('Reading your files…')).not.toBeInTheDocument();
  });
  it('creates the subject, uploads 2 files and shows them processing; paper name defaults to Past paper', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Subject name'), 'Networks');
    fireEvent.drop(screen.getByTestId('dropzone'), { dataTransfer: { files: [file('OS End-sem 2024.pdf'), file('lecture-1.pdf')] } });
    expect(screen.getByLabelText('Role for OS End-sem 2024.pdf')).toHaveValue('past_paper');
    expect(screen.getByLabelText('Role for lecture-1.pdf')).toHaveValue('material');
    await userEvent.click(screen.getByRole('button', { name: 'Create subject' }));
    await waitFor(() => expect(screen.getAllByTestId('file-row')).toHaveLength(2));
    expect(within(screen.getByRole('region', { name: 'Processing' })).getByText('Reading your files…')).toBeInTheDocument();
  });
});
